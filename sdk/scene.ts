// One Three.js scene for the whole film, written in Solid. A tag is a Three.js class, a page element (the outermost one
// becomes a surface in the scene), or <video>, <sound> and <look>.
import { createRenderer } from "@solidjs/universal";
import { createRequire } from "node:module";
import * as THREE from "three/webgpu";
import { output, sRGBTransferOETF, texture, uniform, vec4 } from "three/tsl";
import { type Clip, clip, filmed, lit } from "./footage";

export type Style = Record<string, string | number | undefined>;
/** Seconds into the file, how loud, and for a surface where the picture is held: `position` in its overflow, `zoom` about `origin`. */
export type VideoProps = { src: string; start?: number; volume?: number; position?: [number, number]; zoom?: number; origin?: [number, number]; size?: [number, number]; depth?: number; style?: Style };
export type SoundProps = { src: string; start?: number; volume?: number };
/** An effect on everything drawn so far: `node` makes the new picture from the old one and `amount`. */
export type LookProps = { node: (picture: THREE.TextureNode, amount: THREE.UniformNode<"float", number>) => THREE.Node; amount?: number };

type El = { el: string; text?: string; props: any; children: El[]; id?: number; surface?: Surface };
export type Surface = { el: El; mesh: THREE.Mesh; opacity: any; page?: any; stale: boolean; scale: number; at: number[]; clip?: Clip; texture?: THREE.DataTexture };
export type Heard = { props: SoundProps; from: number; volume: number[] };
export type Look = { props: LookProps; amount: any };

/** The film being drawn. `dry` runs it for its cuts and sounds, painting nothing. */
export const world = { W: 0, H: 0, fps: 30, dry: false, frame: 0, surfaces: new Set<Surface>(), clips: new Set<Clip>(), sounds: new Set<Heard>(), looks: new Set<Look>(), heard: [] as Heard[], filmed: [] as Clip[] };
let host: any;
export const native = () => (host ??= createRequire(import.meta.url)(process.env.RAEA_HOST!));

const bare = new Set(["opacity", "zIndex", "fontWeight", "lineHeight", "flex", "flexGrow", "flexShrink", "order"]);
/** What a surface does itself, so nothing is painted again for it. */
const own = new Set(["opacity", "scale", "rotate", "translate"]);
const css = (k: string, v: any) => (typeof v === "number" && !bare.has(k) ? `${v}px` : `${v}`);
/** An outline drawn behind the letters, as a ring of shadows: the painter has no text-stroke. */
function outline(value: string, shadow?: string) {
  const [, w, colour] = /^([\d.]+)px (.+)$/.exec(value)!, r = +w / 2, n = Math.max(12, Math.ceil(r * 8));
  const ring = Array.from({ length: n }, (_, i) => `${(r * Math.cos((i * 2 * Math.PI) / n)).toFixed(2)}px ${(r * Math.sin((i * 2 * Math.PI) / n)).toFixed(2)}px 0 ${colour}`);
  return [...ring, ...(shadow ? [shadow] : [])].join(", ");
}
function style(el: El, s: Surface, value: Style, was: Style = {}) {
  for (const k in value) {
    if (value[k] === was[k] || value[k] === undefined || (own.has(k) && el.id === 1)) continue;
    if (k === "WebkitTextStroke") s.page.style(el.id, "text-shadow", outline(`${value[k]}`, value.textShadow as string));
    else if (k !== "textShadow" || !value.WebkitTextStroke) s.page.style(el.id, k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()), css(k, value[k]));
    else continue;
    s.stale = true;
  }
}
function mount(el: El, s: Surface) {
  if (world.dry) return;
  el.surface = s; s.stale = true;
  el.id = el.text !== undefined ? s.page.text(el.text) : s.page.element(el.el);
  for (const k in el.props) k === "style" ? style(el, s, el.props.style) : k !== "depth" && s.page.set(el.id, k, `${el.props[k]}`);
  for (const c of el.children) { mount(c, s); s.page.insert(el.id, c.id); }
}
function surface(el: El): THREE.Object3D {
  const opacity = uniform(1), blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicNodeMaterial(blend as any)), s: Surface = { el, mesh, opacity, stale: true, scale: 1, at: [] };
  mesh.visible = false; mesh.userData.surface = s;
  if (el.el === "video") {
    s.clip = clip(el.props, el.props.style);
    (mesh.material as any).outputNode = vec4(filmed(s.clip), 1).mul(opacity);
  }
  if (!world.dry) s.page = new (native().Page)(world.W, world.H);
  mount({ ...el, el: el.el === "video" ? "div" : el.el, props: el.el === "video" ? { style: { position: "absolute", left: 0, top: 0, width: world.W, height: world.H, ...el.props.style } } : el.props }, s);
  el.surface = s; if (!world.dry) { el.id = 1; s.page.insert(0, 1); }
  world.surfaces.add(s);
  return mesh;
}
function set(node: any, name: string, value: any, was?: any) {
  if (node.el) {
    node.props[name] = value;
    const s = node.surface as Surface | undefined;
    if (!s || world.dry || s.clip && name !== "style" || name === "depth") return;
    if (name === "style") style(node, s, value, was); else { s.page.set(node.id, name, `${value}`); s.stale = true; }
    return;
  }
  if (node.props) { node.props[name] = value; return; }
  const now = node[name];
  if (now?.isColor) now.set(value);
  else if (typeof now === "function") name === "lookAt" ? now.apply(node, value) : now.apply(node, [value].flat());
  else if (now?.set && Array.isArray(value)) now.set(...value);
  else if (now?.setScalar && typeof value === "number") now.setScalar(value);
  else if (now === undefined) throw new Error(`<${node.type}> has no "${name}"`);
  else node[name] = value;
}

const under = new Map<any, any>();
const kids = (n: any): any[] => (n.el ? n.children : ((n.userData ??= {}).kids ??= []));
/** Enters the film with everything it holds, from this frame. */
function enter(node: any) {
  if (node.clip) { world.clips.add(node.clip); node.clip.from = world.frame; if (world.dry) world.filmed.push(node.clip); node = { props: node.clip.props, sound: true }; }
  if (node.amount) world.looks.add(node);
  if (node.sound && (node.props.volume ?? 1) !== 0 || node.volume) { const h: Heard = { props: node.props, from: world.frame, volume: [] }; node.heard = h; world.sounds.add(h); if (world.dry) world.heard.push(h); }
}
function leave(node: any) {
  for (const k of kids(node)) leave(k);
  const c: Clip | undefined = node.clip ?? node.surface?.clip;
  if (c) { world.clips.delete(c); for (const h of world.sounds) if (h.props === c.props) world.sounds.delete(h); }
  if (node.amount) world.looks.delete(node);
  if (node.heard) world.sounds.delete(node.heard);
  if (node.surface?.el === node) { world.surfaces.delete(node.surface); node.surface.texture?.dispose(); node.surface.mesh.material.dispose(); }
  else if (node.isMaterial || node.isBufferGeometry) node.dispose();
}

export const { render, effect, memo, createComponent, createElement, createTextNode, insertNode, insert, spread, setProp, mergeProps, applyRef, ref } = createRenderer<any>({
  createElement(tag, { args = [], children, ...props }: any = {}) {
    if (tag === "sound") return { props, volume: true };
    if (tag === "look") return { props, amount: uniform(0) };
    const name = tag[0].toUpperCase() + tag.slice(1), Class = tag !== "video" && ((THREE as any)[name.replace(/Material$/, "NodeMaterial")] ?? (THREE as any)[name]);
    if (!Class) return { el: tag, props: { ...props }, children: [] };
    const node = new Class(...args);
    // lit in linear light, then mixed as a browser mixes a page
    if (node.isMaterial) node.outputNode = vec4(sRGBTransferOETF(output.rgb as any) as any, output.a);
    for (const k in props) set(node, k, props[k]);
    return node;
  },
  createTextNode: (t) => ({ el: "#", text: `${t}`, props: {}, children: [] }),
  replaceText(n, t) { n.text = `${t}`; if (n.surface && !world.dry) { n.surface.page.setText(n.id, n.text); n.surface.stale = true; } },
  isTextNode: (n) => n.text !== undefined,
  setProperty: set,
  insertNode(parent, node, before) {
    const list = kids(parent);
    list.splice(before ? list.indexOf(before) : list.length, 0, node); under.set(node, parent);
    if (node.props && !node.el) return enter(node);
    if (node.isBufferGeometry) parent.geometry = node;
    else if (node.isMaterial) parent.material = node;
    else if (node.el === "video" && parent.isMaterial) { node.clip = clip(node.props); parent.colorNode = lit(node.clip); enter(node); }
    else if (!node.el) parent.add(node);
    else if (!parent.el) { if (node.text?.trim() === "") return; parent.add(surface(node)); if (node.surface.clip) enter({ clip: node.surface.clip }); }
    else if (parent.surface && !world.dry) { mount(node, parent.surface); parent.surface.page.insert(parent.id, node.id, before?.id); }
  },
  removeNode(parent, node) {
    kids(parent).splice(kids(parent).indexOf(node), 1); under.delete(node); leave(node);
    if (node.surface?.el === node) parent.remove(node.surface.mesh);
    else if (node.isObject3D) parent.remove(node);
    else if (node.el && node.id !== undefined && parent.el) { parent.surface.page.remove(node.id); parent.surface.stale = true; }
  },
  getParentNode: (n) => under.get(n),
  getFirstChild: (n) => kids(n)[0],
  getNextSibling: (n) => { const l = under.has(n) ? kids(under.get(n)) : []; return l[l.indexOf(n) + 1]; },
});

/** What the frame hears and how strong its looks are. */
export function listen() {
  for (const h of world.sounds) h.volume.push(h.props.volume ?? 1);
  for (const l of world.looks) l.amount.value = l.props.amount ?? 1;
}

const pair = (v: any, or: number): [number, number] => { const [a, b = a] = `${v ?? or}`.split(" ").map(parseFloat); return [a, b]; };
/** Puts every surface before the camera, as many pixels large as its page says and `depth` away. One without a depth is in
 *  front of the 3D written before it and behind the 3D written after it. */
export function place(scene: THREE.Scene, camera: THREE.PerspectiveCamera, ms: number) {
  camera.updateMatrixWorld();
  const { W, H } = world, written = kids(scene), first = written.findIndex((n) => n.isObject3D && !n.isLight && !n.isCamera);
  for (const s of world.surfaces) {
    const st: Style = s.el.props.style ?? {}, [sx, sy] = pair(st.scale, 1), [dx, dy] = st.translate ? pair(st.translate, 0) : [0, 0], turn = (parseFloat(`${st.rotate ?? 0}`) * Math.PI) / 180;
    const material = s.mesh.material as any, zoom = Math.min(Math.max(Math.ceil(Math.max(sx, sy) * 2) / 2, 1), 4);
    if (s.stale || (zoom > s.scale && !s.clip)) {
      s.page.layout(ms); s.stale = false; s.scale = Math.max(zoom, s.scale);
      const box = s.page.place(1) as number[], px = s.clip ? { at: box } : s.page.picture(s.scale);
      s.mesh.userData.box = box; s.at = px?.at ?? [];
      if (px && !s.clip) {
        if (s.texture?.image.width === px.width && s.texture!.image.height === px.height) (s.texture!.image as any).data = px.pixels;
        else {
          s.texture?.dispose(); s.texture = new THREE.DataTexture(px.pixels, px.width, px.height);
          s.texture.minFilter = s.texture.magFilter = THREE.LinearFilter; s.texture.flipY = true;
          material.outputNode = texture(s.texture).mul(s.opacity); material.needsUpdate = true;
        }
        s.texture!.needsUpdate = true;
      }
    }
    const alpha = Number(st.opacity ?? 1); s.opacity.value = alpha;
    if (!(s.mesh.visible = alpha > 0 && s.at.length > 0)) continue;
    // about the middle of the element, not of its ink
    const at = written.indexOf(s.el), over = s.el.props.depth === undefined && (first < 0 || at > first), [bx, by, bw, bh] = s.mesh.userData.box, [x, y, w, h] = s.at;
    const cx = bx + bw / 2 + dx, cy = by + bh / 2 + dy, ox = (x + w / 2 - bx - bw / 2) * sx, oy = (y + h / 2 - by - bh / 2) * sy;
    const px = cx + ox * Math.cos(turn) - oy * Math.sin(turn), py = cy + ox * Math.sin(turn) + oy * Math.cos(turn);
    const d = s.el.props.depth ?? (over ? camera.near * 2 : camera.far * 0.99), k = (2 * d * Math.tan((camera.fov * Math.PI) / 360)) / H;
    s.mesh.position.set((px - W / 2) * k, (H / 2 - py) * k, -d).applyMatrix4(camera.matrixWorld);
    s.mesh.quaternion.setFromRotationMatrix(camera.matrixWorld).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -turn));
    s.mesh.scale.set(w * sx * k, h * sy * k, 1); s.mesh.renderOrder = at; material.depthTest = !over;
  }
}
