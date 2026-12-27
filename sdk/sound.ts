// The film's sound: every sound on its frame at its volume, added up, then brought to one loudness.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Heard } from "./scene";

const RATE = 48000, run = promisify(execFile);
/** Part of a file's sound, through the same door as its pictures: left and right in turn. */
async function open(src: string, start: number, seconds: number) {
  const { stdout: b } = await run("ffmpeg", ["-v", "error", "-ss", `${start}`, "-t", `${seconds}`, "-i", src, "-vn", "-ac", "2", "-ar", `${RATE}`, "-f", "f32le", "-"], { maxBuffer: 1 << 30, encoding: "buffer" });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length >> 3) * 8));
}

/** What brings a voice to the level every other voice is at, by 12 dB at most. Room tone and silence stay as they are. */
function evened(sound: Float32Array) {
  const is = loudness([0, 1].map((c) => Float32Array.from({ length: sound.length >> 1 }, (_, i) => sound[i * 2 + c])));
  return is > -45 ? 10 ** (Math.min(12, Math.max(-12, -23 - is)) / 20) : 1;
}

export async function mix(heard: Heard[], fps: number, frames: number, lufs?: number): Promise<Float32Array[]> {
  const each = RATE / fps, out = [0, 1].map(() => new Float32Array(Math.round(frames * each))), edge = RATE * 0.012;
  const files = await Promise.all(heard.map(({ props, volume }) => open(props.src, props.start ?? 0, volume.length / fps)));
  heard.forEach(({ from, volume, voice }, h) => {
    const sound = files[h], even = voice ? evened(sound) : 1, at = Math.round(from * each), n = Math.min(sound.length >> 1, Math.round(volume.length * each), out[0].length - at);
    for (let i = 0; i < n; i++) {
      // from one frame's volume to the next, with a few milliseconds at each end so a cut never clicks
      const f = i / each, k = Math.min(f | 0, volume.length - 1), v = volume[k] + ((volume[k + 1] ?? volume[k]) - volume[k]) * (f - k), gain = v * even * Math.min(1, i / edge, (n - i) / edge);
      out[0][at + i] += sound[i * 2] * gain; out[1][at + i] += sound[i * 2 + 1] * gain;
    }
  });
  return lufs === undefined ? out : master(out, lufs);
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
/** The waveform between the samples, where a peak can hide: a quarter, a half and three quarters of the way to the next. */
const TAPS = 12, between = [0.25, 0.5, 0.75].map((d) => Float64Array.from({ length: TAPS * 2 }, (_, k) => {
  const x = k - TAPS + 1 - d; return (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / (2 * TAPS + 1)) ** 2;
}));
/** Each sample's true peak in either channel, between it and its neighbours. Only loud places are looked at closely. */
function peaks(channels: Float32Array[]) {
  const n = channels[0].length, out = new Float32Array(n);
  for (const c of channels) for (let i = 0; i < n; i++) {
    const here = Math.abs(c[i]); out[i] = Math.max(out[i], here);
    if (i < TAPS || i >= n - TAPS || Math.max(here, Math.abs(c[i + 1])) < 0.4) continue;
    for (const taps of between) { let v = 0; for (let k = 0; k < TAPS * 2; k++) v += c[i + k - TAPS + 1] * taps[k]; v = Math.abs(v); if (v > out[i]) out[i] = v; if (v > out[i + 1]) out[i + 1] = v; }
  }
  return out;
}
/** Louder by `gain`, its loud passages rounded 3 to 1 from 9 dB under the ceiling, so the limiter has little left to do. */
function rounded(channels: Float32Array[], gain: number, ceiling: number) {
  const n = channels[0].length, out = channels.map(() => new Float32Array(n)), floor = (ceiling * 10 ** (-9 / 20)) ** 2, up = 1 - Math.exp(-1 / (RATE * 0.01)), down = 1 - Math.exp(-1 / (RATE * 0.15));
  for (let i = 0, level = 0; i < n; i++) {
    const p = (channels[0][i] ** 2 + channels[1][i] ** 2) * gain * gain * 0.5; level += (p > level ? up : down) * (p - level);
    const g = level > floor ? gain * Math.cbrt(floor / level) : gain;
    out[0][i] = channels[0][i] * g; out[1][i] = channels[1][i] * g;
  }
  return out;
}
/** Held under a ceiling: down 5 ms before a peak, let go over 80. */
function limited(channels: Float32Array[], ceiling: number) {
  const tops = peaks(channels), n = tops.length, need = new Float32Array(n), ahead = 1 / (RATE * 0.005), release = Math.exp(-1 / (RATE * 0.08));
  for (let i = n - 1, next = 1; i >= 0; i--) need[i] = next = Math.min(1, ceiling / (tops[i] || 1e-9), next + ahead);
  for (let i = 0, g = 1; i < n; i++) { g = Math.min(need[i], 1 - (1 - g) * release); for (const c of channels) c[i] *= g; }
  return channels;
}
/** Brought to `lufs` with no peak over -1 dB, in the samples or between them. Limiting takes loudness off, so it measures
 *  again and makes it up, to a tenth. */
function master(channels: Float32Array[], lufs: number) {
  const is = loudness(channels); if (!Number.isFinite(is)) return channels;
  let gain = lufs - is, out = channels; const ceiling = 10 ** (-1.2 / 20);
  for (let i = 0, was: [number, number] | undefined; i < 8; i++) {
    out = limited(rounded(channels, 10 ** (gain / 20), ceiling), ceiling);
    const now = loudness(out); if (Math.abs(lufs - now) < 0.1) break;
    const bought = was && Math.abs(gain - was[0]) > 0.01 ? Math.min(1, Math.max(0.05, (now - was[1]) / (gain - was[0]))) : 1;
    was = [gain, now]; gain += (lufs - now) / bought;
  }
  return out;
}

export function wav([l, r]: Float32Array[]): Buffer {
  const n = l.length, o = Buffer.alloc(44 + n * 4), s = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
  o.write("RIFF", 0); o.writeUInt32LE(36 + n * 4, 4); o.write("WAVEfmt ", 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(2, 22); o.writeUInt32LE(RATE, 24); o.writeUInt32LE(RATE * 4, 28); o.writeUInt16LE(4, 32); o.writeUInt16LE(16, 34); o.write("data", 36); o.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { o.writeInt16LE(s(l[i]), 44 + i * 4); o.writeInt16LE(s(r[i]), 46 + i * 4); }
  return o;
}
