// A film to a file: rehearsed once for its cuts and sounds, then drawn frame by frame while FFmpeg writes. A game is drawn
// from a recording of someone playing it.
import { encoder, ffmpeg, ffmpegPipe } from "./ffmpeg.ts";
import type { ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { chip, still, video } from "./gpu";
import type { Film } from "./index";
import type { Event } from "./input";
import { layout } from "./layout";
import { joined, type Piece, shelf, soundName } from "./pieces";
import { type Heard, world } from "./scene";
import { mix, wav } from "./sound";
import { Lost, prepare, rehearse, stage } from "./stage";

export type Recording = { frames: number; events: Event[] };
export const md5 = (b: Uint8Array) => createHash("md5").update(b).digest("hex");

/** A scene run through with nothing drawn, for what's wrong with it. */
export async function tried(film: Film) {
  if (!film.frames)
    return [
      {
        level: "look",
        what: "it doesn't say how long it is, so nothing in it was tried: a film with no <Cut> has frames, as in film({ fps: 30, frames: 120 }); a game needs none",
      },
    ];
  await prepare(film, []);
  const { frame, found } = layout((globalThis as any).raea?.project?.files);
  try {
    await rehearse(film, frame);
  } catch (e: any) {
    return e instanceof Lost
      ? e.message.split("\n").map((what) => ({ level: "broken", what }))
      : [{ level: "broken", what: `the scene stopped: ${e.message}` }];
  }
  const { fps = 30 } = film;
  return [
    ...found(),
    ...world.ties.flatMap((t) =>
      t.shown.length > 1
        ? [
            {
              level: "look",
              at: (t.shown[1].from * 48000) / fps,
              what: `what follows ${t.of} shows ${t.shown.length} times: ${t.shown.map((s) => `"${s.text}"`).join(", ")}`,
            },
          ]
        : [],
    ),
  ];
}
/** What a file is called until it's whole. Two renders may be making the same one. */
const unfinished = (file: string) => `${file}.${randomUUID()}.part`;
/** Comes back when FFmpeg has written all there was. */
const done = (file: ChildProcess) =>
  once(file, "close").then(([code]) => {
    if (code) throw new Error("the video could not be written");
  });
/** A video being written, a frame's planes at a time. It has its name once it's whole. */
function writer(to: string, W: number, H: number, fps: number) {
  const part = unfinished(to),
    file = ffmpegPipe(
      [
        ..."-v error -y".split(" "),
        ...`-f rawvideo -pix_fmt nv12 -s ${W}x${H} -r ${fps} -i pipe:0`.split(" "),
        ...encoder(),
        // each begins with a picture that's whole and has none that wait for a later one, so any can follow any
        ..."-bf 0 -b:v 20M -maxrate 30M -bufsize 40M".split(" "),
        ..."-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv".split(" "),
        // in parts, as a page plays it while it's still coming
        ..."-movflags +empty_moov+default_base_moof+frag_keyframe -f mp4".split(" "),
        part,
      ],
      ["pipe", "inherit", "inherit"],
    ),
    // it may stop before the end, and then nothing would ever take the next frame
    closed = done(file);
  closed.catch(() => {});
  file.stdin!.on("error", () => {});
  return {
    async write(planes: Buffer) {
      if (!file.stdin!.write(planes)) await Promise.race([once(file.stdin!, "drain"), closed]);
    },
    async end() {
      file.stdin!.end();
      await closed;
      renameSync(part, to);
    },
  };
}
/** What's told while a video is made: how it's put together, and then each piece and the sound as they're there. */
export type Told =
  | { film: { width: number; height: number; fps: number; pieces: Piece[]; sound?: string } }
  | { there: string };
export type How = {
  frame?: number;
  seconds?: number;
  played?: Recording;
  prints?: string;
  models?: string[];
  /** where its pieces are kept */
  pieces: string;
  /** only the pieces, for a page that plays them */
  tell?: (what: Told) => void;
};

export async function write(film: Film, out: string, how: How) {
  const { width: W, height: H, fps = 30 } = film,
    { played, prints, tell } = how,
    frames = film.frames ?? played?.frames,
    t0 = performance.now(),
    seconds = () => `${((performance.now() - t0) / 1000).toFixed(1)} s`;
  if (W % 4 || H % 2)
    throw new Error(
      `a video can't be ${W}x${H}: its width has to be a multiple of 4, and its height of 2`,
    );
  if (!frames)
    throw new Error(
      "it doesn't say how long it is: a film with no <Cut> has frames, as in film({ fps: 30, frames: 120 }), and a game is played with --record, then rendered with --input",
    );
  await prepare(film, how.models ?? []);
  const known = film.frames ? await rehearse(film) : undefined,
    events = (f: number) => played?.events.filter((e) => e[0] === f);
  if (out.endsWith(".png")) {
    const at = Math.min(how.frame ?? Math.round((how.seconds ?? 0) * fps), frames - 1),
      { target, skip, step, draw } = await stage(film, known?.cuts, known?.depth, [
        { from: at, to: at + 1 },
      ]);
    // what a game shows comes of every frame before
    for (let f = 0; f < at; f++) known ? skip(f) : await step(f, events(f));
    await step(at, events(at));
    draw(at);
    await ffmpeg(
      ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "pipe:0", out],
      await still(target),
    );
    return `frame ${at}, at ${(at / fps).toFixed(2)} s, on ${chip}`;
  }

  const kept = shelf(how.pieces),
    // a game is another each time it's played
    all = known?.pieces ?? [{ from: 0, to: frames, name: randomUUID() }],
    /** The sound as the video has it, kept as its pieces are. */
    encode = async (name: string, heard: Heard[]) => {
      if (kept.has(name) && !prints) return;
      const mixed = await mix(heard, fps, frames, film.lufs, !known),
        part = unfinished(kept.at(name)),
        // its beginning is written last, for it to say how much of what comes first is the codec's own
        args =
          "-f wav -i pipe:0 -c:a aac -b:a 256k -movflags +delay_moov+default_base_moof -frag_duration 2000000 -f mp4";
      await ffmpeg([...args.split(" "), part], wav(mixed));
      renameSync(part, kept.at(name));
      return mixed.map((c) => md5(new Uint8Array(c.buffer, c.byteOffset, c.byteLength)));
    };
  let name = known?.heard.length ? soundName(film, known.heard) : undefined;
  tell?.({ film: { width: W, height: H, fps, pieces: all, sound: name } });
  let sound = name ? encode(name, known!.heard) : undefined;
  sound?.then(() => tell?.({ there: name! })).catch(() => {});
  // the same picture for a while is one piece, however often it comes
  const todo = all.filter(
      (p, i) =>
        prints || (!kept.has(`${p.name}.mp4`) && all.findIndex((q) => q.name === p.name) === i),
    ),
    seen: string[] = [],
    cost = { step: 0, draw: 0, out: 0 };
  if (tell) for (const p of all) if (!todo.some((q) => q.name === p.name)) tell({ there: p.name });
  if (todo.length) {
    const { target, skip, step, draw } = await stage(film, known?.cuts, known?.depth, todo),
      writers = todo.map((p) => {
        let w: ReturnType<typeof writer> | undefined;
        return () => (w ??= writer(kept.at(`${p.name}.mp4`), W, H, fps));
      }),
      ends: Promise<void>[] = [];
    let last = performance.now(),
      way: ReturnType<typeof video> | undefined,
      f = 0,
      // the frame that comes out next, and the piece it's in: a few behind the one being drawn
      n = 0,
      into = 0;
    const lap = (k: keyof typeof cost) => {
      const now = performance.now();
      cost[k] += now - last;
      last = now;
    };
    const take = async (planes: Buffer) => {
      const { from, to, name } = todo[into],
        w = writers[into]();
      writers[into + 1]?.();
      if (prints) seen.push(md5(planes));
      await w.write(planes);
      if (from + ++n < to) return;
      n = 0;
      into++;
      const end = w.end().then(() => tell?.({ there: name }));
      end.catch(() => {});
      ends.push(end);
    };
    for (const { from, to } of todo) {
      for (; f < from; f++) skip(f);
      for (; f < to; f++) {
        await step(f, events(f));
        lap("step");
        draw(f);
        lap("draw");
        await (way ??= video(target, take)).frame();
        lap("out");
      }
    }
    await way!.done();
    await Promise.all(ends);
  }
  if (!known && world.heard.length) sound = encode((name = `${randomUUID()}.m4a`), world.heard);
  const heard = await sound;
  if (prints) writeFileSync(prints, JSON.stringify({ frames: seen, sound: heard }));
  if (!tell) {
    const file = ffmpegPipe(
        [
          ..."-v error -y -f mp4 -i pipe:0".split(" "),
          ...(name ? ["-i", kept.at(name)] : []),
          ..."-c copy -movflags +faststart".split(" "),
          out,
        ],
        ["pipe", "inherit", "inherit"],
      ),
      pieces = all.map((p) => kept.at(`${p.name}.mp4`));
    await Promise.all([
      pipeline(Readable.from(joined(pieces, fps), { objectMode: false }), file.stdin!),
      done(file),
    ]);
  }
  if (!known)
    for (const f of [`${all[0].name}.mp4`, name]) if (f) rmSync(kept.at(f), { force: true });
  kept.tidy();
  const drawn = todo.reduce((sum, p) => sum + p.to - p.from, 0);
  return `${frames} frames in ${seconds()} on ${chip} (${drawn} drawn: ${Object.entries(cost)
    .map(([k, v]) => `${k} ${(v / Math.max(drawn, 1)).toFixed(1)} ms`)
    .join(", ")})`;
}
