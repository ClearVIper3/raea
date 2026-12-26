//! What of a video's picture its element shows, so only that is decoded.
use raea_io_media::Part;

/// A part's left and width, made wide enough for its rows to be 16s of pixels where the picture (`f` wide) has room, once
/// divided by `by`: ffmpeg converts the colours of other widths by a coarser path, up to 4 levels off a whole frame's.
pub(crate) fn sixteens((x, w): (u32, u32), f: u32, by: u32) -> (u32, u32) {
    let wide = w.next_multiple_of(16 * by);
    if wide > f { (x, w) } else { (x.min(f - wide), wide) }
}

/// What of a `fw` x `fh` picture a `bw` x `bh` box shows with object-fit: cover, `at` its object-position (the offsets, in
/// the box's px, given the room left over), drawn `zoom` times its laid-out size: the part to decode, a few pixels past
/// what shows so its edges are sampled as the whole picture's would be, and halved while it's drawn at half its size or
/// less. None: the whole picture (it nearly all shows, or its sizes aren't even).
pub(crate) fn cover_part(bw: f32, bh: f32, fw: u32, fh: u32, zoom: f32, at: impl Fn(f32, f32) -> (f32, f32)) -> Option<Part> {
    if !(bw >= 1.0 && bh >= 1.0) || !fw.is_multiple_of(2) || !fh.is_multiple_of(2) || fw < 64 || fh < 64 {
        return None;
    }
    let s = (bw / fw as f32).max(bh / fh as f32);
    let (ox, oy) = at(bw - fw as f32 * s, bh - fh as f32 * s);
    let drawn = s * zoom.max(f32::MIN_POSITIVE);
    let halves = (0..4u32).take_while(|n| drawn * (1u32 << (n + 1)) as f32 <= 1.0).count() as u32;
    // the box on a grid whose cells halve to even sizes; a picture that isn't whole cells is halved less
    (0..=halves).rev().find_map(|n| {
        let cell = 2u32 << n;
        let span = |o: f32, b: f32, f: u32| {
            let (lo, hi) = ((-o / s - 4.0 * cell as f32).max(0.0) as u32, (((b - o) / s + 4.0 * cell as f32).ceil() as u32).min(f));
            let (lo, hi) = (lo / cell * cell, hi.div_ceil(cell) * cell);
            (hi <= f && lo < hi).then_some((lo, hi - lo))
        };
        let ((x, w), (y, h)) = (sixteens(span(ox, bw, fw)?, fw, 1 << n), span(oy, bh, fh)?);
        let size = (w >> n, h >> n);
        (size.0 as u64 * size.1 as u64 * 10 <= fw as u64 * fh as u64 * 9).then_some(Part { at: [x, y, w, h], size })
    })
}

#[cfg(test)]
mod tests {
    use super::{Part, cover_part, sixteens};

    #[test]
    fn a_part_is_what_the_box_shows() {
        let middle = |x: f32, y: f32| (x * 0.5, y * 0.5);
        // 4K in a vertical ad: a third of its width, all its height, its own pixels
        assert_eq!(cover_part(1080.0, 1920.0, 3840, 2160, 1.0, middle), Some(Part { at: [1304, 0, 1232, 2160], size: (1232, 2160) }));
        // hard left and hard right stay inside the picture
        let left = cover_part(1080.0, 1920.0, 3840, 2160, 1.0, |_, y| (0.0, y)).unwrap();
        let right = cover_part(1080.0, 1920.0, 3840, 2160, 1.0, |x, y| (x, y)).unwrap();
        assert_eq!((left.at[0], right.at[0] + right.at[2]), (0, 3840));
        // a picture the size of its box is read whole; one drawn at half its size or less is halved, zoomed in it isn't
        assert_eq!(cover_part(1080.0, 1920.0, 1080, 1920, 1.0, middle), None);
        assert_eq!(cover_part(1080.0, 1920.0, 2160, 3840, 1.0, middle), Some(Part { at: [0, 0, 2160, 3840], size: (1080, 1920) }));
        assert_eq!(cover_part(1080.0, 1920.0, 2160, 3840, 1.1, middle), None);
        assert_eq!(cover_part(0.0, 0.0, 3840, 2160, 1.0, middle), None);
        for at in [0.0, 0.3, 1.0] {
            let p = cover_part(1080.0, 1920.0, 3840, 2160, 1.0, |x, y| (x * at, y)).unwrap();
            assert!(p.size.0.is_multiple_of(16) && p.at[0] + p.at[2] <= 3840, "{p:?}");
        }
        assert_eq!((sixteens((0, 1224), 3840, 1), sixteens((3000, 840), 3840, 1), sixteens((0, 1080), 1080, 1)), ((0, 1232), (2992, 848), (0, 1080)));
        // what covers what
        let (small, big) = (Part { at: [100, 0, 200, 200], size: (200, 200) }, Part { at: [0, 0, 400, 400], size: (400, 400) });
        assert!(Part::covers(Some(big), Some(small)) && !Part::covers(Some(small), Some(big)) && Part::covers(None, None));
        assert!(!Part::covers(Some(big), None) && !Part::covers(Some(Part { size: (200, 200), ..big }), Some(small)));
    }
}
