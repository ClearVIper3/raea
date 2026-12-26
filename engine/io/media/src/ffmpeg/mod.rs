//! (a) The ffmpeg CLI: the baseline every other backend is measured against. Decoding keeps one rawvideo pipe open
//! while requests move forward and restarts it with an accurate seek otherwise; frame times come from ffprobe.

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

use crate::codec::{
    Audio, Backend, EncodeOpts, EncodeStats, Frame, Info, Part, R, VideoDecoder, VideoEncoder, as_of,
};

mod mov;
mod intel;
mod nvidia;

use nvidia::{nv, NVENC};

pub struct Ffmpeg;

/// The ffmpeg or ffprobe to run: the PATH's, else raea's own (raea_io_assets::ffmpeg_tool). Opening a video (`fetch`)
/// fetches raea's own on Windows the first time one needs it; sound, encoding and asking what FFmpeg can do (says)
/// use FFmpeg when it's there and never fetch it (a silent clip's sound is tried on every backend).
fn cli(name: &str, fetch: bool) -> R<Command> {
    raea_io_assets::ffmpeg_tool(name, fetch).map(Command::new)
}

/// A file named as a video: only these fetch FFmpeg when it isn't there (an audio file or an image never does)
fn named_video(path: &Path) -> bool {
    const VIDEO: &[&str] = &["mp4", "mov", "m4v", "mkv", "webm", "avi", "mts", "m2ts", "ts", "3gp", "wmv", "flv", "mpg", "mpeg", "mxf", "ogv"];
    let ext = path.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    VIDEO.iter().any(|v| *v == ext)
}

/// Every decoded frame, once: -fps_mode from FFmpeg 5.1 on, -vsync before it (FFmpeg 8 took -vsync out, and the decoder
/// read nothing: #113).
pub fn passthrough() -> [&'static str; 2] {
    static FLAG: std::sync::OnceLock<&'static str> = std::sync::OnceLock::new();
    let flag = FLAG.get_or_init(|| {
        let head = says("-version");
        let version = head.split("version ").nth(1).and_then(|v| {
            let mut parts = v.trim_start_matches('n').split(|c: char| !c.is_ascii_digit());
            Some((parts.next()?.parse::<u32>().ok()?, parts.next()?.parse::<u32>().ok()?))
        });
        if version.is_some_and(|v| v < (5, 1)) { "-vsync" } else { "-fps_mode" }
    });
    [flag, "passthrough"]
}

/// What `ffmpeg -hide_banner OPTION` prints (nothing without ffmpeg).
fn says(option: &str) -> String {
    let out = cli("ffmpeg", false).ok().and_then(|mut c| c.args(["-hide_banner", option]).output().ok()).map(|o| o.stdout).unwrap_or_default();
    String::from_utf8_lossy(&out).into_owned()
}

/// The H.264 encoder this machine's ffmpeg has, as its arguments, for a clip a person plays (in a browser or on a
/// phone): libx264 where ffmpeg was built with it (Homebrew's, Linux distributions'), else the system's own (Windows'
/// Media Foundation, h264_mf, in the LGPL build raea ships there; macOS's VideoToolbox) at 8 Mb/s; None without one.
pub fn h264() -> Option<Vec<&'static str>> {
    let enc = listed()?;
    let rate: &[&'static str] = if enc == "libx264" { &[] } else { &["-b:v", "8M"] };
    Some([&["-c:v", enc][..], rate, &["-pix_fmt", "yuv420p"]].concat())
}

/// The first of libx264, Media Foundation's and VideoToolbox's H.264 encoders this machine's ffmpeg lists
fn listed() -> Option<&'static str> {
    ["libx264", "h264_mf", "h264_videotoolbox"].into_iter().find(|c| lists("-encoders", c))
}

/// `codec` is among what this machine's ffmpeg prints for `option` (-encoders, -decoders), each asked once
fn lists(option: &'static str, codec: &str) -> bool {
    static PRINTED: std::sync::OnceLock<std::sync::Mutex<std::collections::HashMap<&'static str, String>>> = std::sync::OnceLock::new();
    let mut printed = PRINTED.get_or_init(Default::default).lock().unwrap_or_else(|e| e.into_inner());
    printed.entry(option).or_insert_with(|| says(option)).split_whitespace().any(|w| w == codec)
}

/// A render's encoder and its rate, as ffmpeg's arguments: NVENC and libx264 at a constant quality when one is asked
/// (0.85 -> 13, 0.95 -> 11, 0.6 -> 18), else the average bitrate. The system's own encoders (h264_mf, h264_videotoolbox)
/// have no CRF, so they take the bitrate either way: the LGPL ffmpeg raea ships on Windows has no libx264, and
/// RAEA_MEDIA=ffmpeg failed there on `-c:v libx264` (#279)
fn video_args(enc: &str, o: &EncodeOpts) -> Vec<String> {
    let rate = || vec!["-b:v".to_string(), format!("{}k", o.kbps), "-maxrate".to_string(), format!("{}k", o.kbps * 3 / 2), "-bufsize".to_string(), format!("{}k", o.kbps * 2)];
    let q = |q: f32| format!("{:.0}", 30.0 - 20.0 * q.clamp(0.0, 1.0));
    let (nvenc, x264) = (NVENC.map(String::from).to_vec(), ["-c:v", "libx264", "-preset", "medium"].map(String::from).to_vec());
    match (enc, o.quality) {
        ("h264_nvenc", Some(v)) => [nvenc, vec!["-rc".into(), "constqp".into(), "-qp".into(), q(v)]].concat(),
        ("h264_nvenc", None) => [nvenc, rate()].concat(),
        ("h264_qsv", _) => [intel::ENCODER.map(String::from).to_vec(), rate()].concat(),
        ("libx264", Some(v)) => [x264, vec!["-crf".into(), q(v)]].concat(),
        ("libx264", None) => [x264, rate()].concat(),
        _ => [vec!["-c:v".into(), enc.to_string()], rate()].concat(),
    }
}

/// The facts, the presentation times, whether the colour matrix is untagged, and the decoder a VP8 or VP9 stream with
/// alpha needs (libvpx: ffmpeg's own VP9 decoder drops the alpha WebM keeps beside the picture, #113), and whether Intel's
/// video hardware may read it (intel::reads).
type Probed = (Info, Vec<f64>, bool, Option<&'static str>, Option<[&'static str; 2]>);

fn probe(path: &Path) -> R<Probed> {
    probe_with(path, mov::frame_times(path))
}

/// `tabled`: the frame times the file's own tables state (mov.rs). Without them ffprobe is asked for every packet's
/// time, which reads the whole file.
fn probe_with(path: &Path, tabled: Option<Vec<f64>>) -> R<Probed> {
    let out = cli("ffprobe", named_video(path))?
        .args([
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=codec_name,width,height,r_frame_rate,color_space,color_range,pix_fmt:stream_tags=alpha_mode:stream_side_data=rotation:format=duration",
        ])
        .args(if tabled.is_none() { &["-show_entries", "packet=pts_time"][..] } else { &[] })
        .args(["-of", "json"])
        .arg(path)
        .output()
        .map_err(|e| format!("ffprobe: {e}"))?;
    let j: serde_json::Value =
        serde_json::from_slice(&out.stdout).map_err(|e| format!("ffprobe json: {e}"))?;
    let s = &j["streams"][0];
    let (mut w, mut h) = (
        s["width"].as_u64().unwrap_or(0) as u32,
        s["height"].as_u64().unwrap_or(0) as u32,
    );
    let rot = s["side_data_list"]
        .as_array()
        .and_then(|l| l.iter().find_map(|d| d["rotation"].as_i64()))
        .unwrap_or(0);
    if rot.abs() == 90 || rot.abs() == 270 {
        std::mem::swap(&mut w, &mut h);
    }
    let fps = s["r_frame_rate"]
        .as_str()
        .and_then(|r| r.split_once('/'))
        .map(|(n, d)| n.parse::<f64>().unwrap_or(30.0) / d.parse::<f64>().unwrap_or(1.0))
        .unwrap_or(30.0);
    let mut pts: Vec<f64> = match tabled {
        Some(t) => t,
        None => j["packets"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|p| p["pts_time"].as_str().and_then(|t| t.parse().ok()))
            .collect(),
    };
    pts.sort_by(f64::total_cmp);
    let duration = j["format"]["duration"]
        .as_str()
        .and_then(|d| d.parse().ok())
        .unwrap_or(0.0);
    let untagged = !matches!(s["color_space"].as_str(), Some(c) if c != "unknown");
    // the tag in either case: ffmpeg's muxer writes ALPHA_MODE when it copies a stream that has alpha, and a file
    // remuxed with -c copy drew opaque (#224)
    let tagged = s["tags"].as_object().and_then(|t| t.iter().find_map(|(k, v)| k.eq_ignore_ascii_case("alpha_mode").then(|| v.as_str()).flatten()));
    let alpha = match (s["codec_name"].as_str(), tagged) {
        (Some("vp8"), Some("1")) => Some("libvpx"),
        (Some("vp9"), Some("1")) => Some("libvpx-vp9"),
        _ => None,
    };
    // an ffmpeg built without libvpx decodes the picture alone, as before
    let alpha = alpha.filter(|c| lists("-decoders", c));
    let text = |k: &str| s[k].as_str().unwrap_or("");
    let hardware = intel::reads(text("codec_name"), text("pix_fmt"), text("color_range")).filter(|_| rot == 0 && alpha.is_none());
    Ok((
        Info {
            codec: s["codec_name"].as_str().unwrap_or("?").into(),
            width: w,
            height: h,
            fps,
            duration,
            frames: pts.len(),
        },
        pts,
        untagged,
        alpha,
        hardware,
    ))
}

/// How many frames an ffmpeg's reader keeps ready past the one last asked for, so the next is decoded while this is drawn
const READY: usize = 2;

/// One ffmpeg decoding forward, its frames read as they come by a thread of its own
struct Pipe {
    child: Child,
    frames: std::sync::mpsc::Receiver<R<Vec<u8>>>,
    /// the index of the next frame it gives
    next: usize,
}

impl Pipe {
    fn new(mut child: Child, next: usize, size: usize) -> R<Pipe> {
        let (mut out, mut said) = (child.stdout.take().ok_or("ffmpeg stdout")?, child.stderr.take().ok_or("ffmpeg stderr")?);
        let (tx, frames) = std::sync::mpsc::sync_channel(READY);
        std::thread::spawn(move || {
            loop {
                let mut buf = vec![0u8; size];
                let read = out.read_exact(&mut buf);
                let end = read.is_err();
                let sent = tx.send(read.map(|()| buf).map_err(|e| {
                    let mut why = String::new();
                    let _ = said.read_to_string(&mut why);
                    format!("ffmpeg read: {e} {}", why.trim())
                }));
                if end || sent.is_err() {
                    break; // its file's end, or nobody reads it any more
                }
            }
        });
        Ok(Pipe { child, frames, next })
    }
}

impl Drop for Pipe {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

struct Decoder {
    path: PathBuf,
    info: Info,
    pts: Vec<f64>,
    pipe: Option<Pipe>,
    /// what of the picture its frames hold (None: all)
    part: Option<Part>,
    /// how the machine's video hardware hands it over, when it can read it (intel.rs)
    hardware: Option<[&'static str; 2]>,
    /// untagged HD (720 lines or more) is read as BT.709, as Apple, browsers and our own decoders read it (swscale
    /// would assume BT.601)
    bt709: bool,
    /// the decoder named before the input (libvpx for VP8/VP9 with alpha), else ffmpeg's choice
    vpx: Option<&'static str>,
    /// the pipe gives NV12 (ffmpeg's own planes, as the platform decoders hand theirs over), else RGBA
    nv12: bool,
}

impl Decoder {
    fn stop(&mut self) {
        self.pipe = None;
    }
    /// Switch between RGBA and NV12 (a change ends the pipe, so the next read starts one in the new format)
    fn mode(&mut self, nv12: bool) {
        if std::mem::replace(&mut self.nv12, nv12) != nv12 {
            self.stop();
        }
    }
    fn start(&mut self, at: usize) -> R<()> {
        self.stop();
        let start = self.pts[at] - self.pts[0];
        let mut cmd = cli("ffmpeg", false)?;
        cmd.args(["-v", "error"]).args(self.vpx.map(|c| ["-c:v", c]).into_iter().flatten());
        // (a VP8/VP9 with alpha keeps libvpx: NVDEC drops the alpha as ffmpeg's own VP9 decoder does)
        // In software, four threads: ffmpeg's own count held 2 GB a paused 4K HEVC, and drew an ad no sooner
        let nvidia = self.vpx.is_none() && nv(false);
        let chip = intel::device().zip(self.hardware).filter(|_| !nvidia);
        match chip {
            Some((d, _)) => cmd.args(intel::decode(d)),
            None if nvidia => cmd.args(["-hwaccel", "cuda"]),
            None => cmd.args(["-threads", "4"]),
        };
        cmd.args(["-filter_threads", "2"]);
        cmd.args(["-ss", &format!("{start:.6}"), "-i"]).arg(&self.path);
        let mut filters = match chip {
            Some((_, formats)) => vec![intel::handed_over(self.part, (self.info.width, self.info.height), formats)],
            None => self.part.map(cut).into_iter().collect(),
        };
        // NV12 is the source's own planes, so no colour matrix applies to it
        if self.bt709 && !self.nv12 {
            filters.push("scale=in_color_matrix=bt709:in_range=tv".into());
        }
        if !filters.is_empty() {
            cmd.args(["-vf", &filters.join(",")]);
        }
        let child = cmd
            .args([
                "-an",
                "-f",
                "rawvideo",
                "-pix_fmt",
                if self.nv12 { "nv12" } else { "rgba" },
            ])
            .args(passthrough())
            .arg("-")
            .stdout(Stdio::piped())
            // kept for a read that fails (and out of the run's output: the pipe closed under it is "Broken pipe")
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("ffmpeg: {e}"))?;
        self.pipe = Some(Pipe::new(child, at, self.bytes())?);
        Ok(())
    }
}

impl VideoDecoder for Decoder {
    fn info(&self) -> &Info {
        &self.info
    }
    fn index_at(&mut self, t: f64) -> Option<usize> {
        (!self.pts.is_empty()).then(|| crate::codec::as_of(&self.pts, t + self.pts[0]))
    }
    fn frame(&mut self, t: f64, nv12: bool) -> R<Frame> {
        self.mode(nv12);
        self.read(t)
    }
    fn part(&mut self, part: Option<Part>) -> bool {
        if std::mem::replace(&mut self.part, part) != part {
            self.stop();
        }
        true
    }
}

/// `part` of a picture in memory, as ffmpeg's filters: the box, and its pixels averaged where it's given smaller
fn cut(part: Part) -> String {
    let ([x, y, w, h], (sw, sh)) = (part.at, part.size);
    let crop = format!("crop={w}:{h}:{x}:{y}:exact=1");
    if (sw, sh) == (w, h) { crop } else { format!("{crop},scale={sw}:{sh}:flags=area") }
}

impl Decoder {
    /// Its frames' size, and one's bytes
    fn size(&self) -> (u32, u32) {
        self.part.map_or((self.info.width, self.info.height), |p| p.size)
    }
    fn bytes(&self) -> usize {
        let (w, h) = (self.size().0 as usize, self.size().1 as usize);
        if self.nv12 { w * h + 2 * w.div_ceil(2) * h.div_ceil(2) } else { w * h * 4 }
    }
    fn read(&mut self, t: f64) -> R<Frame> {
        let want = as_of(&self.pts, t + self.pts[0]);
        match &self.pipe {
            Some(p) if p.next <= want && want - p.next < 60 => {}
            _ => self.start(want)?,
        }
        let pipe = self.pipe.as_mut().ok_or("ffmpeg isn't running")?;
        loop {
            let rgba = pipe.frames.recv().map_err(|_| "ffmpeg read: it gave its last frame")??;
            pipe.next += 1;
            if pipe.next - 1 == want {
                let (width, height) = self.size();
                return Ok(Frame { pts: self.pts[want] - self.pts[0], width, height, rgba });
            }
        }
    }
}

struct Encoder {
    codec: &'static str,
    child: Child,
    video: PathBuf,
    out: PathBuf,
    frames: usize,
}

/// The audio columns as AAC in `out`, beside `video`'s stream as it is when there's one
fn aac(a: &Audio, video: Option<&Path>, out: &Path) -> R<()> {
    let bytes: Vec<u8> = (0..a.len()).flat_map(|i| a.channels.iter().flat_map(move |ch| ch[i].to_le_bytes())).collect();
    let mut cmd = cli("ffmpeg", false)?;
    cmd.args(["-v", "error", "-y", "-f", "f32le", "-ar", &a.rate.to_string(), "-ac", &a.channels.len().to_string(), "-i", "-"]);
    if let Some(v) = video {
        cmd.arg("-i").arg(v).args(["-map", "1:v", "-map", "0:a", "-c:v", "copy", "-movflags", "+faststart", "-shortest"]);
    }
    let mut child = cmd.args(["-c:a", "aac", "-b:a", "256k"]).arg(out).stdin(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    // (-shortest can end it before it has read all the sound: its exit says whether it failed)
    let sent = child.stdin.take().ok_or("ffmpeg stdin")?.write_all(&bytes);
    let st = child.wait().map_err(|e| e.to_string())?;
    if st.success() { Ok(()) } else { Err(format!("ffmpeg's AAC exited {st} ({sent:?})")) }
}

/// The sound through ffmpeg's AAC as a render's file has it, and back: what its master is held to (aac_round_trip in lib.rs)
pub fn aac_round_trip(a: &Audio) -> R<Audio> {
    let p = std::env::temp_dir().join(format!("raea-aac-{}-{:?}.m4a", std::process::id(), std::thread::current().id()));
    let back = aac(a, None, &p).and_then(|()| Ffmpeg.decode_audio(&p));
    let _ = std::fs::remove_file(&p);
    back
}

impl VideoEncoder for Encoder {
    fn push(&mut self, rgba: &[u8]) -> R<()> {
        self.child
            .stdin
            .as_mut()
            .unwrap()
            .write_all(rgba)
            .map_err(|e| format!("ffmpeg stdin: {e}"))?;
        self.frames += 1;
        Ok(())
    }
    fn finish(mut self: Box<Self>, audio: Option<&Audio>) -> R<EncodeStats> {
        drop(self.child.stdin.take());
        let st = self.child.wait().map_err(|e| e.to_string())?;
        if !st.success() {
            return Err(format!("ffmpeg encode exited {st}"));
        }
        let mut audio_codec = String::new();
        if let Some(a) = audio {
            aac(a, Some(&self.video), &self.out)?;
            audio_codec = "aac".into();
        } else {
            std::fs::rename(&self.video, &self.out).map_err(|e| e.to_string())?;
        }
        let _ = std::fs::remove_file(&self.video);
        Ok(EncodeStats {
            frames: self.frames,
            bytes: std::fs::metadata(&self.out).map(|m| m.len()).unwrap_or(0),
            video_codec: format!("h264 ({})", self.codec),
            audio_codec,
        })
    }
}

impl Backend for Ffmpeg {
    fn name(&self) -> &'static str {
        "ffmpeg"
    }
    fn open_video(&self, path: &Path) -> R<Box<dyn VideoDecoder>> {
        let (info, pts, untagged, vpx, hardware) = probe(path)?;
        let bt709 = untagged && info.width.min(info.height) >= 720;
        if pts.is_empty() {
            return Err(format!("{}: no video frames", path.display()));
        }
        Ok(Box::new(Decoder {
            path: path.to_path_buf(),
            info,
            pts,
            pipe: None,
            bt709,
            vpx,
            part: None,
            hardware,
            nv12: false,
        }))
    }
    fn decode_audio(&self, path: &Path) -> R<Audio> {
        let ch = cli("ffprobe", false)?
            .args([
                "-v",
                "error",
                "-select_streams",
                "a:0",
                "-show_entries",
                "stream=channels",
                "-of",
                "csv=p=0",
            ])
            .arg(path)
            .output()
            .map_err(|e| e.to_string())?;
        let channels: usize = String::from_utf8_lossy(&ch.stdout)
            .trim()
            .parse()
            .unwrap_or(1);
        let out = cli("ffmpeg", false)?
            .args(["-v", "error", "-i"])
            .arg(path)
            .args(["-vn", "-f", "f32le", "-ar", "48000", "-"])
            .output()
            .map_err(|e| format!("ffmpeg: {e}"))?;
        let samples: Vec<f32> = out
            .stdout
            .chunks_exact(4)
            .map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
            .collect();
        let mut cols = vec![Vec::with_capacity(samples.len() / channels.max(1)); channels.max(1)];
        for (i, s) in samples.into_iter().enumerate() {
            cols[i % channels.max(1)].push(s);
        }
        Ok(Audio {
            rate: 48000,
            channels: cols,
        })
    }
    fn encoder(&self, out: &Path, o: &EncodeOpts) -> R<Box<dyn VideoEncoder>> {
        let video = out.with_extension("video.mp4");
        let intel = intel::device().filter(|_| intel::encodes(o));
        let enc = if nv(true) { "h264_nvenc" } else if intel.is_some() { "h264_qsv" } else { listed().ok_or("this machine's ffmpeg has no H.264 encoder (libx264, h264_mf or h264_videotoolbox)")? };
        let child = cli("ffmpeg", false)?
            .args([
                "-v",
                "error",
                "-y",
            ])
            .args(intel.filter(|_| enc == "h264_qsv").map(intel::encoding).unwrap_or_default())
            .args([
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgba",
                "-s",
                &format!("{}x{}", o.width, o.height),
                "-framerate",
                &o.fps.to_string(),
                "-i",
                "-",
            ])
            .args(video_args(enc, o))
            .args([
                "-pix_fmt",
                if enc == "h264_qsv" { "nv12" } else { "yuv420p" },
                "-movflags",
                "+faststart",
            ])
            .arg(&video)
            .stdin(Stdio::piped())
            .spawn()
            .map_err(|e| format!("ffmpeg: {e}"))?;
        Ok(Box::new(Encoder {
            codec: enc,
            child,
            video,
            out: out.to_path_buf(),
            frames: 0,
        }))
    }
}

#[cfg(test)]
mod tests;
