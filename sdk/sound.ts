// The film's sound, mixed a frame at a time: every sound on its sample at its volume, voices at one level, music under them.
// A render brings the whole to one loudness; a live window plays the same mix as it goes.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { type Music, played } from "./music";
import type { Heard } from "./scene";

export const RATE = 48000;
const run = promisify(execFile),
  whole = new Map<string, Promise<Float32Array>>(),
  evens = new Map<string, number>();
/** A file's sound, or part of it, through the same door as its pictures: left and right in turn. */
async function open(src: string, start = 0, seconds?: number) {
  // from a whole second a little before: a seek goes by the picture, and a codec needs the packet before to get going. A
  // file whose sound starts late has silence until then
  const begin = start < 10 ? 0 : Math.floor(start) - 1,
    skip = Math.round((start - begin) * RATE);
  const { stdout } = await run(
      "ffmpeg",
      [
        "-v",
        "error",
        ...(begin ? ["-ss", `${begin}`] : []),
        ...(seconds ? ["-t", `${start - begin + seconds + 0.01}`] : []),
        "-i",
        src,
        "-vn",
        "-af",
        "aresample=async=1:first_pts=0",
        "-ac",
        "2",
        "-ar",
        `${RATE}`,
        "-f",
        "f32le",
        "-",
      ],
      { maxBuffer: 1 << 30, encoding: "buffer" },
    ),
    b = stdout.subarray(skip * 8, seconds ? (skip + Math.round(seconds * RATE)) * 8 : undefined);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length >> 3) * 8));
}
/** All of a sound, kept: what a game may play at any moment. */
export const load = (src: string | Music) =>
  typeof src !== "string" ? played(src) : (whole.get(src) ?? whole.set(src, open(src)).get(src)!);
/** Gets a sound ready: all of it, or only the seconds a film is known to play. */
export async function ready(h: Heard, seconds?: number) {
  const s = h.props.stretch;
  if (s) {
    const key = `${h.props.src} ${s.whole}`,
      all =
        whole.get(key) ??
        whole
          .set(
            key,
            open(h.props.src as string, s.whole[0] / RATE, (s.whole[1] - s.whole[0]) / RATE),
          )
          .get(key)!,
      sound = await all;
    h.even = evens.get(key) ?? evens.set(key, evened(sound)).get(key)!;
    h.sound = sound.subarray((s.from - s.whole[0]) * 2, (s.to - s.whole[0]) * 2);
    return;
  }
  const { src, start = 0 } = h.props,
    part = typeof src === "string" && seconds && !h.props.loop,
    all = part ? await open(src, start, seconds) : await load(src);
  h.sound = part ? all : all.subarray(Math.round(start * RATE) * 2);
  h.even = h.kind === "voice" ? evened(h.sound) : 1;
}
/** What brings a voice to the level every other voice is at, by 12 dB at most. Room tone and silence stay as they are. */
function evened(sound: Float32Array) {
  const is = loudness(
    [0, 1].map((c) => Float32Array.from({ length: sound.length >> 1 }, (_, i) => sound[i * 2 + c])),
  );
  return is > -45 ? 10 ** (Math.min(12, Math.max(-12, -23 - is)) / 20) : 1;
}

/** Mixes frame after frame. A frame needs to know the next one's volumes and what has ended by then. */
export function mixer(fps: number) {
  const each = RATE / fps,
    edge = RATE * 0.012;
  let bed = 1;
  return (f: number, heard: Iterable<Heard>) => {
    const from = Math.round(f * each),
      n = Math.round((f + 1) * each) - from,
      talk = [new Float32Array(n), new Float32Array(n)],
      under = [new Float32Array(n), new Float32Array(n)];
    for (const { from: at, volume, sound, even = 1, kind, props, ended } of heard) {
      const k = f - at;
      if (!sound || k < 0 || k >= volume.length) continue;
      const to = kind === "music" ? under : talk,
        first = from - (props.stretch?.at ?? Math.round(at * each)),
        have = sound.length >> 1,
        v = volume[k],
        next = volume[k + 1] ?? v;
      const long = Math.min(
        props.loop ? Infinity : have,
        ended && !props.stretch ? Math.round(volume.length * each) : Infinity,
      );
      for (let i = Math.max(0, -first); i < n && first + i < long; i++) {
        // from one frame's volume to the next, with a few milliseconds at each end so a cut never clicks
        const s = first + i,
          gain = (v + ((next - v) * i) / n) * even * Math.min(1, s / edge, (long - s) / edge),
          j = (s % have) * 2;
        to[0][i] += sound[j] * gain;
        to[1][i] += sound[j + 1] * gain;
      }
    }
    // music goes 6 dB under anyone talking, quickly, and comes back slowly
    let power = 0;
    for (const c of talk) for (const x of c) power += x * x;
    const want =
        10 * Math.log10(power / n / 2 + 1e-12) > -42 && [...heard].some((h) => h.kind === "voice")
          ? 10 ** (-6 / 20)
          : 1,
      was = bed;
    bed = want + (was - want) * Math.exp(-1 / fps / (want < was ? 0.08 : 0.45));
    talk.forEach((c, k) => {
      for (let i = 0; i < n; i++) c[i] += under[k][i] * (was + ((bed - was) * i) / n);
    });
    return talk;
  };
}
/** Joins blocks into one sound held under -1 dB, as they come. It keeps the last few milliseconds back to see peaks early. */
export function limiter() {
  let kept = [new Float32Array(0), new Float32Array(0)],
    state = { g: 1, before: [new Float32Array(TAPS), new Float32Array(TAPS)] };
  return (block: Float32Array[], last = false) => {
    const all = block.map((b, c) => {
        const o = new Float32Array(kept[c].length + b.length);
        o.set(kept[c]);
        o.set(b, kept[c].length);
        return o;
      }),
      hold = last ? 0 : Math.min(all[0].length, RATE * 0.005 + TAPS * 2);
    const out = held(all, 10 ** (-1.2 / 20), state, all[0].length - hold);
    kept = all.map((a) => a.slice(a.length - hold));
    return out;
  };
}
/** A film's whole sound, from what it's known to hear. */
export async function mix(
  heard: Heard[],
  fps: number,
  frames: number,
  lufs?: number,
  whole = false,
): Promise<Float32Array[]> {
  await Promise.all(
    heard.map((h) => {
      h.ended = true;
      return h.sound ? undefined : ready(h, whole ? undefined : h.volume.length / fps);
    }),
  );
  const frame = mixer(fps),
    join = limiter(),
    out = [0, 1].map(() => new Float32Array(Math.round((frames * RATE) / fps)));
  let at = 0;
  for (let f = 0; f < frames; f++) {
    const block = frame(
        f,
        heard.filter((h) => h.from <= f && h.from + h.volume.length > f),
      ),
      done = lufs === undefined ? join(block, f === frames - 1) : block;
    done.forEach((b, c) => out[c].set(b, at));
    at += done[0].length;
  }
  return lufs === undefined ? out : master(filled(out), lufs);
}

/** Room tone where a cut between two lines drops into dead silence: the quietest third of a second nearby, looped. */
function filled(sound: Float32Array[]) {
  const hop = RATE / 100,
    n = Math.floor(sound[0].length / hop),
    level = Array.from({ length: n }, (_, k) => {
      let p = 0;
      for (const c of sound) for (let i = k * hop; i < (k + 1) * hop; i++) p += c[i] * c[i];
      return 10 * Math.log10(p / hop / 2 + 1e-12);
    });
  const loud = (a: number, b: number) => level.slice(Math.max(0, a), b).some((l) => l > -58);
  for (let i = 1; i < n; i++) {
    if (level[i] > -88 || level[i - 1] <= -88) continue;
    let j = i;
    while (j < n && level[j] <= -88) j++;
    if (j - i < 5 || j - i > 300 || j === n || !loud(i - 3, i) || !loud(j, j + 3)) {
      i = j;
      continue;
    }
    let best = [Infinity, -1, 0];
    for (const tone of [30, 20, 12]) {
      for (let s = Math.max(0, i - 300); s < Math.min(n - tone, j + 300); s++) {
        const l = level.slice(s, s + tone);
        if (l.every((v) => v > -80 && v < -38)) {
          const sum = l.reduce((a, b) => a + b) / tone;
          if (sum < best[0]) best = [sum, s, tone];
        }
      }
      if (best[1] >= 0) break;
    }
    if (best[1] >= 0) {
      const src = best[1] * hop,
        len = best[2] * hop,
        turn = len - hop;
      for (const c of sound) {
        const room = c.slice(src, src + len);
        for (let k = 0, m = (j - i) * hop; k < m; k++) {
          const at = k % turn,
            w = k >= turn && at < hop ? at / hop : 1;
          c[i * hop + k] +=
            (room[at] * w + (w < 1 ? room[turn + at] * (1 - w) : 0)) *
            Math.min(1, k / hop, (m - k) / hop);
        }
      }
    }
    i = j;
  }
  return sound;
}

/** Integrated loudness, ITU-R BS.1770. */
export function loudness(channels: Float32Array[]) {
  const stages = [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1, -2, 1, -1.99004745483398, 0.99007225036621],
  ];
  const hop = RATE / 10,
    power = new Float64Array(Math.max(Math.floor(channels[0].length / hop), 1));
  for (const ch of channels) {
    const z = [0, 0, 0, 0];
    for (let i = 0; i < power.length * hop && i < ch.length; i++) {
      let x = ch[i];
      for (let s = 0; s < 2; s++) {
        const [b0, b1, b2, a1, a2] = stages[s],
          y = b0 * x + z[s * 2];
        z[s * 2] = b1 * x - a1 * y + z[s * 2 + 1];
        z[s * 2 + 1] = b2 * x - a2 * y;
        x = y;
      }
      power[(i / hop) | 0] += (x * x) / hop;
    }
  }
  const blocks = Array.from(
    { length: Math.max(power.length - 3, 0) },
    (_, i) => (power[i] + power[i + 1] + power[i + 2] + power[i + 3]) / 4,
  );
  const level = (b: number[]) => -0.691 + 10 * Math.log10(b.reduce((a, c) => a + c, 0) / b.length),
    loud = blocks.filter((p) => -0.691 + 10 * Math.log10(p) > -70),
    gate = level(loud) - 10;
  return level(loud.filter((p) => -0.691 + 10 * Math.log10(p) > gate));
}
/** The waveform between the samples, where a peak can hide: a quarter, a half and three quarters of the way to the next. */
const TAPS = 12,
  between = [0.25, 0.5, 0.75].map((d) =>
    Float64Array.from({ length: TAPS * 2 }, (_, k) => {
      const x = k - TAPS + 1 - d;
      return (
        (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / (2 * TAPS + 1)) ** 2
      );
    }),
  );
/** Each sample's true peak in either channel, between it and its neighbours. Only loud places are looked at closely. */
function peaks(channels: Float32Array[]) {
  const n = channels[0].length,
    out = new Float32Array(n);
  for (const c of channels)
    for (let i = 0; i < n; i++) {
      const here = Math.abs(c[i]);
      out[i] = Math.max(out[i], here);
      if (i < TAPS || i >= n - TAPS || Math.max(here, Math.abs(c[i + 1])) < 0.4) continue;
      for (const taps of between) {
        let v = 0;
        for (let k = 0; k < TAPS * 2; k++) v += c[i + k - TAPS + 1] * taps[k];
        v = Math.abs(v);
        if (v > out[i]) out[i] = v;
        if (v > out[i + 1]) out[i + 1] = v;
      }
    }
  return out;
}
/** Louder by `gain`, its loud passages rounded 3 to 1 from 9 dB under the ceiling, so the limiter has little left to do. */
function rounded(channels: Float32Array[], gain: number, ceiling: number) {
  const n = channels[0].length,
    out = channels.map(() => new Float32Array(n)),
    floor = (ceiling * 10 ** (-9 / 20)) ** 2,
    up = 1 - Math.exp(-1 / (RATE * 0.01)),
    down = 1 - Math.exp(-1 / (RATE * 0.15));
  for (let i = 0, level = 0; i < n; i++) {
    const p = (channels[0][i] ** 2 + channels[1][i] ** 2) * gain * gain * 0.5;
    level += (p > level ? up : down) * (p - level);
    const g = level > floor ? gain * Math.cbrt(floor / level) : gain;
    out[0][i] = channels[0][i] * g;
    out[1][i] = channels[1][i] * g;
  }
  return out;
}
/** Held under a ceiling: down 5 ms before a peak, let go over 80. */
function held(
  channels: Float32Array[],
  ceiling: number,
  state = { g: 1, before: [new Float32Array(TAPS), new Float32Array(TAPS)] },
  count = channels[0].length,
) {
  const long = channels.map((c, k) => {
      const o = new Float32Array(TAPS + c.length);
      o.set(state.before[k]);
      o.set(c, TAPS);
      return o;
    }),
    tops = peaks(long).subarray(TAPS);
  const need = new Float32Array(tops.length),
    ahead = 1 / (RATE * 0.005),
    release = Math.exp(-1 / (RATE * 0.08));
  for (let i = tops.length - 1, next = 1; i >= 0; i--)
    need[i] = next = Math.min(1, ceiling / (tops[i] || 1e-9), next + ahead);
  const out = channels.map(() => new Float32Array(count));
  for (let i = 0; i < count; i++) {
    state.g = Math.min(need[i], 1 - (1 - state.g) * release);
    out.forEach((o, c) => (o[i] = channels[c][i] * state.g));
  }
  state.before = long.map((c) => c.slice(count, count + TAPS));
  return out;
}
/** Brought to `lufs` with no peak over -1 dB, in the samples or between them. Limiting takes loudness off, so it measures
 *  again and makes it up, to a tenth. */
function master(channels: Float32Array[], lufs: number) {
  const is = loudness(channels);
  if (!Number.isFinite(is)) return channels;
  let gain = lufs - is,
    out = channels;
  const ceiling = 10 ** (-1.2 / 20);
  for (let i = 0, was: [number, number] | undefined; i < 8; i++) {
    out = held(rounded(channels, 10 ** (gain / 20), ceiling), ceiling);
    const now = loudness(out);
    if (Math.abs(lufs - now) < 0.1) break;
    const bought =
      was && Math.abs(gain - was[0]) > 0.01
        ? Math.min(1, Math.max(0.05, (now - was[1]) / (gain - was[0])))
        : 1;
    was = [gain, now];
    gain += (lufs - now) / bought;
  }
  return out;
}

export function wav([l, r]: Float32Array[]): Buffer {
  const n = l.length,
    o = Buffer.alloc(44 + n * 4),
    s = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
  o.write("RIFF", 0);
  o.writeUInt32LE(36 + n * 4, 4);
  o.write("WAVEfmt ", 8);
  o.writeUInt32LE(16, 16);
  o.writeUInt16LE(1, 20);
  o.writeUInt16LE(2, 22);
  o.writeUInt32LE(RATE, 24);
  o.writeUInt32LE(RATE * 4, 28);
  o.writeUInt16LE(4, 32);
  o.writeUInt16LE(16, 34);
  o.write("data", 36);
  o.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    o.writeInt16LE(s(l[i]), 44 + i * 4);
    o.writeInt16LE(s(r[i]), 46 + i * 4);
  }
  return o;
}
