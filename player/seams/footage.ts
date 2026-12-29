// Footage as textures, from the browser's own decoder. Each clip is read ahead of the frame that shows it, only the part of
// it that's drawn, at the size it's drawn. Unlike FFmpeg's, a reader can go back.
import * as THREE from "three/webgpu";
import { texture, uniform, uv, vec2 } from "three/tsl";
import { type Clip as Native, lit, type Part, shown } from "../../sdk/footage.ts";
import { type Style, type VideoProps, world } from "../../sdk/scene";
import { nodes, type Picture } from "../../sdk/shader";
import { device } from "./gpu";
import { opened } from "./media";

export { lit, type Part, shown };
export type Clip = Omit<Native, "luma" | "chroma" | "reader"> & {
  picture: THREE.ExternalTexture;
  reader?: Reader;
};
/** Frames that are only passed on the way to another: the scene moves, and nothing is read or painted. */
export const passing = { on: false };

export const clip = (props: VideoProps, box?: Style): Clip => ({
  props,
  box,
  picture: new THREE.ExternalTexture(),
  part: uniform(new THREE.Vector4(0, 0, 1, 1)),
  from: 0,
  parts: [],
});
export const info = async (src: string) => {
  const { video } = await opened(src);
  if (!video) throw new Error(`${src} has no picture`);
  if (!video.decodes) throw new Error(`this browser can't play ${src}`);
  return video as any;
};

/** One part of a decoded picture, small enough: more than one look at it for each pixel where it shrinks. raea draws footage
 *  in the colours it's written in, so where the browser has bent them to its screen's curve they're bent back. */
const DEVELOP = /* wgsl */ `
struct To { part: vec4f, across: vec4f, corner: vec2f, looks: vec2f, bent: f32 }
@group(0) @binding(0) var film: texture_external; @group(0) @binding(1) var smooth_: sampler;
@group(0) @binding(2) var<uniform> to: To;
struct V { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn v(@builtin(vertex_index) i: u32) -> V { let p = vec2f(f32(i & 1) * 4 - 1, f32(i >> 1) * 4 - 1); return V(vec4f(p, 0, 1), vec2f(p.x + 1, 1 - p.y) / 2); }
@fragment fn f(in: V) -> @location(0) vec4f {
  let one = vec2f(length(dpdx(in.uv)), length(dpdy(in.uv))); var sum = vec3f(0);
  for (var y = 0.0; y < to.looks.y; y += 1) { for (var x = 0.0; x < to.looks.x; x += 1) {
    let on = to.part.xy + to.part.zw * (in.uv + one * ((vec2f(x, y) + 0.5) / to.looks - 0.5));
    sum += textureSampleBaseClampToEdge(film, smooth_, to.corner + on.x * to.across.xy + on.y * to.across.zw).rgb;
  } }
  let c = sum / (to.looks.x * to.looks.y);
  if (to.bent == 0) { return vec4f(c, 1); }
  let light = select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045));
  return vec4f(pow(light, vec3f(1 / 1.961)), 1);
}`;
const module = device.createShaderModule({ code: DEVELOP }),
  develop = device.createRenderPipeline({
    layout: "auto",
    vertex: { module },
    fragment: { module, targets: [{ format: "rgba8unorm" }] },
  }),
  sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
/** Which way the file's own picture lies: its corner, and the way across and down, for each turn a phone gives it. */
const TURNED: Record<number, number[]> = {
  0: [1, 0, 0, 1, 0, 0],
  90: [0, -1, 1, 0, 0, 1],
  180: [-1, 0, 0, -1, 1, 1],
  270: [0, 1, -1, 0, 1, 0],
};
const spare = new Map<string, GPUTexture[]>();
const blank = ([w, h]: [number, number]) =>
  spare.get(`${w} ${h}`)?.pop() ??
  device.createTexture({
    size: [w, h],
    format: "rgba8unorm",
    usage:
      GPUTextureUsage.RENDER_ATTACHMENT |
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_SRC |
      GPUTextureUsage.COPY_DST,
  });
function give(t: GPUTexture) {
  const key = `${t.width} ${t.height}`,
    kept = spare.get(key) ?? spare.set(key, []).get(key)!;
  if (kept.length < 12) kept.push(t);
  else t.destroy();
}

function developed(
  frame: VideoFrame,
  texture: GPUTexture,
  part: Part,
  of: [number, number],
  turned: number,
  settings: GPUBuffer,
) {
  const [ax, ay, dx, dy, cx, cy] = TURNED[turned];
  const looks = [0, 1].map((i) =>
    Math.min(4, Math.max(1, Math.round(part[i + 2] / [texture.width, texture.height][i]))),
  );
  device.queue.writeBuffer(
    settings,
    0,
    // biome-ignore format: a row for each vector
    new Float32Array([
        part[0] / of[0], part[1] / of[1], part[2] / of[0], part[3] / of[1],
        ax, ay, dx, dy,
        cx, cy, ...looks,
        +(apple && frame.format === "NV12"), 0, 0, 0,
      ]),
  );
  const e = device.createCommandEncoder(),
    p = e.beginRenderPass({
      colorAttachments: [{ view: texture.createView(), loadOp: "clear", storeOp: "store" }],
    });
  p.setPipeline(develop);
  p.setBindGroup(
    0,
    device.createBindGroup({
      layout: develop.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: device.importExternalTexture({ source: frame }) },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: settings } },
      ],
    }),
  );
  p.draw(3);
  p.end();
  device.queue.submit([e.finish()]);
}
const settings = () =>
  device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
/** Chrome on a Mac gives what the chip decodes through Apple's own curve for video, a gamma of 1.961, and only that:
 *  a picture decoded in software comes as it's written. */
const apple = /^Mac/.test(navigator.platform);

const AHEAD = 8;
export type Planned = { from: number; frames: number; src: string; start: number } & Look;
type Look = { part: Part; size: [number, number]; of: [number, number] };
type Seen = { n: number; texture?: GPUTexture };
export class Reader {
  used = true;
  #have: Seen[] = [];
  #last?: Seen;
  #run = 0;
  #next = 0;
  /** who waits for a frame, and the reading that waits for room */
  #wanted: (() => void)[] = [];
  #full?: () => void;
  #wrong?: Error;
  #uniform = settings();
  readonly of: Planned;
  constructor(of: Planned) {
    this.of = of;
  }
  #came() {
    for (const go of this.#wanted.splice(0)) go();
  }
  #room() {
    this.#full?.();
    this.#full = undefined;
  }
  /** Reads on from its frame `n`. */
  async read(n: number) {
    const run = ++this.#run,
      { src, start, frames } = this.of,
      { fps } = world;
    for (const s of this.#have.splice(0)) if (s.texture) give(s.texture);
    this.#next = n;
    this.#wrong = undefined;
    this.#room();
    try {
      const { sink } = (await opened(src)).video!;
      const times = (function* () {
        // the picture that's up at that moment; a file's clock can be out by a millisecond
        for (let k = n; k < frames; k++) yield start + k / fps + 0.001;
      })();
      for await (const s of sink.samplesAtTimestamps(times)) {
        if (run !== this.#run) {
          s?.close();
          return;
        }
        this.#have.push({ n: this.#next++, texture: s ? this.#develop(s) : undefined });
        s?.close();
        this.#came();
        while (this.#have.length >= AHEAD && run === this.#run)
          await new Promise<void>((go) => (this.#full = go));
        if (run !== this.#run) return;
      }
    } catch (e: any) {
      if (run !== this.#run) return;
      this.#wrong = e;
      this.#came();
    }
  }
  #develop(s: { toVideoFrame(): VideoFrame; rotation: number }) {
    const frame = s.toVideoFrame(),
      { part, size, of } = this.of,
      texture = blank(size);
    developed(frame, texture, part, of, s.rotation, this.#uniform);
    frame.close();
    return texture;
  }
  /** Has its start ready, before it's on. */
  warm() {
    if (!this.#run || (this.#have[0]?.n ?? this.#next) !== 0) void this.read(0);
  }
  /** Its frame `n`, or its last one if it has ended. Nothing, once it reads from somewhere else instead. */
  async at(n: number): Promise<GPUTexture | undefined> {
    n = Math.min(n, this.of.frames - 1);
    if (this.#last?.n === n) return this.#last.texture;
    const first = this.#have[0]?.n ?? this.#next;
    if (n < first || n > this.#next + 24 || !this.#run) void this.read(n);
    const run = this.#run;
    while (run === this.#run) {
      while (this.#have[0]?.n < n) {
        const { texture } = this.#have.shift()!;
        if (texture) give(texture);
      }
      this.#room();
      const s = this.#have[0];
      if (s?.n === n) {
        if (this.#last?.texture) give(this.#last.texture);
        this.#last = this.#have.shift();
        return s.texture;
      }
      if (this.#wrong) throw this.#wrong;
      await new Promise<void>((go) => this.#wanted.push(go));
    }
  }
  stop() {
    this.used = false;
  }
  end() {
    this.#run++;
    this.#room();
    this.#came();
    for (const s of [...this.#have.splice(0), this.#last]) if (s?.texture) give(s.texture);
    this.#last = undefined;
    this.#uniform.destroy();
  }
}

let planned: Planned[] = [];
const readers = new Map<string, Reader>();
const reader = (p: Planned) => {
  const key = JSON.stringify(p);
  return readers.get(key) ?? readers.set(key, new Reader(p)).get(key)!;
};
/** What each clip that's on has its picture in. */
const fronts = new Map<Clip, GPUTexture>();
const even = (n: number) => Math.round(n / 2) * 2;
const boxOf = (c: Pick<Clip, "props" | "box">): [number, number] =>
  c.props.size ??
  (!c.box ? [720, 720] : [Number(c.box.width ?? world.W), Number(c.box.height ?? world.H)]);
/** After the dry run: every clip, when it's on and what is drawn of it. */
export async function plan(clips: Clip[]) {
  planned = await Promise.all(
    clips.map(async (c) => {
      const i = await info(c.props.src),
        all = c.parts.map((held) =>
          shown({ ...c, props: { ...c.props, ...(held as any) } } as any, i),
        );
      const x = Math.min(...all.map((p) => p[0])),
        y = Math.min(...all.map((p) => p[1])),
        r = Math.max(...all.map((p) => p[0] + p[2])),
        b = Math.max(...all.map((p) => p[1] + p[3])),
        k = Math.min(1, boxOf(c)[0] / Math.min(...all.map((p) => p[2])));
      const part: Part = [
        even(x),
        even(y),
        Math.min(even(r - x), i.width - even(x)),
        Math.min(even(b - y), i.height - even(y)),
      ];
      return {
        from: c.from,
        frames: c.parts.length,
        src: c.props.src,
        start: c.props.start ?? 0,
        part,
        size: [even(part[2] * k), even(part[3] * k)] as [number, number],
        of: [i.width, i.height] as [number, number],
      };
    }),
  );
  return planned as any;
}
/** Has every clip that's on within `seconds` reading, and lets go of what's neither near nor used. */
export function near(frame: number, seconds: number) {
  const soon = new Set<Reader>();
  for (const p of planned)
    if (p.from <= frame + world.fps * seconds && p.from + p.frames > frame) {
      const r = reader(p);
      soon.add(r);
      if (p.from > frame) r.warm();
    }
  for (const [c, t] of fronts)
    if (!world.clips.has(c as any)) {
      fronts.delete(c);
      c.reader?.stop();
      give(t);
    }
  for (const [key, r] of readers)
    if (!r.used && !soon.has(r)) {
      r.end();
      readers.delete(key);
    }
}
export const unplanned = () => {
  planned = [];
};
/** The reader of a clip that has come on, wherever in it the film is now. A game's clip was never planned: all of its
 *  picture is read, as large as it's shown. */
export async function openWhole(c: Clip): Promise<Reader> {
  const now = world.frame,
    on = planned.filter(
      (p) => p.src === c.props.src && p.from <= now && p.from + Math.max(p.frames, 1) > now,
    );
  let p = on.find((p) => p.start === (c.props.start ?? 0)) ?? on[0];
  if (!p) {
    const i = await info(c.props.src),
      [W, H] = boxOf(c),
      k = Math.min(1, Math.max(W / i.width, H / i.height) * (c.props.zoom ?? 1)),
      of: [number, number] = [i.width, i.height];
    p = {
      from: c.from,
      frames: Infinity,
      src: c.props.src,
      start: c.props.start ?? 0,
      part: [0, 0, ...of],
      size: [even(i.width * k), even(i.height * k)],
      of,
    };
  }
  const r = reader(p);
  r.used = true;
  return r;
}

/** Shows the frame of a clip that's on now, held where it's held now. */
export async function advance(c: Clip) {
  if (passing.on) return;
  const r = c.reader!,
    { part, size, of, from } = r.of,
    now = shown(c as any, { width: of[0], height: of[1] } as any),
    next = await r.at(world.frame - from);
  if (!c.values) {
    fronts.set(c, blank(size));
    c.picture.sourceTexture = fronts.get(c)!;
    const film = (on: any) => texture(c.picture, on.mul(c.part.zw).add(c.part.xy)).rgb,
      here = vec2(uv().x, uv().y.oneMinus()),
      picture: Picture = { uv: here, sample: film, rgb: film(here) };
    c.values = nodes(c.props.values);
    c.show!(c.props.shader ? c.props.shader(picture, c.values.all) : picture.rgb);
  }
  c.values.set(c.props.values);
  if (next) {
    const e = device.createCommandEncoder();
    e.copyTextureToTexture({ texture: next }, { texture: fronts.get(c)! }, size);
    device.queue.submit([e.finish()]);
  }
  c.part.value.set(
    (now[0] - part[0]) / part[2],
    (now[1] - part[1]) / part[3],
    now[2] / part[2],
    now[3] / part[3],
  );
}
