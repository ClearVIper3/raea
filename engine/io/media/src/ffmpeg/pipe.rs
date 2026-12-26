//! One ffmpeg decoding a take, read ahead of the drawing.
use std::io::Read;
use std::process::Child;

use crate::codec::{Part, R};

/// How many frames an ffmpeg's reader keeps ready past the one last asked for, so the next is decoded while this is drawn
const READY: usize = 2;

/// One ffmpeg decoding forward, its frames read as they come by a thread of its own
pub(super) struct Pipe {
    child: Child,
    pub(super) frames: std::sync::mpsc::Receiver<R<Vec<u8>>>,
    /// the index of the next frame it gives
    pub(super) next: usize,
}

impl Pipe {
    pub(super) fn new(mut child: Child, next: usize, size: usize) -> R<Pipe> {
        let (mut out, mut said) = (child.stdout.take().ok_or("ffmpeg stdout")?, child.stderr.take().ok_or("ffmpeg stderr")?);
        let (tx, frames) = std::sync::mpsc::sync_channel(READY);
        std::thread::spawn(move || {
            loop {
                let mut buf = vec![0u8; size];
                let read = out.read_exact(&mut buf);
                let end = read.is_err();
                let sent = tx.send(read.map(|()| buf).map_err(|e| {
                    let why = std::io::read_to_string(&mut said).unwrap_or_else(|e| e.to_string());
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

/// `part` of a picture in memory, as ffmpeg's filters: the box, and its pixels averaged where it's given smaller
pub(super) fn cut(part: Part) -> String {
    let ([x, y, w, h], (sw, sh)) = (part.at, part.size);
    let crop = format!("crop={w}:{h}:{x}:{y}:exact=1");
    if (sw, sh) == (w, h) { crop } else { format!("{crop},scale={sw}:{sh}:flags=area") }
}
