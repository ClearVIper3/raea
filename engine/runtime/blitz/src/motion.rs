//! raea's 2D page on Blitz: the same calls as raea_runtime_blitz::js's page (src/page.rs there),
//! so sdk/react's BevyPage drives either. The composition's elements arrive as raea_runtime_blitz::js's wants, are diffed into its
//! wire ops by the same Tree, and are applied to a Blitz document (ops.rs); the page is painted by Vello on the App's
//! device into its Image (lib.rs). A render reads a frame back (raea_runtime_blitz::js's offscreen readback, the MP4 encoder's one
//! copy); live play draws the page's texture where it is.

use std::collections::HashMap;
use std::path::Path;
use std::sync::Arc;

use bevy::prelude::*;
use bevy::window::ExitCondition;
use raea_core_wire::tree::{Tree, Want};
use raea_io_media::Part;
use blitz_dom::LocalName;

use raea_sys_page::ops::{self, Nodes};
use raea_sys_page::{Docs, Page, PageImage}; use crate::PagePlugin;

mod read;
mod manifest;
mod words;
mod place;

type R<T> = Result<T, String>;

/// Updates a page waits for its images and stylesheets before it's drawn anyway.
const LOADING_UPDATES: usize = 600;

pub struct BlitzPage {
    app: App,
    page: Entity,
    pub w: u32,
    pub h: u32,
    tree: Tree,
    nodes: Nodes,
    /// the faces every document here is given (B0d)
    fonts: Option<blitz_dom::FontContext>,
    /// each video's decoder and the frame each video element shows
    videos: Videos,
    /// elements whose picture is a texture (place_texture_at): the placeholder each holds
    views: HashMap<u64, vello::peniko::ImageData>,
    /// what of its picture an element's texture is (a video's frame decoded only where it's drawn): the picture's size, and
    /// the part
    parts: HashMap<u64, ((u32, u32), Part)>,
    /// each video element's frame texture (place_frame_in), written again as its frame changes
    frames: HashMap<u64, bevy::render::render_resource::Texture>,
    /// each <Screen>'s nested composition: a document of its own, drawn into its own Image
    subs: HashMap<String, Sub>,
    /// a render's clock: this frame (s), the frame before it (s) and its frame rate
    clock: Option<(f64, f64, f64)>,
    /// RAEA_PAGE_DUMP writes this page (`dump`); off for a page beside the composition's (raea-runtime-render's image rows)
    dumps: bool,
}

/// The label of a render's frame copy, the one copy to the CPU a render makes (its encoder's: B1d, tools/readbacks.sh)
pub const ENCODER_COPY: &str = "raea encoder frame";
/// A <Screen>'s picture read back for the 3D it's drawn in: a still's, or a fed render's on the screen's first frame
/// (after that it's copied on the GPU, Engine::copy_screen; B1d)
const SCREEN_COPY: &str = "raea screen picture";

/// A <Screen>'s page: its entity (document and Image), size, and its elements as diffed and applied.
struct Sub {
    page: Entity,
    w: u32,
    h: u32,
    tree: Tree,
    nodes: Nodes,
}

/// Node `n` drawn as an image: `data` (RGBA8, straight) its raster, `w` x `h`, its layout made again for the picture's
/// size.
pub fn picture(doc: &mut blitz_dom::BaseDocument, n: blitz_dom::NodeId, w: u32, h: u32, data: vello::peniko::Blob<u8>) {
    picture_of(doc, n, w, h, data, None)
}

/// `picture`, `data` holding only `part` of it
fn picture_of(doc: &mut blitz_dom::BaseDocument, n: blitz_dom::NodeId, w: u32, h: u32, data: vello::peniko::Blob<u8>, part: Option<Part>) {
    let Some(node) = doc.get_node_mut(n) else { return };
    let Some(el) = node.element_data_mut() else { return };
    el.special_data = blitz_dom::node::SpecialElementData::Image(Box::new(blitz_dom::node::ImageData::Raster(blitz_dom::node::RasterImageData { width: w, height: h, data, part: part.map(|p| blitz_dom::node::RasterPart { at: p.at, size: p.size }) })));
    node.clear_layout_cache();
    node.insert_damage(raea_sys_page::ALL_DAMAGE);
    node.mark_ancestors_dirty();
}

/// One reader of a file: its decoder, what of the picture its frames hold, the frame it gave last (its index and
/// picture), and when it was last asked.
struct Reader {
    dec: Box<dyn raea_io_media::VideoDecoder>,
    part: Option<Part>,
    last: Option<(i64, Arc<raea_io_media::Frame>)>,
    used: u64,
}

/// The most readers one file gets: elements past this many, each at its own place in the file, share the one asked
/// longest ago.
const READERS: usize = 4;
/// How far ahead of its last frame a reader is still the one to read on with (frames): a decoder reads on faster
/// than it seeks.
const AHEAD: i64 = 60;

/// Video elements' frames: a file's readers, and the frame each element shows (file, frame index), so a frame already
/// shown isn't decoded again. One decoder a file made two elements on one clip seek it back and forth: the same
/// frame asked for twice restarted the ffmpeg CLI's decoder at every frame (11-30: 1.66 s a frame on the farm where
/// one element took 0.23 s). So a frame a reader just gave is given again, and an element at another place in the
/// file reads with a reader of its own.
#[derive(Default)]
pub struct Videos {
    readers: HashMap<std::path::PathBuf, Vec<Reader>>,
    shown: HashMap<u64, Shown>,
    /// elements whose view of a file moved as it played: they're given its whole picture (a decoder starts again for
    /// each part it's asked)
    moved: std::collections::HashSet<(u64, std::path::PathBuf)>,
    tick: u64,
}

/// What an element shows: the file, its frame's index, and what of the picture it was given
struct Shown {
    file: std::path::PathBuf,
    key: i64,
    part: Option<Part>,
}

/// Which of a file's readers gives frame `key`: (the reader, whether its last frame is that one). The one that gave
/// it last; else the nearest one behind it within AHEAD; else one that has read nothing; else None (open another, or
/// take the one asked longest ago).
fn pick(last: &[Option<i64>], key: i64) -> Option<(usize, bool)> {
    if let Some(i) = last.iter().position(|l| *l == Some(key)) {
        return Some((i, true));
    }
    let behind = last.iter().enumerate().filter_map(|(i, l)| l.filter(|l| *l < key && key - *l <= AHEAD).map(|l| (key - l, i))).min();
    behind.map(|(_, i)| (i, false)).or_else(|| last.iter().position(|l| l.is_none()).map(|i| (i, false)))
}

impl Videos {
    /// A file's first reader, opened when there's none.
    fn first(&mut self, file: &Path) -> R<&mut Reader> {
        if !self.readers.contains_key(file) {
            self.readers.insert(file.to_path_buf(), vec![Reader { dec: raea_io_media::open_video(file)?, part: None, last: None, used: 0 }]);
        }
        self.readers.get_mut(file).and_then(|rs| rs.first_mut()).ok_or_else(|| format!("{}: no reader", file.display()))
    }

    /// The size of a file's picture.
    pub fn size(&mut self, file: &Path) -> R<(u32, u32)> {
        let i = self.first(file)?.dec.info();
        Ok((i.width, i.height))
    }

    /// `v`'s frame at its time and what of the picture it holds (at least `want`; None: all of it), or None when its
    /// element shows that frame already. A time past the source's last
    /// frame (a looped or held clip run long) gives its last frame, as raea_runtime_blitz::js's page does.
    pub fn frame(&mut self, v: &raea_core_wire::tree::VideoAt, want: Option<Part>) -> R<Option<(Arc<raea_io_media::Frame>, Option<Part>)>> {
        let index = self.first(&v.file)?.dec.index_at(v.at).map(|i| i as i64);
        let key = index.unwrap_or((v.at * 1e6) as i64 + (1 << 40));
        let mut want = want;
        if let Some(s) = self.shown.get(&v.id).filter(|s| s.file == v.file) {
            let covered = Part::covers(s.part, want);
            if s.key == key && covered {
                return Ok(None);
            }
            // the shot goes on and its view has moved past what it was given
            if !covered && (0..=AHEAD).contains(&(key - s.key)) {
                self.moved.insert((v.id, v.file.clone()));
            }
        }
        if want.is_some() && self.moved.contains(&(v.id, v.file.clone())) {
            want = None;
        }
        self.tick += 1;
        let tick = self.tick;
        let rs = self.readers.get_mut(&v.file).ok_or("no reader")?;
        // a reader whose frames don't hold what's wanted is no reader of it, whatever it read last
        let last: Vec<Option<i64>> = rs.iter().map(|r| r.last.as_ref().map(|l| if Part::covers(r.part, want) { l.0 } else { i64::MAX })).collect();
        // a source with no frame times has one reader, asked for whatever comes
        let i = match index.map(|_| pick(&last, key)) {
            None => 0,
            Some(Some((i, true))) => {
                rs[i].used = tick;
                return Ok(rs[i].last.as_ref().map(|l| (l.1.clone(), rs[i].part)));
            }
            Some(Some((i, false))) => i,
            Some(None) if rs.len() < READERS => {
                rs.push(Reader { dec: raea_io_media::open_video(&v.file)?, part: None, last: None, used: 0 });
                rs.len() - 1
            }
            Some(None) => rs.iter().enumerate().min_by_key(|(_, r)| r.used).map_or(0, |(i, _)| i),
        };
        let r = &mut rs[i];
        // it starts anew here (its first frame, or another place in the file), so it reads what's wanted now
        let goes_on = r.last.as_ref().is_some_and(|l| (0..=AHEAD).contains(&(key - l.0))) && Part::covers(r.part, want);
        if !goes_on && r.part != want {
            r.part = if r.dec.part(want) { want } else { None };
        }
        r.used = tick;
        let f = match r.dec.frame_at(v.at) {
            Ok(f) => f,
            Err(e) => {
                let i = r.dec.info();
                let end = (i.duration - 0.5 / i.fps.max(1.0)).max(0.0);
                if v.at > end { r.dec.frame_at(end).map_err(|e2| format!("{}: {e2} (asked for {:.3} s: {e})", v.file.display(), v.at))? } else { return Err(format!("{}: {e}", v.file.display())) }
            }
        };
        let f = Arc::new(f);
        r.last = Some((key, f.clone()));
        Ok(Some((f, r.part)))
    }

    /// `v`'s frame, holding `part` of the picture, is now its element's.
    pub fn shows(&mut self, v: raea_core_wire::tree::VideoAt, part: Option<Part>) {
        let Some(d) = self.readers.get_mut(&v.file).and_then(|rs| rs.first_mut()).map(|r| &mut r.dec) else { return };
        let key = d.index_at(v.at).map(|i| i as i64).unwrap_or((v.at * 1e6) as i64 + (1 << 40));
        self.shown.insert(v.id, Shown { file: v.file, key, part });
    }

    /// Each video element of one document (`nodes`'s) shown at its time: what a page with no nested documents or
    /// texture slots needs (sdk/react's WorldPagePlugin).
    pub fn place(&mut self, doc: &mut blitz_dom::BaseDocument, nodes: &Nodes, videos: Vec<raea_core_wire::tree::VideoAt>) -> R<()> {
        for v in videos {
            let Some(n) = ops::node(nodes, v.id) else { continue };
            if let Some((f, _)) = self.frame(&v, None)? {
                // a framed video's crop, as BlitzPage::place_videos takes it (its box as last laid out)
                let crop = v.fit.and_then(|fit| {
                    let size = doc.get_node(n).filter(|n| n.is_element())?.final_layout().size;
                    fit_rect(size.width, size.height, f.width, f.height, &fit)
                });
                match crop {
                    Some([x, y, w, h]) => {
                        let row = f.width as usize * 4;
                        let mut px = Vec::with_capacity(w as usize * h as usize * 4);
                        for r in y..y + h {
                            let at = r as usize * row + x as usize * 4;
                            px.extend_from_slice(&f.rgba[at..at + w as usize * 4]);
                        }
                        picture(doc, n, w, h, vello::peniko::Blob::new(Arc::new(px)));
                    }
                    None => picture(doc, n, f.width, f.height, vello::peniko::Blob::new(Arc::new(f.rgba.clone()))),
                }
                self.shows(v, None);
            }
        }
        Ok(())
    }

    /// Element `id` shows something else.
    pub fn forget(&mut self, id: u64) {
        self.shown.remove(&id);
    }
}

/// The part of a `fw` x `fh` frame a framed video shows in its `bw` x `bh` box ([x, y, w, h] in the frame's pixels),
/// shown stretched to the box (its aspect is the box's): the frame at `fit.scale` times cover (at least cover, so it
/// always fills), with `fit.at` on `fit.to` as near as that keeps it inside the frame. The size is rounded from the box
/// and the scale alone, so it holds while they do (a new size lays the element out again); the origin rounds to whole
/// pixels, the same in every path (render, play, a plain App). None: no box yet, or no frame.
pub fn fit_rect(bw: f32, bh: f32, fw: u32, fh: u32, fit: &raea_core_wire::tree::VideoFit) -> Option<[u32; 4]> {
    if !(bw >= 1.0 && bh >= 1.0) || fw == 0 || fh == 0 {
        return None;
    }
    let s = (bw / fw as f32).max(bh / fh as f32) * fit.scale.max(1.0);
    let (w, h) = (((bw / s).round() as u32).clamp(1, fw), ((bh / s).round() as u32).clamp(1, fh));
    let x = (fit.at.0 * fw as f32 - fit.to.0 * w as f32).round().clamp(0.0, (fw - w) as f32) as u32;
    let y = (fit.at.1 * fh as f32 - fit.to.1 * h as f32).round().clamp(0.0, (fh - h) as f32) as u32;
    Some([x, y, w, h])
}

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

/// RAEA_PAGE_TIMES: the frames' CPU cost said as the page goes (raea_sys_page::TIMES)
impl Drop for BlitzPage {
    fn drop(&mut self) {
        if let Some(r) = raea_sys_page::TIMES.report() {
            eprintln!("raea-runtime-blitz times: {r}");
        }
    }
}

impl BlitzPage {
    /// A page `w` x `h`, transparent where nothing draws, with the WOFF2 faces in `fonts` (raea's engine/core/fonts), on the
    /// device `render` makes (the process's shared device, so live play draws the page's texture as it is); None:
    /// Bevy's own.
    pub fn new_on(w: u32, h: u32, fonts: Option<&Path>, render: Option<bevy::render::settings::RenderCreation>) -> R<BlitzPage> {
        let mut app = App::new();
        let mut group = DefaultPlugins
            .set(WindowPlugin { primary_window: None, exit_condition: ExitCondition::DontExit, close_when_requested: false, ..default() })
            .set(bevy::log::LogPlugin { level: bevy::log::Level::WARN, filter: format!("{}bevy_log=off,bevy_asset::io::web=error,bevy_asset::io::source=error,fontdb=error", bevy::log::DEFAULT_FILTER), ..default() })
            // the render world stays the App's sub-app, as raea_runtime_blitz::js's page keeps it: a readback waits on the device it
            // finds there (offscreen.rs), and the page's textures are looked up in it. Pipelined, the frame's readback
            // ran 32 updates without a wait and came back empty under a busy 3D render (kitchen/sky.tsx, real/*.tsx)
            .disable::<bevy::render::pipelined_rendering::PipelinedRenderingPlugin>();
        if let Some(render_creation) = render {
            group = group.set(bevy::render::RenderPlugin { render_creation, ..default() });
        }
        // the registered Bevy plugins' changes, as raea-runtime-render's Engine's, and no WinitPlugin (raea_runtime_plugins::group):
        // two Apps in a process can't each make an event loop (the plugin build's page panicked; #182 on Linux)
        app.add_plugins(raea_runtime_plugins::group(group)).add_plugins(PagePlugin);
        app.finish();
        app.cleanup();
        crate::js::one_thread(&mut app);
        let config_fonts = fonts.map(raea_sys_page::fonts::context);
        // bevy_text on the same faces (B0d)
        if let Some(dir) = fonts {
            raea_sys_page::fonts::share_with_text(app.world_mut(), dir);
        }
        let (page, nodes) = raea_sys_page::open_doc(app.world_mut(), w, h, config_fonts.clone());
        // the image is made by the first update
        app.update();
        Ok(BlitzPage { app, page, w, h, tree: Tree::default(), nodes, fonts: config_fonts, videos: Videos::default(), views: HashMap::new(), parts: HashMap::new(), frames: HashMap::new(), subs: HashMap::new(), clock: None, dumps: true })
    }

    /// The page's document replaced by an HTML file, parsed by Blitz (an HTML page, a WPT test); its URLs resolve
    /// beside it, and root-absolute ones under `root` when given.
    pub fn open_html(&mut self, path: &Path, root: Option<&Path>) -> R<()> {
        let html = std::fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
        let at = Page { size: UVec2::new(self.w, self.h), scale: 1.0 };
        let mut config = raea_sys_page::config(at);
        config.net_provider = Some(Arc::new(raea_sys_page::net::FileNet { roots: root.map(Path::to_path_buf).into_iter().collect() }));
        let abs = dunce::canonicalize(path).map_err(|e| format!("{}: {e}", path.display()))?;
        config.base_url = Some(url::Url::from_file_path(&abs).map_err(|_| format!("{}: not a file URL", abs.display()))?.to_string());
        config.font_ctx = self.fonts.clone();
        // a byte order mark is the decoder's, never the document's (it also hid `<?xml` from Blitz's sniffing); the
        // file type picks the parser as Chrome's MIME type does, .xht/.xhtml/.xml being application/xhtml+xml
        let html = html.strip_prefix('\u{feff}').unwrap_or(&html);
        let xml = matches!(path.extension().and_then(|e| e.to_str()), Some("xht" | "xhtml" | "xml"));
        let doc = match xml {
            true => blitz_html::HtmlDocument::from_xml(html, config),
            false => blitz_html::HtmlDocument::from_html(html, config),
        }
        .into_inner();
        self.app.world_mut().non_send_mut::<Docs>().0.insert(self.page, doc);
        self.app.world_mut().entity_mut(self.page).remove::<raea_sys_page::Rendered>();
        self.tree = Tree::default();
        Ok(())
    }

    /// The page made to match `want` (parents before children) with each parent's children in `order`'s order.
    pub fn sync(&mut self, want: &[Want], order: &HashMap<u64, Vec<u64>>) {
        let starts = self.mount_starts(want);
        let (ops, gone) = self.tree.diff(want, order);
        if ops.is_empty() {
            return;
        }
        // an element gone or made again has no picture: its video's frame and its placeholder are placed again
        for id in gone.iter().copied().chain(ops.iter().filter_map(|o| match o {
            raea_core_wire::Op::Create { id, .. } => Some(*id),
            _ => None,
        })) {
            self.videos.forget(id);
            self.parts.remove(&id);
            self.frames.remove(&id);
            // its Vello override let go too, as place_picture and unplace do (a <Screen>'s 3D-under element is remade each frame)
            self.views.remove(&id).into_iter().for_each(|old| raea_sys_page::view(&mut self.app, old, None));
        }
        let mut docs = self.app.world_mut().non_send_mut::<Docs>();
        let doc = docs.0.get_mut(&self.page).expect("the page's document");
        ops::apply(doc, &mut self.nodes, ops);
        // a render that skips frames (`--at`, a frame alone) meets elements after they began: at the composition's start,
        // or their <Sequence>'s. Their CSS animations run from there, as in a render of every frame: the document is
        // resolved at the earliest (between the last frame drawn and this one, so time still only goes forward), and each
        // element that began later has its animations begun that much later. Resolving every element at the earliest
        // <Sequence> start put css/anim.tsx's A, in none, 10 frames behind; with no <Sequence> at all, every animation
        // began on the frame itself (11-22).
        if let Some(at) = starts.iter().map(|s| s.1).min_by(f64::total_cmp) {
            doc.resolve(at);
            for &(id, t) in starts.iter().filter(|s| s.1 > at) {
                if let Some(n) = ops::node(&self.nodes, id) {
                    doc.delay_animations(n, t - at);
                }
            }
        }
    }

    /// Each element `want` adds and when it began, in seconds: its <Sequence>'s start (data-raea-start, frames), else
    /// the composition's (0), when that lies after the last frame drawn and before this one.
    fn mount_starts(&self, want: &[Want]) -> Vec<(u64, f64)> {
        let Some((now, before, fps)) = self.clock else {
            return vec![];
        };
        let by: HashMap<u64, &Want> = want.iter().map(|w| (w.id, w)).collect();
        let start_of = |mut id: u64| {
            while let Some(w) = by.get(&id) {
                if let Some(v) = w.props.get("data-raea-start") {
                    return v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok()));
                }
                id = w.parent;
            }
            None
        };
        want.iter()
            .filter(|w| ops::node(&self.nodes, w.id).is_none())
            .map(|w| (w.id, start_of(w.id).unwrap_or(0.0) / fps))
            .filter(|&(_, t)| t > before && t < now)
            .collect()
    }

    fn loading(&mut self) -> bool {
        let docs = self.app.world().non_send::<Docs>();
        docs.0.values().any(|d| d.has_pending_critical_resources())
    }

    /// The document and node holding element `id`: the page's, or a <Screen>'s.
    fn locate(&self, id: u64) -> Option<(Entity, blitz_dom::NodeId)> {
        ops::node(&self.nodes, id).map(|n| (self.page, n)).or_else(|| self.subs.values().find_map(|s| ops::node(&s.nodes, id).map(|n| (s.page, n))))
    }

    fn gpu(&self, image: &Handle<Image>) -> Option<bevy::render::render_resource::Texture> {
        let render = self.app.get_sub_app(bevy::render::RenderApp)?;
        let images = render.world().get_resource::<bevy::render::render_asset::RenderAssets<bevy::render::texture::GpuImage>>()?;
        images.get(image).map(|g| g.texture.clone())
    }

    fn image_of(&self, page: Entity) -> Option<Handle<Image>> {
        self.app.world().get::<PageImage>(page).map(|i| i.0.clone())
    }

    pub fn app(&mut self) -> &mut App {
        &mut self.app
    }

    /// The page's size as drawn.
    pub fn size(&self) -> (u32, u32) {
        (self.w, self.h)
    }

    /// Whether the page's GPU still runs work (raea-gpu-device check.rs `canary`).
    pub fn canary(&self) -> R<()> {
        let render = self.app.get_sub_app(bevy::render::RenderApp).ok_or("the page's render world")?;
        let device = render.world().resource::<bevy::render::renderer::RenderDevice>().wgpu_device();
        let queue = render.world().resource::<bevy::render::renderer::RenderQueue>();
        raea_gpu_device::check::canary(device, queue)
    }

    /// The page drawn and read back is `page` (a root the host mounted on this App: an HTML composition, html.rs).
    pub fn show(&mut self, page: Entity) {
        self.page = page;
    }

    /// The page drawn at frame `f` of a composition at `fps`: its CSS animations and transitions where they are then.
    pub fn at_frame(&mut self, f: i64, fps: f64) {
        let now = f as f64 / fps;
        self.clock = Some((now, self.clock.map_or(f64::NEG_INFINITY, |c| c.0), fps));
        self.app.world_mut().resource_mut::<raea_sys_page::PageClock>().0 = Some(now);
    }

    /// The page and every <Screen> drawn and read back together: the page's rows, and each screen's by name.
    pub fn frame_all(&mut self) -> R<(Vec<u8>, Vec<(String, u32, u32, Vec<u8>)>)> {
        if self.subs.is_empty() {
            return Ok((self.frame()?, vec![]));
        }
        for _ in 0..LOADING_UPDATES {
            if !self.loading() {
                break;
            }
            self.app.update();
            std::thread::yield_now();
        }
        self.dump();
        let mut keys: Vec<String> = self.subs.keys().cloned().collect();
        keys.sort();
        let mut images = vec![(self.image(), self.w, self.h)];
        for k in &keys {
            let s = &self.subs[k];
            images.push((self.image_of(s.page).ok_or_else(|| format!("screen {k:?} has no image yet"))?, s.w, s.h));
        }
        let labelled: Vec<_> = images.iter().enumerate().map(|(k, (i, w, h))| (i.clone(), *w, *h, if k == 0 { ENCODER_COPY } else { SCREEN_COPY })).collect();
        let mut got = self.read(&labelled)?.into_iter();
        self.layers();
        let page = got.next().ok_or("no page frame")?;
        let subs = keys.into_iter().zip(got).map(|(k, px)| (k.clone(), self.subs[&k].w, self.subs[&k].h, px)).collect();
        Ok((page, subs))
    }

}

#[cfg(test)]
mod readers {
    use super::{Part, cover_part, pick, sixteens};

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

    #[test]
    fn a_frame_just_given_is_given_again_and_another_place_gets_its_own_reader() {
        // two elements on one clip at one time: the second takes the first's frame
        assert_eq!(pick(&[Some(154)], 154), Some((0, true)));
        // the next frame reads on with the reader just behind it
        assert_eq!(pick(&[Some(154)], 155), Some((0, false)));
        // a frame behind every reader, or far ahead, is no reader's: another opens
        assert_eq!(pick(&[Some(154)], 153), None);
        assert_eq!(pick(&[Some(154)], 154 + super::AHEAD + 1), None);
        // of two readers, the nearest behind; a reader that has read nothing only when none is behind
        assert_eq!(pick(&[Some(100), Some(790)], 791), Some((1, false)));
        assert_eq!(pick(&[Some(100), None], 101), Some((0, false)));
        assert_eq!(pick(&[Some(100), None], 900), Some((1, false)));
    }
}
