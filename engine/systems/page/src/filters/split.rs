//! A page cut at its footage: what's under it and what's over it are each drawn by Vello when they change, and kept; the
//! footage, new each frame, is laid between them by one pass (premul.wgsl `fs_footage`). Drawn whole, a caption that
//! holds still over a video was drawn again with every frame of it.
//!
//! Only where that is the same picture: one video on the page, on whole pixels, in no filter and no layer that fades or
//! blends, with nothing over it that blends with what's below. Any other page is painted whole (`Painter::refused`).

use vello::kurbo::{Affine, BezPath, Rect, Shape};
use vello::peniko::{BlendMode, Fill, ImageQuality};

use super::painter::Painter;

/// The footage of a split page: its placeholder's blob, its box on the page (x0, y0, x1, y1 in device px), and a page
/// pixel to a texel of it (x and y scales, then offsets).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Footage {
    pub image: u64,
    pub size: (u32, u32),
    pub at: [f32; 4],
    pub texel: [f32; 4],
}

/// What a split page has beside its scene, which holds what's under the footage.
pub struct Split {
    pub over: vello::Scene,
    pub footage: Footage,
    /// how many of the page's filtered layers are under the footage: the rest are over it
    pub layers: usize,
    /// the prints of what's under and of what's over
    pub prints: [u64; 2],
}

/// A layer open in the page's own scene, to open again in the one over the footage.
pub(super) struct Clip {
    fill: Fill,
    transform: Affine,
    path: BezPath,
    /// it only clips: no fade, no blend
    plain: bool,
}

/// `shape` under `transform` as a box of whole pixels, what's off `page` aside; None when it isn't one.
fn whole_box(transform: Affine, shape: &impl Shape, page: Rect) -> Option<Rect> {
    let [a, b, c, d, ..] = transform.as_coeffs();
    let bounds = shape.bounding_box();
    if b != 0.0 || c != 0.0 || a <= 0.0 || d <= 0.0 || (shape.area().abs() - bounds.area()).abs() > 1e-3 {
        return None;
    }
    let r = transform.transform_rect_bbox(bounds).intersect(page);
    let whole = [r.x0, r.y0, r.x1, r.y1].iter().all(|v| (v - v.round()).abs() < 1e-3);
    (whole && r.width() > 0.0 && r.height() > 0.0).then(|| r.round())
}

impl Painter<'_> {
    /// A layer opened in the page's own scene.
    pub(super) fn opened(&mut self, fill: Fill, transform: Affine, clip: &impl Shape, plain: bool) {
        if self.footage.is_some() && self.open.is_empty() {
            self.clips.push(Clip { fill, transform, path: clip.to_path(0.1), plain });
        }
    }

    /// What's painted now blends with what's below it: no picture of its own to keep once the footage is below.
    pub(super) fn blends(&mut self, blend: BlendMode) {
        self.refused |= self.split.is_some() && self.open.is_empty() && blend != BlendMode::default();
    }

    /// Whether this fill is the page's footage, the page now cut there: what's painted next goes over it.
    pub(super) fn cut(&mut self, transform: Affine, brush: &anyrender::PaintRef<'_>, brush_transform: Option<Affine>, shape: &impl Shape) -> bool {
        let anyrender::Paint::Image(i) = brush else { return false };
        if !self.footage.is_some_and(|f| f.contains(&i.image.data.id())) {
            return false;
        }
        let (w, h) = (i.image.width, i.image.height);
        let as_is = i.sampler.quality == ImageQuality::Medium && i.sampler.alpha == 1.0 && brush_transform.is_none() && shape.as_rect() == Some(Rect::new(0.0, 0.0, w as f64, h as f64));
        let page = self.page;
        let at = (as_is && self.split.is_none() && self.open.is_empty())
            .then(|| self.clips.iter().try_fold(whole_box(transform, shape, page)?, |r, c| Some(r.intersect(whole_box(c.transform, &c.path, page).filter(|_| c.plain)?))))
            .flatten()
            .filter(|r| r.width() > 0.0 && r.height() > 0.0);
        let Some(at) = at else {
            self.refused = true;
            return false;
        };
        let under = self.print();
        self.hash = Default::default();
        let mut over = vello::Scene::new();
        for c in std::mem::take(&mut self.clips) {
            self.root.pop_layer();
            over.push_clip_layer(c.fill, c.transform, &c.path);
            self.affine(c.transform);
            self.shape(&c.path);
            self.clips.push(c);
        }
        let [a, _, _, d, e, f] = transform.inverse().as_coeffs();
        let footage = Footage { image: i.image.data.id(), size: (w, h), at: [at.x0, at.y0, at.x1, at.y1].map(|v| v as f32), texel: [a, d, e, f].map(|v| v as f32) };
        self.split = Some(Split { over, footage, layers: self.layers.len(), prints: [under, 0] });
        true
    }

    /// The page's split, when it has footage and could be cut there.
    pub fn split(&mut self) -> Option<Split> {
        let over = self.print();
        self.split.take().map(|s| Split { prints: [s.prints[0], over], ..s })
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;
    use std::sync::Arc;

    use anyrender::PaintScene;
    use vello::kurbo::RoundedRect;
    use vello::peniko::{Blob, Color, ImageAlphaType, ImageBrush, ImageData, ImageFormat, Mix};

    use super::*;

    const PAGE: Rect = Rect::new(0.0, 0.0, 100.0, 200.0);

    /// A page of a background, `footage` at `at` under `clip`, then `over`: its split, or None when it was refused.
    fn page(clip: &impl Shape, at: Affine, over: impl Fn(&mut Painter)) -> Option<Split> {
        let video = ImageData { data: Blob::new(Arc::new([0u8; 0])), format: ImageFormat::Rgba8, alpha_type: ImageAlphaType::Alpha, width: 50, height: 100 };
        let footage = HashSet::from([video.data.id()]);
        let mut scene = vello::Scene::new();
        let mut p = Painter::new(&mut scene, 100, 200, Some(&footage));
        p.fill(Fill::NonZero, Affine::IDENTITY, Color::BLACK, None, &PAGE);
        p.push_clip_layer(Fill::NonZero, Affine::IDENTITY, clip);
        p.draw_image(ImageBrush::new(video).as_ref(), at);
        over(&mut p);
        p.pop_layer();
        let split = p.split();
        (!p.refused).then_some(split).flatten()
    }

    fn caption(p: &mut Painter, x: f64) {
        p.fill(Fill::NonZero, Affine::translate((x, 0.0)), Color::WHITE, None, &Rect::new(0.0, 0.0, 10.0, 10.0));
    }

    #[test]
    fn a_page_is_cut_at_footage_on_whole_pixels() {
        let s = page(&Rect::new(0.0, 20.0, 100.0, 200.0), Affine::scale(2.0), |p| caption(p, 5.0)).unwrap();
        assert_eq!((s.footage.at, s.footage.texel, s.footage.size), ([0.0, 20.0, 100.0, 200.0], [0.5, 0.5, 0.0, 0.0], (50, 100)));
    }

    #[test]
    fn each_print_is_of_its_own_part() {
        let of = |scale, x| page(&PAGE, Affine::scale(scale), move |p| caption(p, x)).unwrap();
        let (was, zoomed, moved) = (of(2.0, 5.0), of(3.0, 5.0), of(2.0, 6.0));
        assert_eq!(was.prints, zoomed.prints);
        assert_ne!(was.footage.texel, zoomed.footage.texel);
        assert_eq!((was.prints[0], was.footage.at), (moved.prints[0], moved.footage.at));
        assert_ne!(was.prints[1], moved.prints[1]);
    }

    #[test]
    fn a_page_it_would_change_is_painted_whole() {
        let still = |_: &mut Painter| {};
        let two = Affine::scale(2.0);
        assert!(page(&PAGE, two, still).is_some());
        assert!(page(&RoundedRect::from_rect(PAGE, 8.0), two, still).is_none(), "round corners");
        assert!(page(&Rect::new(0.0, 20.5, 100.0, 200.0), two, still).is_none(), "a clip on half a pixel");
        assert!(page(&PAGE, Affine::translate((10.5, 0.0)), still).is_none(), "footage on half a pixel");
        assert!(page(&PAGE, two * Affine::rotate(0.1), still).is_none(), "turned footage");
        let blended = |p: &mut Painter| {
            p.push_layer(Fill::NonZero, Mix::Multiply, 1.0, Affine::IDENTITY, &PAGE, None, None);
            p.pop_layer();
        };
        assert!(page(&PAGE, two, blended).is_none(), "a blend over it");
        let faded = |p: &mut Painter| {
            p.push_layer(Fill::NonZero, BlendMode::default(), 0.5, Affine::IDENTITY, &PAGE, None, None);
            caption(p, 5.0);
            p.pop_layer();
        };
        assert!(page(&PAGE, two, faded).is_some(), "a fade over it blends with nothing below");
    }
}
