//! A film the Mac's reader can't decode past a point says so: the reader answers nil for a failure and for the film's
//! end alike, and a failure taken for the end held the last good frame as if the film stopped there.
#![cfg(all(feature = "apple", target_vendor = "apple"))]
use raea_io_media::codec::Backend;

#[test]
fn a_reader_that_fails_is_not_the_end_of_the_film() {
    let dir = std::env::temp_dir().join(format!("raea-reader-failed-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let film = dir.join("film.mp4");
    let made = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=4", "-pix_fmt", "yuv420p", "-c:v", "libx264", "-g", "15", "-movflags", "+faststart"])
        .arg(&film)
        .status()
        .is_ok_and(|s| s.success());
    if !made {
        return eprintln!("skipped: no ffmpeg here");
    }
    let read = |t| raea_io_media::apple::Apple.open_video(&film).expect("open").frame_at(t).map(|f| f.pts);
    assert!(read(3.9).is_ok_and(|pts| (pts - 3.9).abs() < 0.05));
    // the second half's pictures written over, the tables that list them left as they are
    let mut bytes = std::fs::read(&film).unwrap();
    let mdat = bytes.windows(4).position(|w| w == b"mdat").unwrap() + 4;
    let half = mdat + (bytes.len() - mdat) / 2;
    bytes[half..].fill(0xff);
    std::fs::write(&film, bytes).unwrap();
    assert!(read(0.5).is_ok(), "what comes before is still read");
    let e = read(3.9).expect_err("a frame that can't be decoded isn't there");
    assert!(e.contains("the video decoder failed"), "{e}");
    std::fs::remove_dir_all(&dir).unwrap();
}
