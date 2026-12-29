//! raea as an app: a window on the page that `raea serve` answers with, for a folder on this computer. Everything raea does
//! is in there; this starts it, shows it, and keeps it up to date. Closing the window ends both.
//!
//! RAEA_APP_HIDDEN=1 never shows the window, for a check.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;
use std::{env, fs, net::TcpListener};

use tauri::webview::{NewWindowResponse, PageLoadEvent, PermissionKind, PermissionResponse};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::{Update, UpdaterExt};

type Went<T> = Result<T, Box<dyn std::error::Error>>;
#[derive(Default)]
struct Raea(Mutex<Option<Child>>);
/// A newer raea that's here already, and goes in when it's started again.
#[derive(Default)]
struct Newer(Mutex<Option<(Update, Vec<u8>)>>);

/// Where the name of the workspace's folder is kept.
fn chosen(app: &AppHandle) -> tauri::Result<PathBuf> {
    Ok(app.path().app_config_dir()?.join("folder"))
}
/// The workspace: the folder somebody chose, or raea's own with their videos.
fn workspace(app: &AppHandle) -> Went<PathBuf> {
    let at = match fs::read_to_string(chosen(app)?) {
        Ok(f) => PathBuf::from(f.trim()),
        Err(_) => app.path().video_dir().or_else(|_| app.path().home_dir())?.join("raea"),
    };
    fs::create_dir_all(&at)?;
    Ok(at)
}
/// Where programs are. An app on a Mac or Linux isn't told what a terminal is, so a terminal's shell is asked.
fn programs() -> String {
    let own = env::var("PATH").unwrap_or_default();
    if cfg!(windows) {
        return own;
    }
    let shell = env::var("SHELL").unwrap_or("/bin/sh".into());
    let said = Command::new(shell).args(["-lic", "printf '\\n%s' \"$PATH\""]).stdin(Stdio::null()).output();
    let path = said.ok().and_then(|o| String::from_utf8(o.stdout).ok()?.lines().last().map(String::from));
    path.filter(|p| p.contains('/')).unwrap_or(own)
}

/// Starts raea, and gives the address of its page.
fn start(app: &AppHandle) -> Went<String> {
    let raea = app.path().resource_dir()?.join("raea");
    // Windows gives it as \\?\C:\..., which nothing started from there understands
    let raea = raea.to_str().and_then(|p| p.strip_prefix(r"\\?\")).map(PathBuf::from).unwrap_or(raea);
    // the page keeps what it remembers by its address, so that's the same each time if it can be
    let port = TcpListener::bind("127.0.0.1:47232").map_or(0, |_| 47232);
    let mut paths = vec![raea.join("bin")];
    paths.extend(env::split_paths(&programs()));
    let ffmpeg = if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" };
    if !paths.iter().any(|p| p.join(ffmpeg).exists()) {
        return Err("raea needs FFmpeg. Install the package called ffmpeg, then open raea again.".into());
    }
    let logs = app.path().app_log_dir()?;
    fs::create_dir_all(&logs)?;
    let mut line = Command::new(raea.join("bin").join(if cfg!(windows) { "bun.exe" } else { "bun" }));
    line.arg(raea.join("sdk/cli.mjs")).arg("serve").arg(workspace(app)?).args(["--port", &port.to_string()]);
    line.env("PATH", env::join_paths(paths)?).env("RAEA_APP", app.package_info().version.to_string());
    // it ends when nothing holds the other end of this
    line.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(fs::File::create(logs.join("raea.log"))?);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut line, 0x0800_0000); // no console of its own
    let mut child = line.spawn()?;
    let mut url = String::new();
    BufReader::new(child.stdout.take().ok_or("it can't be heard")?).read_line(&mut url)?;
    *app.state::<Raea>().0.lock().unwrap() = Some(child);
    if !url.starts_with("http") {
        return Err(fs::read_to_string(logs.join("raea.log"))?.into());
    }
    Ok(url.trim().into())
}
/// Lets go of raea, which then ends by itself, and sees that it does.
fn stop(app: &AppHandle) {
    let Some(mut child) = app.state::<Raea>().0.lock().unwrap().take() else { return };
    drop(child.stdin.take());
    for _ in 0..100 {
        if !matches!(child.try_wait(), Ok(None)) {
            return;
        }
        std::thread::sleep(Duration::from_millis(40));
    }
    let _ = child.kill();
}

fn show(app: &AppHandle, url: &str) -> Went<()> {
    let (home, opener) = (url.to_string(), app.clone());
    // not every Linux says where downloads go
    let downloads = app.path().download_dir().or_else(|_| app.path().home_dir())?;
    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url.parse()?))
        .title("raea")
        .inner_size(1440.0, 900.0)
        .min_inner_size(420.0, 480.0)
        .visible(env::var_os("RAEA_APP_HIDDEN").is_none())
        .disable_drag_drop_handler() // the page takes files dropped on it
        .on_page_load(|_, page| {
            if page.event() == PageLoadEvent::Finished {
                println!("open"); // for a check: deploy/app/try.mjs
            }
        })
        .on_navigation(move |to| to.as_str().starts_with(&home))
        .on_new_window(move |to, _| {
            if matches!(to.scheme(), "http" | "https" | "mailto") {
                let _ = opener.opener().open_url(to.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .on_download(move |_, event| {
            if let tauri::webview::DownloadEvent::Requested { destination, .. } = event {
                *destination = downloads.join(destination.file_name().unwrap_or("raea".as_ref()));
            }
            true
        })
        // to talk an idea through; the system still asks for itself
        .on_permission_request(|_, kind| match kind {
            PermissionKind::Microphone => PermissionResponse::Allow,
            _ => PermissionResponse::Default,
        });
    #[cfg(target_os = "macos")]
    let window = window.title_bar_style(tauri::TitleBarStyle::Transparent).hidden_title(true);
    let _window = window.build()?;
    #[cfg(target_os = "linux")]
    _window.with_webview(|v| {
        use webkit2gtk::{SettingsExt, WebViewExt};
        if let Some(s) = v.inner().settings() {
            s.set_enable_media_stream(true);
        }
    })?;
    Ok(())
}

/// The workspace's folder, or another one if somebody picks it, which it starts again in.
#[tauri::command]
async fn folder(app: AppHandle, pick: bool) -> Result<String, String> {
    let now = workspace(&app).map_err(|e| e.to_string())?;
    if pick {
        if let Some(to) = app.dialog().file().set_directory(&now).blocking_pick_folder() {
            let file = chosen(&app).map_err(|e| e.to_string())?;
            fs::create_dir_all(file.parent().unwrap()).map_err(|e| e.to_string())?;
            fs::write(file, to.to_string()).map_err(|e| e.to_string())?;
            stop(&app);
            app.restart();
        }
    }
    Ok(now.to_string_lossy().into())
}
/// The version that's ready to go in, if one is.
#[tauri::command]
fn update(newer: State<Newer>) -> Option<String> {
    newer.0.lock().unwrap().as_ref().map(|(u, _)| u.version.clone())
}
#[tauri::command]
async fn restart(app: AppHandle) -> Result<(), String> {
    let ready = app.state::<Newer>().0.lock().unwrap().take();
    stop(&app);
    if let Some((update, file)) = ready {
        update.install(file).map_err(|e| e.to_string())?;
    }
    app.restart()
}
/// Looks for a newer raea now and every six hours, and has it here before saying so.
async fn look(app: AppHandle) {
    loop {
        // somewhere else to look, to try an update before everybody has it: it's only taken if raea signed it
        let elsewhere = env::var("RAEA_UPDATE_URL").ok().and_then(|url| url.parse().ok());
        let updater = match elsewhere {
            Some(url) => app.updater_builder().endpoints(vec![url]).and_then(|b| b.build()),
            None => app.updater(),
        };
        if let Ok(updater) = updater {
            if let Ok(Some(found)) = updater.check().await {
                if let Ok(file) = found.download(|_, _| {}, || {}).await {
                    let version = found.version.clone();
                    *app.state::<Newer>().0.lock().unwrap() = Some((found, file));
                    let _ = app.emit("newer", version);
                    return;
                }
            }
        }
        let rest = || std::thread::sleep(Duration::from_secs(6 * 3600));
        let _ = tauri::async_runtime::spawn_blocking(rest).await;
    }
}

fn main() {
    // raea 1 starts this one in its place once it has updated, and hands on its own settings, which point into this app
    if env::var_os("RAEA_APP_BUNDLE").is_some() {
        for (name, _) in env::vars_os() {
            if name.to_string_lossy().starts_with("RAEA_") && name != "RAEA_APP_HIDDEN" {
                unsafe { env::remove_var(name) }
            }
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize().and_then(|_| w.set_focus());
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Raea::default())
        .manage(Newer::default())
        .invoke_handler(tauri::generate_handler![folder, update, restart])
        .setup(|app| {
            let app = app.handle().clone();
            #[cfg(target_os = "macos")]
            if env::var_os("RAEA_APP_HIDDEN").is_some() {
                app.set_activation_policy(tauri::ActivationPolicy::Accessory)?;
            }
            tauri::async_runtime::spawn(look(app.clone()));
            std::thread::spawn(move || {
                let url = start(&app).map_err(|e| e.to_string());
                let main = app.clone();
                let _ = app.run_on_main_thread(move || {
                    if let Err(e) = url.and_then(|u| show(&main, &u).map_err(|e| e.to_string())) {
                        eprintln!("{e}");
                        let end = main.clone();
                        let said = main.dialog().message(e).title("raea couldn't start");
                        said.kind(MessageDialogKind::Error).show(move |_| end.exit(1));
                    }
                });
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("raea couldn't start")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                stop(app)
            }
        });
}
