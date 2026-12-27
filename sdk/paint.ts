// Page elements to pixels, by Takumi: boxes, text and pictures styled as CSS styles them, with no browser. It has only the
// film's own fonts, so every computer draws the same.
import { type Node, Renderer } from "@takumi-rs/core";
import { readFileSync } from "node:fs";
import { type El, world } from "./scene";

const painter = new Renderer(),
  files = new Map<string, Buffer>();
/** The names of the fonts there are to draw with. */
export const families = new Set<string>();
export const font = async (file: string) => {
  for (const f of await painter.registerFont(readFileSync(file)))
    families.add(f.name.toLowerCase());
};

const plain: Record<string, object> = {
  span: {},
  b: { fontWeight: 700 },
  i: { fontStyle: "italic" },
};
function node(el: El, images: Set<string>, reach: { by: number }): Node {
  if (el.text !== undefined) return { type: "text", text: el.text };
  const full =
    el.el === "video"
      ? { position: "absolute", left: 0, top: 0, width: world.W, height: world.H }
      : {};
  const { opacity, scale, rotate, translate, ...rest } = el.props.style ?? {},
    style = (el as any).surface ? rest : el.props.style;
  // how far ink goes past the boxes: shadows, outlines and overhanging letters
  const far = [style?.textShadow, style?.boxShadow, style?.filter, style?.WebkitTextStroke].map(
    (v) =>
      Math.max(
        0,
        ...`${v ?? ""}`
          .split(/,(?![^(]*\))/)
          .map((one) => (one.match(/-?[\d.]+(?=px)/g) ?? []).reduce((n, x) => n + Math.abs(+x), 0)),
      ),
  );
  reach.by = Math.max(reach.by, Math.max(...far) + (parseFloat(style?.fontSize) || 0) * 0.3);
  if (el.el !== "img")
    return {
      type: "container",
      style: { ...(plain[el.el] ?? { display: "block" }), ...full, ...style },
      children: el.children.map((c) => node(c, images, reach)),
    } as Node;
  images.add(el.props.src);
  return { type: "image", src: el.props.src, style: { display: "block", ...style } } as Node;
}
const box = (style: object, ...children: Node[]) =>
  ({ type: "container", style: { display: "block", ...style }, children }) as Node;

/** An element on the film's page, measured. */
async function measured(el: El) {
  const { W, H } = world,
    used = new Set<string>(),
    reach = { by: 0 },
    page = box({ position: "relative", width: W, height: H }, node(el, used, reach));
  const images = [...used].map((src) => ({
    src,
    data: files.get(src) ?? files.set(src, readFileSync(src)).get(src)!,
  }));
  const {
      children: [root],
    } = await painter.measure(page, { width: W, height: H, images }),
    rect = (m: any) =>
      [m.transform[4], m.transform[5], m.width, m.height] as [number, number, number, number];
  return { page, images, root, rect, reach };
}
/** Every line of text in an element, and where it is. */
export async function lines(el: El) {
  const { root, rect } = await measured(el),
    runs: { text: string; at: [number, number, number, number] }[] = [];
  const read = (m: typeof root) => {
    const [a, , , d, e, f] = m.transform;
    for (const r of m.runs)
      if (r.text.trim())
        runs.push({ text: r.text, at: [e + r.x * a, f + r.y * d, r.width * a, r.height * d] });
    m.children.forEach(read);
  };
  if (root) read(root);
  return { box: root ? rect(root) : [0, 0, 0, 0], runs };
}
/** An element where the page puts it, its box, and the part of the page its ink covers. */
export async function paint(el: El, scale: number, pixels: boolean) {
  const { W, H } = world,
    { page, images, root, rect, reach } = await measured(el);
  if (!root) return { box: [0, 0, 0, 0], at: [] };
  // where each element is, for what a player presses
  const keep = (e: El, m: typeof root) => {
    e.box = rect(m);
    const inner = e.children.filter((c) => c.text === undefined);
    if (inner.length === m.children.length) inner.forEach((c, i) => keep(c, m.children[i]));
    else if (e.children.length === m.children.length)
      e.children.forEach((c, i) => keep(c, m.children[i]));
  };
  keep(el, root);
  if (!pixels) return { box: rect(root), at: rect(root) };
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const cover = (m: typeof root) => {
    const [a, b, c, d, e, f] = m.transform;
    for (const [x, y] of [
      [0, 0],
      [m.width, 0],
      [0, m.height],
      [m.width, m.height],
    ]) {
      const X = a * x + c * y + e,
        Y = b * x + d * y + f;
      x0 = Math.min(x0, X);
      x1 = Math.max(x1, X);
      y0 = Math.min(y0, Y);
      y1 = Math.max(y1, Y);
    }
    m.children.forEach(cover);
  };
  cover(root);
  const by = Math.ceil(reach.by);
  x0 = Math.max(Math.floor(x0) - by, -W);
  y0 = Math.max(Math.floor(y0) - by, -H);
  x1 = Math.min(Math.ceil(x1) + by, 2 * W);
  y1 = Math.min(Math.ceil(y1) + by, 2 * H);
  const w = x1 - x0,
    h = y1 - y0;
  if (w <= 0 || h <= 0) return { box: rect(root), at: [] };
  const width = Math.round(w * scale),
    height = Math.round(h * scale),
    cut = box(
      { position: "relative", width: w, height: h, overflow: "hidden" },
      box({ position: "absolute", left: -x0, top: -y0, width: W, height: H }, page),
    );
  const data = await painter.render(cut, {
    width,
    height,
    devicePixelRatio: scale,
    format: "raw",
    images,
  });
  // colours go in already multiplied by their alpha, so soft edges mix as they should
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i];
    if (a < 255) for (let k = i - 3; k < i; k++) data[k] = (data[k] * a + 127) / 255;
  }
  return { box: rect(root), at: [x0, y0, w, h], pixels: data, width, height };
}
