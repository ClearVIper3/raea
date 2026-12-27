//! The page without a browser: elements and CSS laid out by Blitz and painted to pixels, which the scene shows as a
//! surface.
use anyrender::recording::RenderCommand;
use anyrender::{Paint, Scene, render_to_buffer};
use anyrender_vello_cpu::VelloCpuImageRenderer;
use blitz_dom::{BaseDocument, DocumentConfig, FontContext, LocalName, NodeId, QualName, ns, qual_name};
use blitz_traits::net::{NetHandler, NetProvider, Request};
use blitz_traits::shell::{ColorScheme, Viewport};
use blitz_traits::time::Timestamp;
use kurbo::{Affine, Rect, Shape};
use napi::bindgen_prelude::Buffer;
use napi_derive::napi;
use std::cell::RefCell;
use std::sync::Arc;

thread_local! {
    /// The computer's fonts, read once, and the film's own.
    static FONTS: RefCell<FontContext> = RefCell::default();
}

/// Adds a font file; its families are used by name.
#[napi]
pub fn font(bytes: Buffer) {
    FONTS.with_borrow_mut(|f| f.collection.register_fonts(Vec::from(bytes).into(), None));
}

/// Images come from files.
struct Files;
impl NetProvider for Files {
    fn fetch(&self, _: usize, request: Request, handler: Box<dyn NetHandler>) {
        let url = request.url.to_string();
        match request.url.to_file_path().map_err(|_| "not a file".into()).and_then(|p| std::fs::read(p).map_err(|e| e.to_string())) {
            Ok(bytes) => handler.bytes(url, bytes.into()),
            Err(e) => handler.error(url, e),
        }
    }
}

/// Where a drawing leaves ink: shadows and overhanging letters too.
fn ink(scene: &Scene) -> Option<Rect> {
    scene.commands.iter().filter_map(|c| {
        Some(match c {
            RenderCommand::Fill(c) if matches!(c.brush, Paint::Solid(c) if c.components[3] == 0.0) => return None,
            RenderCommand::Fill(c) => c.transform.transform_rect_bbox(c.shape.bounding_box()),
            RenderCommand::Stroke(c) => c.transform.transform_rect_bbox(c.shape.bounding_box().inflate(c.style.width, c.style.width)),
            RenderCommand::BoxShadow(c) => {
                let by = c.spread + c.std_dev * 3.0;
                c.transform.transform_rect_bbox((c.box_shape.rect + c.offset).inflate(by, by))
            }
            RenderCommand::GlyphRun(c) => {
                let s = c.font_size as f64;
                let one = |g: &anyrender::Glyph| Rect::new(g.x as f64 - s * 0.3, g.y as f64 - s * 1.1, g.x as f64 + s * 1.3, g.y as f64 + s * 0.4);
                c.transform.transform_rect_bbox(c.glyphs.iter().map(one).reduce(|a, b| a.union(b))?)
            }
            RenderCommand::PushLayer(c) if c.filter.is_some() => c.transform.transform_rect_bbox(c.clip.bounding_box()),
            _ => return None,
        })
    }).reduce(|a, b| a.union(b))
}

/// What a page looks like: its pixels, premultiplied, and the part of the page they cover.
#[napi(object)]
pub struct Picture {
    pub pixels: Buffer,
    pub width: u32,
    pub height: u32,
    pub at: Vec<f64>,
}

#[napi]
pub struct Page {
    doc: BaseDocument,
    nodes: Vec<NodeId>,
    size: (u32, u32),
}

fn name(name: &str) -> QualName {
    QualName::new(None, ns!(), LocalName::from(name))
}

#[napi]
impl Page {
    /// Node 0 is the page itself.
    #[napi(constructor)]
    pub fn new(width: u32, height: u32) -> Page {
        let mut doc = BaseDocument::new(DocumentConfig {
            viewport: Some(Viewport::new(width, height, 1.0, ColorScheme::Light)),
            font_ctx: Some(FONTS.with_borrow(Clone::clone)),
            net_provider: Some(Arc::new(Files)),
            base_url: Some("file:///".into()),
            ..Default::default()
        });
        let root = doc.root_node().id;
        let mut edit = doc.mutate();
        let html = edit.create_element(qual_name!("html", html), vec![]);
        let body = edit.create_element(qual_name!("body", html), vec![]);
        edit.set_attribute(body, name("style"), "margin:0;height:100vh;position:relative");
        edit.append_children(html, &[body]);
        edit.append_children(root, &[html]);
        drop(edit);
        Page { doc, nodes: vec![body], size: (width, height) }
    }
    fn add(&mut self, node: NodeId) -> u32 {
        self.nodes.push(node);
        self.nodes.len() as u32 - 1
    }
    #[napi]
    pub fn element(&mut self, tag: String) -> u32 {
        let node = self.doc.mutate().create_element(QualName::new(None, ns!(html), LocalName::from(tag)), vec![]);
        self.add(node)
    }
    #[napi]
    pub fn text(&mut self, text: String) -> u32 {
        let node = self.doc.mutate().create_text_node(&text);
        self.add(node)
    }
    #[napi]
    pub fn set_text(&mut self, id: u32, text: String) {
        self.doc.mutate().set_node_text(self.nodes[id as usize], &text);
    }
    #[napi]
    pub fn set(&mut self, id: u32, key: String, value: String) {
        self.doc.mutate().set_attribute(self.nodes[id as usize], name(&key), &value);
    }
    #[napi]
    pub fn style(&mut self, id: u32, key: String, value: String) {
        self.doc.mutate().set_style_property(self.nodes[id as usize], &key, &value);
    }
    #[napi]
    pub fn insert(&mut self, parent: u32, child: u32, before: Option<u32>) {
        let (parent, child) = (self.nodes[parent as usize], self.nodes[child as usize]);
        match before {
            Some(b) => self.doc.mutate().insert_nodes_before(self.nodes[b as usize], &[child]),
            None => self.doc.mutate().append_children(parent, &[child]),
        }
    }
    #[napi]
    pub fn remove(&mut self, id: u32) {
        self.doc.mutate().remove_and_drop_node(self.nodes[id as usize]);
    }
    /// Styles and layout as they are at `ms`.
    #[napi]
    pub fn layout(&mut self, ms: f64) {
        self.doc.resolve_frame(Timestamp::from_duration(std::time::Duration::from_secs_f64(ms / 1e3)));
    }
    /// An element's place in the page: x, y, width, height.
    #[napi]
    pub fn place(&self, id: u32) -> Vec<f64> {
        let node = self.nodes[id as usize];
        let size = self.doc.get_node(node).unwrap().final_layout().size;
        let (mut at, mut x, mut y) = (Some(node), 0.0, 0.0);
        while let Some(node) = at.and_then(|n| self.doc.get_node(n)) {
            let l = node.final_layout().location;
            (x, y, at) = (x + l.x as f64, y + l.y as f64, node.parent);
        }
        vec![x, y, size.width as f64, size.height as f64]
    }
    /// The page painted at `scale`, cut to its ink; none when it's empty.
    #[napi]
    pub fn picture(&mut self, scale: f64) -> Option<Picture> {
        let mut scene = Scene::new();
        blitz_paint::paint_scene(&mut scene, &mut self.doc, 1.0, self.size.0, self.size.1, 0, 0);
        let (w, h) = (self.size.0 as f64, self.size.1 as f64);
        let at = ink(&scene)?.intersect(Rect::new(-w, -h, w * 2.0, h * 2.0)).expand();
        let (width, height) = ((at.width() * scale).ceil() as u32, (at.height() * scale).ceil() as u32);
        if width == 0 || height == 0 {
            return None;
        }
        let to = Affine::scale(scale) * Affine::translate((-at.x0, -at.y0));
        let pixels = render_to_buffer::<VelloCpuImageRenderer, _>(|p| scene.replay(p, to), width, height);
        Some(Picture { pixels: pixels.into(), width, height, at: vec![at.x0, at.y0, at.width(), at.height()] })
    }
}
