// The quick way for footage with pages over it, where a chip reads and writes video: a frame of it is read, cut, sized,
// covered and written without ever leaving that chip. Only the pages are drawn here, over nothing, and of them only the
// boxes that changed go in.
import { once } from "node:events";
import type { Writable } from "node:stream";
import { DEVICE, chip, encoder, ffmpegNow, ffmpegPipe, onChip } from "./ffmpeg.ts";
import type { Planned } from "./footage";

/** left, top, right, bottom */
export type Box = [number, number, number, number];
/** A part of the picture, and its dots: blue, green, red and how far they cover, already mixed by it. */
export type Patch = { box: Box; dots: Buffer };

/** One page in twenty comes out slanted, by its width and height, unless it's some 64s wide, or 1080. */
const WIDE = 64,
  /** no more pages than this are laid on one after another */
  MOST = 4;
const area = ([l, t, r, b]: Box) => (r - l) * (b - t),
  round = ([a, b]: Box[]): Box => [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ],
  touch = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** Boxes that lie clear of each other, `most` of them at most, with all of these in them. */
export function apart(boxes: Box[], most = MOST): Box[] {
  const all = [...boxes];
  for (;;) {
    let best: [cost: number, i: number, j: number] = [Infinity, 0, 0];
    for (let i = 0; i < all.length; i++)
      for (let j = 0; j < i; j++) {
        const cost = touch(all[i], all[j])
          ? -1
          : area(round([all[i], all[j]])) - area(all[i]) - area(all[j]);
        if (cost < best[0]) best = [cost, i, j];
      }
    if (best[0] >= 0 && all.length <= most) return all;
    const [b] = all.splice(best[1], 1);
    all[best[2]] = round([all[best[2]], b]);
  }
}
/** The same box as the chip takes it, still inside the picture. */
const even = ([l, t, r, b]: Box, W: number): Box => {
  const y = t & ~1,
    w = Math.min(W, Math.ceil((r - (l & ~1)) / WIDE) * WIDE),
    x = Math.min(l & ~1, W - w);
  return [x, y, x + w, y + (((b - y + 1) >> 1) << 1)];
};
/** When each of so many pictures is up, as FFmpeg counts them: the nth at the nth of these frames. */
export const upAt = (frames: number[]) =>
  ["N", ...frames.map((f, i) => [f - (i ? frames[i - 1] + 1 : 0), i])]
    .flatMap((x) => (typeof x === "string" ? x : x[0] ? `${x[0]}*gte(N,${x[1]})` : []))
    .join("+");

/** Pages over a video on the chip: the boxes they come in as inputs from `first` on, each when it's up. */
const covered = (boxes: Box[], when: string[], first: number, fps: number) =>
  boxes
    .map(
      ([x, y], i) =>
        `[${first + i}:v]setpts='(${when[i]})/(${fps}*TB)',hwupload=extra_hw_frames=8[p${i}];[v${i}][p${i}]overlay_vaapi=x=${x}:y=${y}:eof_action=repeat:extra_hw_frames=32[v${i + 1}];`,
    )
    .join("");
/** Said in full, or the chip mixes the pages' colours in another way than the video's. */
const COLOURS = "setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709";
const dotsIn = (box: Box, fps: number, pipe: number) =>
  `-f rawvideo -pix_fmt bgra -s ${box[2] - box[0]}x${box[3] - box[1]} -r ${fps} -i pipe:${pipe}`.split(
    " ",
  );
/** What covers a video's frame is taken to be in a video's own range, 16 to 235. */
const ranged = (dots: Buffer) => {
  for (let i = 0; i < dots.length; i += 4) {
    const over = dots[i + 3];
    if (over)
      for (let k = i; k < i + 3; k++) dots[k] = Math.round((dots[k] * 219 + 16 * over) / 255);
  }
  return dots;
};

let works: boolean | undefined;
/** Whether this chip lays a page over a video as it should: it's shown a yellow one, half see-through on its right. */
function lane(): boolean {
  if (works !== undefined) return works;
  if (!DEVICE) return (works = false);
  try {
    const box: Box = [64, 32, 192, 96],
      dots = Buffer.alloc(area(box) * 4);
    for (let i = 0; i < dots.length; i += 4)
      dots.set((i / 4) % 128 < 64 ? [0, 255, 255, 255] : [0, 128, 128, 128], i);
    const [y, u] = [
      [32 * 320 + 20, 64 * 320 + 90, 64 * 320 + 160],
      [90, 160].map((x) => 320 * 180 + 32 * 320 + (x & ~1)),
    ];
    const is = ffmpegNow(
      [
        ...onChip(),
        ..."-f lavfi -i color=black:s=320x180:r=30:d=0.1,format=nv12".split(" "),
        ...dotsIn(box, 30, 0),
        ..."-filter_hw_device va -filter_complex".split(" "),
        `[0:v]${COLOURS},hwupload,scale_vaapi=w=320:h=180:format=nv12[v0];${covered([box], ["N"], 1, 30)}[v1]hwdownload,format=nv12[o]`,
        ..."-map [o] -frames:v 1 -f rawvideo -".split(" "),
      ],
      ranged(dots),
    );
    const near = (at: number, want: number) => Math.abs(is[at] - want) <= 4;
    works =
      near(y[0], 16) && near(y[1], 219) && near(y[2], 118) && near(u[0], 16) && near(u[1], 72);
  } catch {
    works = false;
  }
  return works;
}
/** Whether the quick way takes a video this wide, and this clip in it: one the chip reads, in the colours a video has. */
export const takes = (W: number, c?: Planned) =>
  (W % 16 === 0 || W === 1080) && (!c || !!c.onChip) && lane();

const going = new Set<Promise<unknown>>();
/** Comes back when there's room for one more on the chip. */
export async function room(most = 4) {
  while (going.size >= most) await Promise.race(going);
}
/** Writes one piece: a stretch of a clip, or of black where there's none, with these patches over each of its frames. */
export function quick(
  to: string,
  clip: { plan: Planned; first: number } | undefined,
  frames: Patch[][],
  { width: W, height: H, fps = 30 }: { width: number; height: number; fps?: number },
): Promise<void> {
  const boxes = apart(frames.flat().map((p) => p.box)).map((b) => even(b, W)),
    // of each box, the frames where what's in it changes, and what's in it then
    inside = boxes.map((box) => {
      const on = frames.map((all) => all.filter((p) => touch(p.box, box)));
      return on.flatMap((patches, f) =>
        f && patches.length === on[f - 1].length && patches.every((p, i) => p === on[f - 1][i])
          ? []
          : [{ f, patches }],
      );
    });
  const under = clip
      ? `${clip.plan.cue(clip.first).picture},${COLOURS},scale_vaapi=w=${W}:h=${H}:format=nv12:mode=hq:extra_hw_frames=32,setpts=N/(${fps}*TB)`
      : `${COLOURS},hwupload,scale_vaapi=w=${W}:h=${H}:format=nv12,loop=-1:1,setpts=N/(${fps}*TB)`,
    colours = "-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv".split(
      " ",
    );
  const writes = encoder(),
    file = ffmpegPipe(
      [
        ..."-v error -y".split(" "),
        ...(clip ? [...chip(clip.plan.info)!, ..."-extra_hw_frames 16".split(" ")] : onChip()),
        ...(clip
          ? [...clip.plan.cue(clip.first).seek, "-i", clip.plan.src]
          : ["-f", "lavfi", "-i", `color=black:s=${W}x${H}:r=${fps},format=nv12,trim=end_frame=1`]),
        ...boxes.flatMap((box, i) => dotsIn(box, fps, i + 3)),
        ..."-filter_hw_device va -filter_complex".split(" "),
        `[0:v]${under}[v0];${covered(
          boxes,
          inside.map((l) => upAt(l.map(({ f }) => f))),
          1,
          fps,
        )}[v${boxes.length}]null[o]`,
        ..."-map [o] -frames:v".split(" "),
        `${frames.length}`,
        ...writes.slice(writes.indexOf("-c:v")),
        ..."-bf 0 -b:v 20M -maxrate 30M -bufsize 40M".split(" "),
        ...colours,
        ..."-movflags +empty_moov+default_base_moof+frag_keyframe -f mp4".split(" "),
        to,
      ],
      ["ignore", "inherit", "inherit", ...boxes.map(() => "pipe" as const)],
    );
  const closed = once(file, "close").then(([code]) => {
    if (code) throw new Error("the video could not be written");
  });
  const fed = boxes.map(async (box, i) => {
    const pipe = file.stdio[i + 3] as Writable,
      [l, t, r, b] = box;
    pipe.on("error", () => {});
    for (const { patches } of inside[i]) {
      const dots = Buffer.alloc((r - l) * (b - t) * 4);
      for (const { box: p, dots: from } of patches) {
        const row = (p[2] - p[0]) * 4;
        for (let y = p[1]; y < p[3]; y++)
          from.copy(
            dots,
            ((y - t) * (r - l) + p[0] - l) * 4,
            (y - p[1]) * row,
            (y - p[1] + 1) * row,
          );
      }
      if (!pipe.write(ranged(dots)))
        await Promise.race([once(pipe, "drain"), closed.catch(() => {})]);
    }
    pipe.end();
  });
  const all = Promise.all([closed, ...fed]).then(() => {}),
    gone: Promise<unknown> = all.catch(() => {}).then(() => going.delete(gone));
  going.add(gone);
  return all;
}
