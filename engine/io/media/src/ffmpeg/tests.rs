use super::*;

/// A 64x64 VP9 WebM with alpha, a red square on nothing (#113), made by this machine's ffmpeg; None without ffmpeg or
/// libvpx (the test then has nothing to read).
fn alpha_webm(dir: &Path) -> Option<PathBuf> {
    let p = dir.join("square.webm");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red@0.0:s=64x64:d=0.4,format=rgba,geq=r=255:g=0:b=0:a='if(lt(abs(X-32),16)*lt(abs(Y-32),16),255,0)'"])
        .args(["-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0"])
        .arg(&p)
        .status()
        .is_ok_and(|s| s.success());
    made.then_some(p)
}

#[test]
fn vp9_webm_keeps_its_alpha() {
    let dir = std::env::temp_dir().join(format!("raea-ffmpeg-alpha-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let Some(webm) = alpha_webm(&dir) else { return eprintln!("skipped: no ffmpeg with libvpx-vp9 here") };
    // as made, and copied by ffmpeg's muxer, which writes the tag as ALPHA_MODE (#224)
    let copy = dir.join("copy.webm");
    let copied = Command::new("ffmpeg").args(["-v", "error", "-y", "-i"]).arg(&webm).args(["-c", "copy"]).arg(&copy).status().is_ok_and(|s| s.success());
    assert!(copied, "ffmpeg copies the WebM");
    for file in [&webm, &copy] {
        let mut d = Ffmpeg.open_video(file).expect("the ffmpeg backend opens a VP9 WebM");
        for t in [0.0, 0.2] {
            let f = d.frame_at(t).expect("a frame");
            let at = |x: usize, y: usize| f.rgba[(y * f.width as usize + x) * 4 + 3];
            assert_eq!((at(2, 2), at(32, 32)), (0, 255), "{} at {t} s: outside the square is transparent, inside opaque", file.display());
        }
    }
    let _ = std::fs::remove_dir_all(&dir);
}

/// Where NVIDIA's encoder and decoder don't work (this Mac, a GPU without the driver's video libraries) the one-frame
/// tries fail, so RAEA_NV=1 keeps libx264 and ffmpeg's own decoders instead of refusing (CR34)
#[test]
fn nv_falls_back_where_nvidia_isnt() {
    if Command::new("ffmpeg").arg("-version").output().is_err() {
        return eprintln!("skipped: no ffmpeg here");
    }
    if !Command::new("nvidia-smi").output().is_ok_and(|o| o.status.success()) {
        assert!(!nvidia::nv_works(true) && !nvidia::nv_works(false), "no NVIDIA here, so neither is used");
    }
    if std::env::var_os("RAEA_NV").is_none() {
        assert!(!nv(true) && !nv(false), "off without RAEA_NV=1");
    }
}

/// libx264's arguments are what they were, and the system's encoder (macOS's here, Windows' Media Foundation the same
/// way) takes a bitrate even when a quality is asked, and encodes with them (#279)
#[test]
fn a_system_encoder_takes_the_bitrate() {
    let o = |quality| EncodeOpts { width: 256, height: 256, fps: 30.0, kbps: 900, quality, nv12: false, realtime: false };
    assert_eq!(video_args("libx264", &o(Some(0.85))), ["-c:v", "libx264", "-preset", "medium", "-crf", "13"]);
    assert_eq!(video_args("libx264", &o(None)), ["-c:v", "libx264", "-preset", "medium", "-b:v", "900k", "-maxrate", "1350k", "-bufsize", "1800k"]);
    let intel = video_args("h264_qsv", &o(None));
    assert_eq!((&intel[..4], &intel[8..10]), (&["-c:v", "h264_qsv", "-low_power", "1"].map(String::from)[..], &["-b:v", "900k"].map(String::from)[..]));
    assert!(!intel::encodes(&o(Some(0.95))), "a master is libx264's");
    let args = video_args("h264_videotoolbox", &o(Some(0.85)));
    assert_eq!(args, ["-c:v", "h264_videotoolbox", "-b:v", "900k", "-maxrate", "1350k", "-bufsize", "1800k"]);
    if !lists("-encoders", "h264_videotoolbox") {
        return eprintln!("skipped the encode: no h264_videotoolbox in this ffmpeg");
    }
    let out = std::env::temp_dir().join(format!("raea-ffmpeg-system-{}.mp4", std::process::id()));
    let ok = Command::new("ffmpeg").args(["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=256x256:d=0.3"]).args(&args).args(["-pix_fmt", "yuv420p"]).arg(&out).status().is_ok_and(|s| s.success());
    assert!(ok && std::fs::metadata(&out).is_ok_and(|m| m.len() > 500), "ffmpeg encodes with the system encoder's arguments");
    let _ = std::fs::remove_file(&out);
}

/// An MP4's and a QuickTime file's frame times, read from their own tables, are the ones ffprobe's packets give (up to
/// one shift of them all), with B-frames, at a rate that isn't whole, and the same frames come out either way.
#[test]
fn a_file_s_own_tables_give_ffprobe_s_frame_times() {
    let dir = std::env::temp_dir().join(format!("raea-ffmpeg-tables-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let make = |name: &str, args: &[&str]| {
        let p = dir.join(name);
        let ok = Command::new("ffmpeg").args(["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=128x72:r=30000/1001:d=2", "-pix_fmt", "yuv420p"]).args(args).arg(&p).status().is_ok_and(|s| s.success());
        ok.then_some(p)
    };
    let files = [make("b.mp4", &["-c:v", "libx264", "-bf", "3"]), make("b.mov", &["-c:v", "libx264", "-bf", "2", "-g", "12"]), make("plain.mp4", &["-c:v", "mpeg4"])];
    let mut seen = 0;
    for f in files.into_iter().flatten() {
        let Some(tabled) = mov::frame_times(&f) else { panic!("{}: its tables weren't read", f.display()) };
        let (_, asked, ..) = probe_with(&f, None).unwrap();
        assert_eq!(tabled.len(), asked.len(), "{}: as many frames", f.display());
        for (a, b) in tabled.iter().zip(&asked) {
            assert!(((a - tabled[0]) - (b - asked[0])).abs() < 2e-4, "{}: {a} against {b}", f.display());
        }
        // and the decoder gives the same picture at a time either way
        let (info, pts, ..) = probe(&f).unwrap();
        assert_eq!(pts.len(), info.frames);
        let mut d = Ffmpeg.open_video(&f).unwrap();
        let at = d.frame_at(1.0).unwrap();
        assert!((at.pts - 1.0).abs() < 0.04, "{}: the frame at 1 s is at {}", f.display(), at.pts);
        seen += 1;
    }
    let _ = std::fs::remove_dir_all(&dir);
    if seen == 0 {
        eprintln!("skipped: no ffmpeg here to make a file with");
    }
    // a file in fragments, or of another kind, is asked of ffprobe as before
    assert!(mov::frame_times(Path::new("a.webm")).is_none());
}

/// A render's own AAC, there and back: as long and as loud as it went in, and near enough that a master can be held to
/// what a player will hear. At 128 kb/s a street ad mastered to -1 dBTP came back at 0.0.
#[test]
fn a_masters_sound_comes_back_through_aac() {
    if cli("ffmpeg", false).and_then(|mut c| c.arg("-version").output().map_err(|e| e.to_string())).is_err() {
        return eprintln!("skipped: no ffmpeg here");
    }
    let mut seed = 7u32;
    let one: Vec<f32> = (0..96_000)
        .map(|i| {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let t = i as f32 / 48_000.0;
            0.35 * (t * 440.0 * std::f32::consts::TAU).sin() + 0.35 * (seed as f32 / u32::MAX as f32 - 0.5)
        })
        .collect();
    let a = Audio { rate: 48_000, channels: vec![one.clone(), one].into() };
    let back = aac_round_trip(&a).expect("ffmpeg's AAC and back");
    assert!((back.len() as i64 - a.len() as i64).abs() <= 2048, "{} samples of {}", back.len(), a.len());
    let (was, is) = (crate::audio::true_peak_db(&a), crate::audio::true_peak_db(&back));
    assert!((is - was).abs() < 1.5 && (crate::audio::lufs(&a) - crate::audio::lufs(&back)).abs() < 0.3, "peak {was:.2} came back {is:.2}");
}

/// A decoder asked for a part of its picture gives that box of the whole frame, at the same times, reading on and after
/// a jump back; and a part made smaller at its own size
#[test]
fn a_part_is_that_box_of_the_whole_frame() {
    let p = std::env::temp_dir().join(format!("raea-ffmpeg-part-{}.mp4", std::process::id()));
    let made = Command::new("ffmpeg").args(["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=2", "-pix_fmt", "yuv420p", "-c:v", "libx264"]).arg(&p).status().is_ok_and(|s| s.success());
    if !made {
        return eprintln!("skipped: no ffmpeg with libx264 here");
    }
    let ([x, y, w, h], times) = ([200u32, 40, 160, 280], [0.0, 0.034, 0.1, 1.5, 0.5]);
    let (mut whole, mut part) = (Ffmpeg.open_video(&p).unwrap(), Ffmpeg.open_video(&p).unwrap());
    assert!(part.part(Some(Part { at: [x, y, w, h], size: (w, h) })), "ffmpeg reads parts");
    for t in times {
        let (a, b) = (whole.frame_at(t).unwrap(), part.frame_at(t).unwrap());
        assert_eq!((b.width, b.height, b.pts), (w, h, a.pts));
        // inside the box's edge, where colour is shared between neighbours
        for (r, c) in (2..h - 2).flat_map(|r| (2..w - 2).map(move |c| (r, c))) {
            let (i, j) = ((((y + r) * a.width + x + c) * 4) as usize, ((r * w + c) * 4) as usize);
            assert_eq!(a.rgba[i..i + 4], b.rgba[j..j + 4], "{t} s, {c},{r}");
        }
    }
    part.part(Some(Part { at: [x, y, w, h], size: (w / 2, h / 2) }));
    let f = part.frame_at(1.0).unwrap();
    assert_eq!((f.width, f.height, f.rgba.len()), (w / 2, h / 2, (w * h) as usize));
    let _ = std::fs::remove_file(&p);
}

/// What the hardware is asked: its scaler's size is always said, 10 bits stay 10, and streams it reads otherwise than
/// software aren't its
#[test]
fn the_hardware_hands_over_only_the_part() {
    let part = Part { at: [1304, 0, 1232, 2160], size: (1232, 2160) };
    let (eight, ten) = (intel::reads("h264", "yuv420p", "tv").unwrap(), intel::reads("hevc", "yuv420p10le", "unknown").unwrap());
    assert_eq!(intel::handed_over(Some(part), (3840, 2160), eight), "crop=1232:2160:1304:0:exact=1,scale_vaapi=w=1232:h=2160:format=nv12,hwdownload,format=nv12,format=yuv420p");
    assert_eq!(intel::handed_over(None, (1080, 1920), ten), "crop=1080:1920:0:0:exact=1,scale_vaapi=w=1080:h=1920:format=p010,hwdownload,format=p010,format=yuv420p10le");
    for (codec, pix_fmt, range) in [("h264", "yuv420p", "pc"), ("h264", "yuv422p10le", "tv"), ("vp9", "yuv420p", "tv")] {
        assert!(intel::reads(codec, pix_fmt, range).is_none(), "{codec} {pix_fmt} {range}");
    }
}

/// The colours asked for are the ones a player shows: BT.709 and tagged so, whether the frames come as the GPU's NV12 or
/// as RGBA. They went out as BT.601 with no tag, and a pink #cc3366 played as #d64463.
#[test]
fn a_video_keeps_its_colours_and_says_which_they_are() {
    let dir = std::env::temp_dir().join(format!("raea-ffmpeg-colours-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let (w, h) = (64usize, 64usize);
    for (rgb, y, cb, cr) in [([255u8, 0, 0], 63u8, 102u8, 240u8), ([0, 255, 0], 173, 42, 26), ([204, 51, 102], 91, 135, 193)] {
        for nv12 in [true, false] {
            let out = dir.join("c.mp4");
            let o = EncodeOpts { width: w as u32, height: h as u32, fps: 30.0, kbps: 4000, quality: None, nv12, realtime: false };
            let Ok(mut e) = Ffmpeg.encoder(&out, &o) else { return eprintln!("skipped: no ffmpeg with an H.264 encoder here") };
            for _ in 0..5 {
                match nv12 {
                    true => e.push_nv12(&[vec![y; w * h], [cb, cr].repeat(w * h / 4)].concat(), w, h).unwrap(),
                    false => e.push(&[rgb[0], rgb[1], rgb[2], 255].repeat(w * h)).unwrap(),
                }
            }
            e.finish(None).unwrap();
            let said = Command::new("ffprobe").args(["-v", "error", "-show_entries", "stream=color_range,color_space,color_transfer,color_primaries", "-of", "csv=p=0"]).arg(&out).output().unwrap();
            assert_eq!(String::from_utf8_lossy(&said.stdout).trim(), "tv,bt709,bt709,bt709", "nv12 {nv12}");
            let shown = Command::new("ffmpeg").args(["-v", "error", "-i"]).arg(&out).args(["-frames:v", "1", "-vf", "scale=in_color_matrix=bt709:in_range=tv", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]).output().unwrap().stdout;
            let px = &shown[(32 * w + 32) * 3..][..3];
            assert!(px.iter().zip(rgb).all(|(a, b)| a.abs_diff(b) <= 4), "nv12 {nv12}: {px:?}, not {rgb:?}");
        }
    }
    std::fs::remove_dir_all(&dir).unwrap();
}
