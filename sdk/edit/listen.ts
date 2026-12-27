// Works beside the rest of raea: listens to a file once, for its words where nobody gave them, whose voice says each
// sentence, and what else is heard. Groq's Whisper has the words where there's a key, and nothing stands in for it; with
// none, Parakeet does, on this computer. Times are in seconds until read.ts has put them right.
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import { model, session, tensor } from "../../zoo/models.ts";

export type Raw = { text: string; from: number; to: number };
/** `who` is A for whoever talks most, then B: the same voice through one file, not from one file to the next. */
export type Heard = {
  words?: Raw[];
  voices: { from: number; to: number; who: string }[];
  sounds: { from: number; to: number; name: string }[] /** why it wasn't all listened to */;
  deaf?: string;
};
const HZ = 16000,
  run = promisify(execFile);

/** Where to part a long sound: in the quietest tenth of a second of each piece's second half. */
function* pieces(x: Float32Array, most: number): Generator<[at: number, piece: Float32Array]> {
  for (let a = 0; a < x.length; ) {
    let end = x.length,
      low = Infinity;
    if (end - a > most)
      for (let i = a + most / 2; i < a + most - 1600; i += 800) {
        let e = 0;
        for (let k = i; k < i + 1600; k++) e += x[k] * x[k];
        if (e < low) {
          low = e;
          end = i + 800;
        }
      }
    yield [a / HZ, x.slice(a, end)];
    a = end;
  }
}

export async function groq(key: string, x: Float32Array): Promise<Raw[]> {
  const dir = mkdtempSync(join(tmpdir(), "raea-heard-")),
    file = join(dir, "piece.flac"),
    out: Raw[] = [];
  try {
    for (const [at, piece] of pieces(x, 480 * HZ)) {
      const made = run("ffmpeg", [
        "-v",
        "error",
        "-y",
        "-f",
        "f32le",
        "-ar",
        `${HZ}`,
        "-ac",
        "1",
        "-i",
        "-",
        "-sample_fmt",
        "s16",
        file,
      ]);
      made.child.stdin!.end(Buffer.from(piece.buffer));
      await made;
      for (let n = 0; ; n++) {
        const form = new FormData();
        for (const [k, v] of [
          ["model", "whisper-large-v3"],
          ["response_format", "verbose_json"],
          ["timestamp_granularities[]", "word"],
          ["prompt", "Um, so, uh, I- I think, like, this is, this is it. Uh, yeah."],
        ])
          form.append(k, v);
        form.set("file", new Blob([readFileSync(file)]), "piece.flac");
        const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
          method: "POST",
          headers: { authorization: `Bearer ${key}` },
          body: form,
          signal: AbortSignal.timeout(120_000),
        });
        if (!r.ok) {
          if (n === 3 || ![429, 500, 502, 503].includes(r.status))
            throw new Error(`Groq answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
          await new Promise((go) =>
            setTimeout(
              go,
              Math.min(20, Math.max(+(r.headers.get("retry-after") ?? 0), 2 ** n)) * 1000,
            ),
          );
          continue;
        }
        // its words can come without the commas and full stops its text has
        const got = (await r.json()) as any,
          bare = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""),
          full = `${got.text ?? ""}`.split(/\s+/);
        let i = 0;
        for (const w of got.words ?? []) {
          const text = `${w.word}`.trim(),
            k = full.slice(i, i + 6).findIndex((t) => bare(t) === bare(text));
          if (k >= 0) i += k + 1;
          out.push({ text: k < 0 ? text : full[i - 1], from: at + w.start, to: at + w.end });
        }
        break;
      }
    }
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function parakeet(x: Float32Array): Promise<Raw[]> {
  const [mel, encoder, decoder, list] = [
      await session("parakeet-mel.onnx"),
      await session("parakeet-encoder.onnx"),
      await session("parakeet-decoder.onnx"),
      await model("parakeet-vocab.txt"),
    ],
    vocab = readFileSync(list, "utf8")
      .trim()
      .split("\n")
      .map((l) => l.slice(0, l.lastIndexOf(" "))),
    NONE = vocab.length - 1,
    STEP = 0.08,
    out: Raw[] = [];
  const top = (p: Float32Array, a: number, b: number) => {
    let best = a;
    for (let k = a + 1; k < b; k++) if (p[k] > p[best]) best = k;
    return best - a;
  };
  for (const [at, piece] of pieces(x, 40 * HZ)) {
    const heard = await mel.run({
        waveforms: tensor(piece, [1, piece.length]),
        waveforms_lens: tensor(BigInt64Array.of(BigInt(piece.length)), [1]),
      }),
      {
        outputs: {
          data,
          dims: [, wide, long],
        },
      } = await encoder.run({ audio_signal: heard.features, length: heard.features_lens });
    let a = tensor(new Float32Array(1280), [2, 1, 640]),
      b = a,
      last = NONE,
      here = 0;
    for (let i = 0; i < long; ) {
      const now = Float32Array.from({ length: wide }, (_, k) => data[k * long + i]),
        r = await decoder.run({
          encoder_outputs: tensor(now, [1, wide, 1]),
          targets: tensor(Int32Array.of(last), [1, 1]),
          target_length: tensor(Int32Array.of(1), [1]),
          input_states_1: a,
          input_states_2: b,
        }),
        p = r.outputs.data;
      // it says a piece of a word, or nothing, and how many steps that took
      const said = top(p, 0, NONE + 1),
        steps = top(p, NONE + 1, p.length),
        from = at + i * STEP,
        to = from + Math.max(1, steps) * STEP;
      if (said !== NONE) {
        const t = vocab[said];
        if (t.startsWith("▁") || !out.length) out.push({ text: t.replace("▁", ""), from, to });
        else {
          const w = out.at(-1)!;
          w.text += t;
          if (/[\p{L}\p{N}]/u.test(t)) w.to = to;
        }
        last = said;
        a = r.output_states_1;
        b = r.output_states_2;
      }
      if (steps || said === NONE || ++here > 9) {
        i += Math.max(1, steps);
        here = 0;
      }
    }
  }
  return out;
}

/** How much of each pitch there is, worked out in place. */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let k = n >> 1;
    for (; j & k; k >>= 1) j ^= k;
    j ^= k;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let z = 1; z < n; z *= 2)
    for (let k = 0; k < z; k++) {
      const c = Math.cos((Math.PI * k) / z),
        d = -Math.sin((Math.PI * k) / z);
      for (let p = k; p < n; p += 2 * z) {
        const q = p + z,
          a = re[q] * c - im[q] * d,
          b = re[q] * d + im[q] * c;
        re[q] = re[p] - a;
        im[q] = im[p] - b;
        re[p] += a;
        im[p] += b;
      }
    }
}
/** 80 bands of loudness every 10 ms, less their average, as the voice model was taught on. */
function bands(x: Float32Array): [Float32Array, number] {
  const mel = (f: number) => 1127 * Math.log(1 + f / 700),
    low = mel(20),
    step = (mel(HZ / 2) - low) / 81,
    n = Math.max(0, Math.floor((x.length - 400) / 160) + 1),
    out = new Float32Array(n * 80),
    mean = new Float64Array(80),
    re = new Float64Array(512),
    im = new Float64Array(512);
  for (let t = 0; t < n; t++) {
    const s = x.subarray(t * 160, t * 160 + 400),
      dc = s.reduce((a, v) => a + v, 0) / 400,
      e = new Float64Array(81);
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < 400; i++)
      re[i] =
        (s[i] - dc - 0.97 * (s[Math.max(0, i - 1)] - dc)) *
        (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 399)) ** 0.85;
    fft(re, im);
    for (let k = 1; k < 256; k++) {
      const m = (mel((k * HZ) / 512) - low) / step,
        i = Math.floor(m),
        p = re[k] ** 2 + im[k] ** 2;
      if (i > 0) e[i - 1] += p * (1 - m + i);
      if (i >= 0) e[i] += p * (m - i);
    }
    for (let i = 0; i < 80; i++)
      mean[i] += (out[t * 80 + i] = Math.log(Math.max(e[i], 1.2e-7))) / n;
  }
  return [out.map((v, i) => v - mean[i % 80]), n];
}
/** Which of these voices are one person's: the two groups most alike become one until none are alike, a group with little
 *  to say isn't a person, and each then goes to whoever it's most like. Numbered by how much they say. */
export function group(prints: { v: number[]; long: number }[]): number[] {
  const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
  const groups = prints
    .filter((p) => p.long >= 1)
    .sort((a, b) => b.long - a.long)
    .slice(0, 400)
    .map((p) => ({ v: p.v.map((x) => x * p.long), long: p.long }));
  if (!groups.length) return prints.map(() => 0);
  const like = groups.map((a, i) =>
    groups.map((b, j) => (i === j ? -1 : dot(a.v, b.v) / a.long / b.long)),
  );
  for (;;) {
    let best = 0.45,
      i = -1,
      j = -1;
    for (let a = 0; a < groups.length; a++)
      if (groups[a].long)
        for (let b = 0; b < a; b++)
          if (like[a][b] > best) {
            best = like[a][b];
            i = a;
            j = b;
          }
    if (i < 0) break;
    groups[j] = {
      v: groups[j].v.map((x, k) => x + groups[i].v[k]),
      long: groups[j].long + groups[i].long,
    };
    groups[i].long = 0;
    for (let k = 0; k < groups.length; k++) {
      like[i][k] = like[k][i] = -1;
      if (k !== j && groups[k].long)
        like[j][k] = like[k][j] = dot(groups[j].v, groups[k].v) / groups[j].long / groups[k].long;
    }
  }
  groups.sort((a, b) => b.long - a.long);
  const people = groups
    .filter((g, i) => !i || g.long >= 3)
    .map((g) => {
      const l = Math.hypot(...g.v);
      return g.v.map((x) => x / l);
    });
  return prints.map((p) => {
    const near = people.map((v) => dot(v, p.v));
    return near.indexOf(Math.max(...near));
  });
}
async function voices(x: Float32Array, words: Raw[]): Promise<Heard["voices"]> {
  const said: Raw[][] = [],
    prints: { v: number[]; long: number }[] = [],
    at: number[] = [];
  words.forEach((w, i) => {
    const was = words[i - 1];
    if (!was || /[.?!]$/.test(was.text) || w.from - was.to > 0.5) said.push([]);
    said.at(-1)!.push(w);
  });
  if (!said.length) return [];
  const print = await session("campplus.onnx");
  for (const s of said) {
    const [b, n] = bands(
      x.subarray(Math.round(s[0].from * HZ), Math.round((s.at(-1)!.to + 0.05) * HZ)),
    );
    at.push(Math.max(0, n < 12 ? prints.length - 1 : prints.length));
    if (n < 12) continue; // too short to tell: whoever spoke before
    const { data } = Object.values(
        await print.run({ [print.inputNames[0]]: tensor(b, [1, n, 80]) }),
      )[0] as any,
      l = Math.hypot(...data);
    prints.push({ v: Array.from(data as Float32Array, (v) => v / l), long: n / 100 });
  }
  const who = group(prints);
  return said.map((s, i) => ({
    from: s[0].from,
    to: s.at(-1)!.to,
    who: String.fromCharCode(65 + (who[at[i]] ?? 0)),
  }));
}

/** Talk is in the words, rooms and the wind are everywhere, a kind says less than its name, and a voice put on is taken for a cry. */
const DULL =
  /speech|conversation|narration|babbling|silence|^inside|^outside|noise|^sound effect|^animal$|^domestic animals|^livestock|^wild animals|^hands$|^breathing$|^sigh$|cry|whimper|child/i;
async function sounds(x: Float32Array): Promise<Heard["sounds"]> {
  const yamnet = await session("yamnet.onnx"),
    names = readFileSync(await model("yamnet-names.csv"), "utf8")
      .trim()
      .split("\n")
      .slice(1)
      .map((l) =>
        l
          .replace(/^\d+,[^,]+,/, "")
          .replaceAll('"', "")
          .trim(),
      ),
    out: Heard["sounds"] = [],
    HOP = 7680,
    MANY = 125;
  for (let a = 0; a + HOP <= x.length; a += MANY * HOP) {
    const {
      data,
      dims: [n],
    } = (
      Object.values(
        await yamnet.run({
          [yamnet.inputNames[0]]: tensor(x.slice(a, a + MANY * HOP + HOP), [
            Math.min(x.length - a, MANY * HOP + HOP),
          ]),
        }),
      ) as any[]
    ).find((t) => t.dims.at(-1) === names.length);
    for (let i = 0; i < Math.min(n, MANY); i++) {
      // under talk it's less to be believed
      const sure = data.subarray(i * names.length, (i + 1) * names.length),
        from = a / HZ + i * 0.48,
        to = Math.min(from + 0.96, x.length / HZ),
        least = sure[0] > 0.5 ? 0.5 : 0.3;
      for (const [k] of [...sure.entries()]
        .filter(([k, s]) => s >= least && !DULL.test(names[k]))
        .sort((p, q) => q[1] - p[1])
        .slice(0, 2)) {
        const was = out.findLast((s) => s.name === names[k]);
        if (was && was.to >= from - 0.5) was.to = to;
        else out.push({ from, to, name: names[k] });
      }
    }
  }
  return out;
}

export async function listen(path: string, told?: Raw[]): Promise<Heard> {
  const out: Heard = { voices: [], sounds: [] };
  try {
    const { stdout: b } = await run(
        "ffmpeg",
        [
          "-v",
          "error",
          "-i",
          path,
          "-vn",
          "-af",
          "aresample=async=1:first_pts=0",
          "-ac",
          "1",
          "-ar",
          `${HZ}`,
          "-f",
          "f32le",
          "-",
        ],
        { maxBuffer: 2 ** 31, encoding: "buffer" },
      ),
      x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))),
      key = process.env.GROQ_API_KEY;
    if (!told) out.words = await (key ? groq(key, x) : parakeet(x));
    out.sounds = await sounds(x);
    out.voices = await voices(x, told ?? out.words!);
  } catch (e: any) {
    out.deaf = e.cause?.message ? `${e.message} (${e.cause.message})` : e.message;
  }
  return out;
}
if (!isMainThread && workerData?.listen)
  parentPort!.postMessage(await listen(workerData.listen, workerData.told));
