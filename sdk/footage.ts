// Footage as textures. FFmpeg is the door: a clip comes in as the two planes its codec has, only the part that's drawn,
// read ahead of the frame that shows it.
import type { ChildProcess } from "node:child_process";
import { APPLE, chip, ffmpegPipe, frameTimes, offChip, probe, type Probed } from "./ffmpeg.ts";
import * as THREE from "three/webgpu";
import { sRGBTransferEOTF, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import type { Style, VideoProps } from "./scene";
import { nodes, type Picture } from "./shader";
import { world } from "./scene";

export type Part = [x: number, y: number, w: number, h: number];
export type Clip = {
  props: VideoProps;
  box?: Style;
  luma: THREE.DataTexture;
  chroma: THREE.DataTexture;
  part: any;
  values?: ReturnType<typeof nodes> /** gives its colour to whatever it's on */;
  show?: (rgb: any) => void;
  from: number;
  parts: Part[];
  reader?: Reader;
};
type Reader = {
  part: Part;
  size: [number, number];
  next: () => Promise<Buffer | undefined>;
  stop: () => void;
};
/** `times` is when each of its frames comes up, in seconds. */
export type Info = NonNullable<Probed["video"]> & { times: Float64Array };

const plane = (format: any) => {
  const t = new THREE.DataTexture(new Uint8Array(format === THREE.RGFormat ? 2 : 1), 1, 1, format);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
};
export const clip = (props: VideoProps, box?: Style): Clip => ({
  props,
  box,
  luma: plane(THREE.RedFormat),
  chroma: plane(THREE.RGFormat),
  part: uniform(new THREE.Vector4(0, 0, 1, 1)),
  from: 0,
  parts: [],
});

/** BT.709 as the file has it, to the colours a page uses. */
function filmed(c: Clip, on: any) {
  const at = on.mul(c.part.zw).add(c.part.xy);
  const y = texture(c.luma, at).r.mul(255).sub(16).div(219),
    b = texture(c.chroma, at).r.mul(255).sub(128).div(224),
    r = texture(c.chroma, at).g.mul(255).sub(128).div(224);
  return vec3(
    y.add(r.mul(1.5748)),
    y.sub(b.mul(0.1873)).sub(r.mul(0.4681)),
    y.add(b.mul(1.8556)),
  ).clamp(0, 1);
}
/** A clip's colour once its own shader has been at it. */
function developed(c: Clip) {
  const here = vec2(uv().x, uv().y.oneMinus()),
    picture: Picture = { uv: here, sample: (p) => filmed(c, p), rgb: filmed(c, here) };
  c.values = nodes(c.props.values);
  return c.props.shader ? c.props.shader(picture, c.values.all) : picture.rgb;
}
/** The same for a material, which is lit in linear light. */
export const lit = (rgb: any) => vec4(sRGBTransferEOTF(rgb) as any, 1);

const reading = new Set<ChildProcess>();
process.on("exit", () => reading.forEach((c) => c.kill("SIGKILL")));
const infos = new Map<string, Promise<Info>>();
export const info = (src: string) =>
  infos.get(src) ??
  infos
    .set(
      src,
      Promise.all([probe(src), frameTimes(src)]).then(([{ video }, times]) => {
        if (!video) throw new Error(`${src} has no picture`);
        return { ...video, times };
      }),
    )
    .get(src)!;

const boxOf = (c: Clip): [number, number] =>
  c.props.size ??
  (!c.box ? [720, 720] : [Number(c.box?.width ?? world.W), Number(c.box?.height ?? world.H)]);
/** The part of the source a clip shows now, in its own pixels: it covers its box. */
export function shown(c: Clip, i: Info): Part {
  const [W, H] = boxOf(c),
    { position: [px, py] = [0.5, 0.5], zoom = 1, origin: [ox, oy] = [0.5, 0.5] } = c.props;
  const held = { position: [px, py], zoom, origin: [ox, oy] };
  if (![px, py, ox, oy].every((n) => typeof n === "number" && n >= 0 && n <= 1) || !(zoom >= 1))
    throw new Error(
      `a video is framed with position={[0.3, 0.5]} and origin={[0.5, 0]}, each from 0 (left, top) to 1, and a zoom of 1 or more: this one has ${JSON.stringify(held)}`,
    );
  const k = Math.max(W / i.width, H / i.height),
    w = W / k,
    h = H / k;
  return [
    (i.width - w) * px + w * ox * (1 - 1 / zoom),
    (i.height - h) * py + h * oy * (1 - 1 / zoom),
    w / zoom,
    h / zoom,
  ];
}
/** A clip as the dry run left it: when it's on, the part of its picture that's read and how large, and what's shown of that
 *  at each of its frames. */
export type Planned = Awaited<ReturnType<typeof plan>>[number];
/** After the dry run: opens nothing yet, but knows every clip. */
export async function plan(clips: Clip[]) {
  await Promise.all(clips.map((c) => info(c.props.src)));
  return Promise.all(
    clips.map(async (c) => {
      const i = await info(c.props.src),
        all = c.parts.map((held) => shown({ ...c, props: { ...c.props, ...(held as any) } }, i));
      const x = Math.min(...all.map((p) => p[0])),
        y = Math.min(...all.map((p) => p[1])),
        r = Math.max(...all.map((p) => p[0] + p[2])),
        b = Math.max(...all.map((p) => p[1] + p[3]));
      const [W] = boxOf(c),
        k = Math.min(1, W / Math.min(...all.map((p) => p[2]))),
        even = (n: number) => Math.round(n / 2) * 2;
      const part: Part = [
        even(x),
        even(y),
        Math.min(even(r - x), i.width - even(x)),
        Math.min(even(b - y), i.height - even(y)),
      ];
      const size: [number, number] = [even(part[2] * k), even(part[3] * k)],
        { src, start = 0 } = c.props,
        last = Math.max(start, i.times.at(-1) ?? Infinity),
        at = (first: number) => Math.min(start + first / world.fps, last);
      return {
        from: c.from,
        src,
        start,
        info: i,
        part,
        size,
        shown: all,
        onChip: onChip(i),
        /** how the chip reads it from one of its frames on */
        cue: (first: number) => cue(at(first), i, part),
        /** so many of its frames, from one on: past the file's end, that's its last picture, which stays up */
        open: (first: number, frames: number) =>
          open({ src, start: at(first) }, i, part, size, frames),
      };
    }),
  );
}

/** A clip nobody planned, in a game: all of its picture, as large as it's shown. */
export async function openWhole(c: Clip) {
  const i = await info(c.props.src),
    [W, H] = boxOf(c),
    k = Math.min(1, Math.max(W / i.width, H / i.height) * (c.props.zoom ?? 1)),
    even = (n: number) => Math.round(n / 2) * 2;
  return open(
    c.props,
    i,
    [0, 0, even(i.width), even(i.height)],
    [even(i.width * k), even(i.height * k)],
  );
}
/** How a file's colours are written. One that doesn't say is as players take it: by its size. Left to guess, each machine
 *  shows other colours. */
const spaceOf = (i: Info) => i.space ?? (Math.min(i.width, i.height) < 720 ? "smpte170m" : "bt709");
/** The chip hands colours on as they're written, so it has only those that need nothing done. */
const onChip = (i: Info) => (spaceOf(i) === "bt709" ? chip(i) : undefined);
// Every frame of it is the picture that was up at that moment, whatever the file's own rate: it reads from the keyframe
// before, and nothing is rounded to the nearest. A seek can land just past where it was sent,
// so it's sent a little early. The millisecond is what a file's clock can be out by.
function cue(start: number, i: Info, [x, y, w, h]: Part) {
  const early = Math.ceil(world.fps / 4) / world.fps,
    says = i.format.startsWith("yuv") ? `setparams=colorspace=${spaceOf(i)},` : "";
  return {
    seek: ["-noaccurate_seek", "-ss", `${(start + 0.001 - early).toFixed(6)}`],
    picture: `tpad=stop_mode=clone:stop_duration=1,fps=${world.fps}:start_time=${early}:round=up,${says}crop=${w}:${h}:${x}:${y}:exact=1`,
  };
}
function open(
  p: VideoProps,
  i: Info,
  part: Part,
  [w, h]: [number, number],
  frames?: number,
): Reader {
  const chip = onChip(i),
    { seek, picture } = cue(p.start ?? 0, i, part),
    scale = chip
      ? offChip(w, h)
      : `scale=${w}:${h}:flags=bicubic:out_color_matrix=bt709:out_range=tv,format=nv12`,
    hw = chip ?? (APPLE ? ["-hwaccel", "videotoolbox"] : []);
  const child = ffmpegPipe(
    [
      "-v",
      "error",
      ...hw,
      ...seek,
      "-i",
      p.src,
      "-an",
      "-vf",
      `${picture},${scale}`,
      ...(frames ? ["-frames:v", `${frames}`] : []),
      "-fps_mode",
      "passthrough",
      "-f",
      "rawvideo",
      "-",
    ],
    ["ignore", "pipe", "inherit"],
  );
  reading.add(child);
  child.on("exit", () => reading.delete(child));
  const size = (w * h * 3) / 2,
    chunks = child.stdout![Symbol.asyncIterator]();
  let rest: Buffer = Buffer.alloc(0),
    any = false;
  const read = async () => {
    const whole = Buffer.allocUnsafe(size);
    let have = rest.copy(whole);
    rest = rest.subarray(have);
    while (have < size) {
      const { value, done } = await chunks.next();
      if (done) {
        if (!any) throw new Error(`${p.src} can't be read from ${p.start ?? 0} s`);
        return;
      }
      const n = value.copy(whole, have);
      have += n;
      rest = value.subarray(n);
    }
    any = true;
    return whole;
  };
  // a few frames ahead, so reading and drawing overlap
  const ahead: Promise<Buffer | undefined>[] = [];
  let last = Promise.resolve<Buffer | undefined>(undefined);
  const fill = () => {
    while (ahead.length < 6) {
      ahead.push((last = last.then(read)));
      // whoever asks for the frame hears of it
      last.catch(() => {});
    }
  };
  fill();
  return {
    part,
    size: [w, h],
    next: () => {
      const f = ahead.shift()!;
      fill();
      return f;
    },
    stop: () => {
      child.kill("SIGKILL");
    },
  };
}

/** Shows a clip's next frame, held where it's held now. A take that ends early keeps its last. */
export async function advance(c: Clip) {
  if (!c.values) c.show!(developed(c));
  c.values!.set(c.props.values);
  const r = c.reader!,
    f = await r.next(),
    [w, h] = r.size;
  if (f)
    for (const [t, data, tw, th] of [
      [c.luma, f.subarray(0, w * h), w, h],
      [c.chroma, f.subarray(w * h), w / 2, h / 2],
    ] as const) {
      if (t.image.width !== tw || t.image.height !== th) t.dispose();
      Object.assign(t.image, { data, width: tw, height: th });
      t.needsUpdate = true;
    }
  const now = shown(c, await info(c.props.src));
  c.part.value.set(
    (now[0] - r.part[0]) / r.part[2],
    (now[1] - r.part[1]) / r.part[3],
    now[2] / r.part[2],
    now[3] / r.part[3],
  );
}
