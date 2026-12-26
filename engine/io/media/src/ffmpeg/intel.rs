//! Intel's video engines (Quick Sync), as a workspace's server names them in RAEA_VIDEO_DEVICE: takes decoded there and
//! cuts encoded there, which leaves the CPU's share of the machine's power to the GPU. A take is decoded through VA-API,
//! and only the part of it that's drawn comes back to memory: of a 4K frame in a vertical ad, a third. Never through the
//! h264_qsv or hevc_qsv decoders, the same engines behind Intel's own library: after a seek they give frames up to 5 too
//! early, where VA-API gives software's own, byte for byte.
use crate::codec::{EncodeOpts, Part};

/// The render node to decode and encode on (RAEA_VIDEO_DEVICE); None: in software. A machine that names one and can't use it
/// fails: nothing goes back to software unsaid.
pub(super) fn device() -> Option<&'static str> {
    static NODE: std::sync::OnceLock<Option<String>> = std::sync::OnceLock::new();
    NODE.get_or_init(|| std::env::var("RAEA_VIDEO_DEVICE").ok().filter(|d| !d.is_empty())).as_deref()
}

/// How the hardware hands over a stream it reads as software does (its own format, and software's for it), None for one it
/// doesn't: H.264 at 8 bits, HEVC at 8 or 10, 4:2:0, in limited range. The rest is decoded in software: other samplings,
/// and full range, which the hardware's scaler would squeeze.
pub(super) fn reads(codec: &str, pix_fmt: &str, range: &str) -> Option<[&'static str; 2]> {
    match (codec, pix_fmt) {
        _ if range == "pc" => None,
        ("h264" | "hevc", "yuv420p") => Some(["nv12", "yuv420p"]),
        ("hevc", "yuv420p10le") => Some(["p010", "yuv420p10le"]),
        _ => None,
    }
}

/// ffmpeg's arguments before the input: decoded on `device`, its frames left there
pub(super) fn decode(device: &str) -> Vec<String> {
    let init = format!("vaapi=va:{device}");
    ["-init_hw_device", &init, "-hwaccel", "vaapi", "-hwaccel_device", "va", "-hwaccel_output_format", "vaapi"].map(String::from).to_vec()
}

/// The filters that bring a decoded frame (`whole` large) to memory: `part` of it, cut and made smaller on the chip, in
/// `formats` (`reads`). From there its colours are made RGB as software's are, to the same bytes on every kind of take the
/// first server held: the hardware's own RGB is 5 levels off on average, and NV12 straight to RGB up to 49.
pub(super) fn handed_over(part: Option<Part>, whole: (u32, u32), [chip, memory]: [&str; 2]) -> String {
    let ([x, y, w, h], (sw, sh)) = part.map_or(([0, 0, whole.0, whole.1], whole), |p| (p.at, p.size));
    // the scaler's size is said even where nothing is scaled: without it the frame comes back whole
    format!("crop={w}:{h}:{x}:{y}:exact=1,scale_vaapi=w={sw}:h={sh}:format={chip},hwdownload,format={chip},format={memory}")
}

/// Whether a cut is encoded there: at a bitrate, up to H.264's 4096 pixels a side. One that asks for a quality is a master's:
/// this encoder has no constant quality in its low-power mode, so libx264 makes it.
pub(super) fn encodes(o: &EncodeOpts) -> bool {
    device().is_some() && o.quality.is_none() && o.width.max(o.height) <= 4096
}

/// ffmpeg's arguments before the input for an encode on `device`
pub(super) fn encoding(device: &str) -> Vec<String> {
    let init = format!("vaapi=va:{device}");
    ["-init_hw_device", &init, "-init_hw_device", "qsv=qs@va"].map(String::from).to_vec()
}

/// The encoder's own arguments, its rate the caller's. Of twelve settings on a real take at 20 Mbit/s (UHD 770, 26 December
/// 2026) the low-power encoder at its best preset was the cleanest in the darks (5 to 8% of dark blocks step, libx264 3 to
/// 6, the plain one 7 to 10, which a person couldn't tell from libx264) and the fastest: 5.3 s against libx264's 14.5.
pub(super) const ENCODER: [&str; 8] = ["-c:v", "h264_qsv", "-low_power", "1", "-preset", "veryslow", "-g", "60"];
