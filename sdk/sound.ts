// The film's sound: every sound on its frame at its volume, mixed by Web Audio, then brought to one loudness.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { OfflineAudioContext } from "node-web-audio-api";
import type { Heard } from "./scene";

const RATE = 48000, run = promisify(execFile);
/** Part of a file's sound, through the same door as its pictures. */
async function open(ctx: any, src: string, start: number, seconds: number) {
  const { stdout: b } = await run("ffmpeg", ["-v", "error", "-ss", `${start}`, "-t", `${seconds}`, "-i", src, "-vn", "-ac", "2", "-ar", `${RATE}`, "-f", "f32le", "-"], { maxBuffer: 1 << 30, encoding: "buffer" });
  const n = b.length >> 3, all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + n * 8)), out = ctx.createBuffer(2, Math.max(n, 1), RATE);
  for (const c of [0, 1]) { const one = new Float32Array(n); for (let i = 0; i < n; i++) one[i] = all[i * 2 + c]; out.copyToChannel(one, c); }
  return out;
}

export async function mix(heard: Heard[], fps: number, frames: number, lufs?: number): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext(2, Math.round((frames / fps) * RATE), RATE), edge = 0.006;
  await Promise.all(heard.map(async ({ props, from, volume }) => {
    const at = from / fps, long = volume.length / fps, src = ctx.createBufferSource(), level = ctx.createGain(), ends = ctx.createGain();
    src.buffer = await open(ctx, props.src, props.start ?? 0, long);
    if (volume.every((v) => v === volume[0])) level.gain.value = volume[0]; else level.gain.setValueCurveAtTime(Float32Array.from(volume), at, long);
    // a few milliseconds at each end, so a cut never clicks
    ends.gain.setValueAtTime(0, at); ends.gain.linearRampToValueAtTime(1, at + edge); ends.gain.setValueAtTime(1, at + long - edge); ends.gain.linearRampToValueAtTime(0, at + long);
    src.connect(level).connect(ends).connect(ctx.destination); src.start(at);
  }));
  const mixed = await ctx.startRendering(), out = [0, 1].map((c) => mixed.getChannelData(c) as Float32Array);
  if (lufs !== undefined) { const is = loudness(out); if (Number.isFinite(is)) limit(out, 10 ** ((lufs - is) / 20)); }
  return out;
}

/** Integrated loudness, ITU-R BS.1770. */
export function loudness(channels: Float32Array[]) {
  const stages = [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], [1, -2, 1, -1.99004745483398, 0.99007225036621]];
  const hop = RATE / 10, power = new Float64Array(Math.max(Math.floor(channels[0].length / hop), 1));
  for (const ch of channels) {
    const z = [0, 0, 0, 0];
    for (let i = 0; i < power.length * hop && i < ch.length; i++) {
      let x = ch[i];
      for (let s = 0; s < 2; s++) { const [b0, b1, b2, a1, a2] = stages[s], y = b0 * x + z[s * 2]; z[s * 2] = b1 * x - a1 * y + z[s * 2 + 1]; z[s * 2 + 1] = b2 * x - a2 * y; x = y; }
      power[(i / hop) | 0] += (x * x) / hop;
    }
  }
  const blocks = Array.from({ length: Math.max(power.length - 3, 0) }, (_, i) => (power[i] + power[i + 1] + power[i + 2] + power[i + 3]) / 4);
  const level = (b: number[]) => -0.691 + 10 * Math.log10(b.reduce((a, c) => a + c, 0) / b.length), loud = blocks.filter((p) => -0.691 + 10 * Math.log10(p) > -70), gate = level(loud) - 10;
  return level(loud.filter((p) => -0.691 + 10 * Math.log10(p) > gate));
}
/** Gain with a ceiling of -1.5 dB: it turns down just before a peak and lets go slowly. */
function limit(channels: Float32Array[], gain: number, top = 10 ** (-1.5 / 20)) {
  const n = channels[0].length, need = new Float32Array(n), ahead = 240, release = Math.exp(-1 / (RATE * 0.08));
  for (let i = 0; i < n; i++) need[i] = Math.min(1, top / (Math.max(Math.abs(channels[0][i]), Math.abs(channels[1][i])) * gain || 1e-9));
  for (let i = n - 2; i >= 0; i--) need[i] = Math.min(need[i], need[i + 1] + 1 / ahead);
  let g = 1;
  for (let i = 0; i < n; i++) { g = Math.min(need[i], 1 - (1 - g) * release); for (const c of channels) c[i] *= g * gain; }
}

export function wav([l, r]: Float32Array[]): Buffer {
  const n = l.length, o = Buffer.alloc(44 + n * 4), s = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
  o.write("RIFF", 0); o.writeUInt32LE(36 + n * 4, 4); o.write("WAVEfmt ", 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(2, 22); o.writeUInt32LE(RATE, 24); o.writeUInt32LE(RATE * 4, 28); o.writeUInt16LE(4, 32); o.writeUInt16LE(16, 34); o.write("data", 36); o.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { o.writeInt16LE(s(l[i]), 44 + i * 4); o.writeInt16LE(s(r[i]), 46 + i * 4); }
  return o;
}
