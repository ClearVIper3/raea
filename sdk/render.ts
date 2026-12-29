// A film to a file: rehearsed once for its cuts and sounds, then drawn frame by frame while FFmpeg writes. A game is drawn
// from a recording of someone playing it.
import { DEVICE, encoder, ffmpeg, ffmpegPipe } from "./ffmpeg.ts";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { rmSync, writeFileSync } from "node:fs";
import { chip, still, video } from "./gpu";
import type { Film } from "./index";
import type { Event } from "./input";
import { layout } from "./layout";
import { world } from "./scene";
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
export async function write(
  film: Film,
  out: string,
  when: { frame?: number; seconds?: number } = {},
  played?: Recording,
  prints?: string,
  models: string[] = [],
) {
  const { width: W, height: H } = film,
    frames = film.frames ?? played?.frames,
    fps = film.fps ?? 30,
    t0 = performance.now(),
    wantsStill = out.endsWith(".png");
  if (W % 4 || H % 2)
    throw new Error(
      `a video can't be ${W}x${H}: its width has to be a multiple of 4, and its height of 2`,
    );
  if (!frames)
    throw new Error(
      "it doesn't say how long it is: a film with no <Cut> has frames, as in film({ fps: 30, frames: 120 }), and a game is played with --record, then rendered with --input",
    );
  const at = Math.min(when.frame ?? Math.round((when.seconds ?? 0) * fps), frames - 1);
  await prepare(film, models);
  const known = film.frames ? await rehearse(film) : undefined;
  let sound =
    !wantsStill && known?.heard.length ? mix(known.heard, fps, frames, film.lufs) : undefined;
  const { target, step, draw } = await stage(film, known?.cuts, known?.depth);
  const cost: Record<string, number> = {};
  let last = performance.now();
  const lap = (k: string) => {
    const n = performance.now();
    cost[k] = (cost[k] ?? 0) + n - last;
    last = n;
  };
  const events = (f: number) => played?.events.filter((e) => e[0] === f),
    seen: string[] = [];
  if (wantsStill) {
    for (let f = 0; f <= at; f++) await step(f, events(f));
    draw(at);
    await ffmpeg(
      ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "pipe:0", out],
      await still(target),
    );
    return `frame ${at}, at ${(at / fps).toFixed(2)} s, on ${chip}`;
  }
  const silent = `${out}.silent.mp4`;
  const codec = encoder();
  const hw = DEVICE ? ["-vaapi_device", DEVICE] : [];
  const file = ffmpegPipe(
    [
      "-v",
      "error",
      "-y",
      ...hw,
      "-f",
      "rawvideo",
      "-pix_fmt",
      "nv12",
      "-s",
      `${W}x${H}`,
      "-r",
      `${fps}`,
      "-i",
      "pipe:0",
      ...codec,
      "-b:v",
      "20M",
      "-maxrate",
      "30M",
      "-bufsize",
      "40M",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_range",
      "tv",
      silent,
    ],
    ["pipe", "inherit", "inherit"],
  );
  // it may stop before the end, and then nothing would ever take the next frame
  const closed = once(file, "close").then(([code]) => code as number);
  file.stdin!.on("error", () => {});
  let way: ReturnType<typeof video> | undefined;
  lap("start");
  for (let f = 0; f < frames; f++) {
    await step(f, events(f));
    lap("step");
    draw(f);
    lap("draw");
    way ??= video(target, async (planes) => {
      if (prints) seen.push(md5(planes));
      if (file.stdin!.write(planes)) return;
      const drained = new Promise<void>((go) => file.stdin!.once("drain", go));
      if ((await Promise.race([drained, closed])) !== undefined)
        throw new Error("the video could not be written");
    });
    await way.frame();
    lap("out");
  }
  await way!.done();
  file.stdin!.end();
  const code = await closed;
  lap("finish");
  if (code) throw new Error("the video could not be written");
  if (!known && world.heard.length) sound = mix(world.heard, fps, frames, film.lufs, true);
  const heard = await sound;
  lap("sound");
  if (heard) writeFileSync(`${out}.wav`, wav(heard));
  if (prints)
    writeFileSync(
      prints,
      JSON.stringify({
        frames: seen,
        sound: heard?.map((c) => md5(new Uint8Array(c.buffer, c.byteOffset, c.byteLength))),
      }),
    );
  await ffmpeg([
    "-i",
    silent,
    ...(heard ? ["-i", `${out}.wav`, "-c:a", "aac", "-b:a", "256k"] : []),
    "-c:v",
    "copy",
    "-movflags",
    "+faststart",
    out,
  ]);
  lap("join");
  rmSync(silent);
  rmSync(`${out}.wav`, { force: true });
  const s = (performance.now() - t0) / 1000;
  return `${frames} frames in ${s.toFixed(1)} s on ${chip} (${Object.entries(cost)
    .map(
      ([k, v]) =>
        `${k} ${["step", "draw", "out"].includes(k) ? `${(v / frames).toFixed(1)} ms` : `${(v / 1000).toFixed(1)} s`}`,
    )
    .join(", ")})`;
}
