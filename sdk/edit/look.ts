// Looks through a video once: where its shots change, and where its faces are, three times a second. The faces are found by
// YuNet (MIT, 230 KB), the one face model of raea's zoo that runs everywhere, on ONNX Runtime with no parts of its own to
// install for each computer.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { RATE } from "./cut.ts";

/** A face: where its middle is and how large, as shares of the picture. */
export type Face = { at: number; x: number; y: number; w: number; h: number };
export const EVERY = RATE / 3;
const N = 640, SIZE = N * N * 3, SURE = 0.7;
let model: Promise<{ ort: any; session: any }> | undefined;
const load = () => (model ??= import("onnxruntime-web").then(async (m: any) => { const ort = m.default ?? m; ort.env.wasm.numThreads = 4; return { ort, session: await ort.InferenceSession.create(readFileSync(new URL("../models/yunet.onnx", import.meta.url))) }; }));

async function facesIn(f: Buffer, wide: number, high: number) {
  const { ort, session } = await load(), x = new Float32Array(SIZE), g = N * N, got: number[][] = [];
  for (let i = 0; i < g; i++) { x[i] = f[g + i]; x[g + i] = f[i]; x[2 * g + i] = f[2 * g + i]; } // it wants blue, green, red
  const r = await session.run({ input: new ort.Tensor("float32", x, [1, 3, N, N]) });
  for (const s of [8, 16, 32]) {
    const cols = N / s, cls = r[`cls_${s}`].data, obj = r[`obj_${s}`].data, b = r[`bbox_${s}`].data;
    for (let i = 0; i < cls.length; i++) { const sure = Math.sqrt(Math.min(1, cls[i]) * Math.min(1, obj[i])); if (sure >= SURE) got.push([sure, ((i % cols) + b[i * 4]) * s, (Math.floor(i / cols) + b[i * 4 + 1]) * s, Math.exp(b[i * 4 + 2]) * s, Math.exp(b[i * 4 + 3]) * s]); }
  }
  const one: number[][] = []; for (const a of got.sort((a, b) => b[0] - a[0])) if (!one.some((b) => Math.abs(a[1] - b[1]) < (a[3] + b[3]) / 3 && Math.abs(a[2] - b[2]) < (a[4] + b[4]) / 3)) one.push(a);
  return one.map(([, cx, cy, w, h]) => ({ x: cx / wide, y: cy / high, w: w / wide, h: h / high }));
}

export async function lookThrough(path: string, width: number, height: number): Promise<{ shots: number[]; faces: Face[] }> {
  const k = N / Math.max(width, height), faces: Face[] = [];
  const child = spawn("ffmpeg", ["-hide_banner", "-nostats", ...(process.platform === "darwin" ? ["-hwaccel", "videotoolbox"] : []), "-i", path, "-filter_complex", `[0:v]scale=${N}:${N}:force_original_aspect_ratio=decrease,split[a][b];[a]scale=160:-2,select='gt(scene,0.35)',showinfo,nullsink;[b]fps=3:start_time=0:round=up,pad=${N}:${N}:0:0,format=gbrp[o]`, "-map", "[o]", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "pipe"] });
  let said = "", rest: Buffer[] = [], have = 0, n = 0; child.stderr!.on("data", (d) => { said += d; }); const ended = once(child, "close");
  for await (const c of child.stdout!) {
    rest.push(c); have += c.length; if (have < SIZE) continue;
    let all = Buffer.concat(rest); for (; all.length >= SIZE; all = all.subarray(SIZE)) { const at = n++ * EVERY; for (const f of await facesIn(all.subarray(0, SIZE), width * k, height * k)) faces.push({ at, ...f }); }
    rest = [all]; have = all.length;
  }
  await ended; return { shots: [...said.matchAll(/pts_time:([\d.]+)/g)].map((m) => Math.round(+m[1] * RATE)), faces };
}

/** Who a stretch is about: the largest face through it, where it mostly is. No one, if none is near enough to be the
 *  subject. */
export function subject(faces: Face[], from: number, to: number): Face | undefined {
  const near = faces.filter((f) => f.h > 0.09 && f.at > from - EVERY && f.at < to), times = [...new Set(near.map((f) => f.at))].map((t) => near.filter((f) => f.at === t).reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a)));
  if (!times.length) return; const middle = (k: keyof Face) => times.map((f) => f[k]).sort((a, b) => a - b)[times.length >> 1];
  return { at: from, x: middle("x"), y: middle("y"), w: middle("w"), h: middle("h") };
}
