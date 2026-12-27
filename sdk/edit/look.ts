// Looks through a video once and keeps what it saw as facts: where its shots change, everyone in it with their joints twice
// a second, and what it shows and says a few times a shot. A cut is framed on them, and automations and checks can ask for
// them. Nothing here is exact enough to read a caption by: words come from the transcript.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { RATE } from "./cut.ts";
import type { Heard } from "./listen.ts";
import { model, session, tensor } from "../../zoo/models.ts";

export type Box = {
  /** its middle and its size, as shares of the picture */ x: number;
  y: number;
  w: number;
  h: number;
};
export const JOINTS = [
  "nose",
  "leftEye",
  "rightEye",
  "leftEar",
  "rightEar",
  "leftShoulder",
  "rightShoulder",
  "leftElbow",
  "rightElbow",
  "leftWrist",
  "rightWrist",
  "leftHip",
  "rightHip",
  "leftKnee",
  "rightKnee",
  "leftAnkle",
  "rightAnkle",
] as const;
export type Joints = Partial<Record<(typeof JOINTS)[number], [x: number, y: number]>>;
/** Someone at a moment. The same `id` is the same person through a shot, not from one shot to the next. */
export type Person = Box & { at: number; id: number; face?: Box; joints: Joints };
/** Something seen from one moment to another: a thing by its name, or writing by about what it says. */
export type Thing = Box & { from: number; to: number; name: string; like?: string };
/** What was read from a file by eye and by ear. */
export type Seen = Omit<Heard, "words"> & {
  people: Person[];
  things: Thing[];
  writing: Thing[];
  places: { from: number; to: number; name: string }[] /** why it wasn't looked at */;
  blind?: string;
};
export const EVERY = RATE / 2,
  NOTHING: Seen = { people: [], things: [], writing: [], places: [], voices: [], sounds: [] };
const N = 416,
  SIZE = N * N * 3,
  SURE = 0.4,
  STRETCH = 4 * RATE,
  APART = 4,
  STILL = 0.6;
let loaded: Promise<any> | undefined;
const load = () => (loaded ??= session("rtmo-t.onnx"));
const round = (n: number) => Math.round(n * 1000) / 1000,
  box = (a: number, b: number, c: number, d: number): Box => ({
    x: round((a + c) / 2),
    y: round((b + d) / 2),
    w: round(c - a),
    h: round(d - b),
  });

/** Where a face is, by the eyes, ears and shoulders: each says how large it is, and the middle one is believed. */
function faceOf(j: Joints, shape: number): Box | undefined {
  const far = (a?: number[], b?: number[]) =>
      a && b ? Math.hypot((a[0] - b[0]) * shape, a[1] - b[1]) : 0,
    { nose, leftShoulder: l, rightShoulder: r } = j;
  if (!nose || !(j.leftEye || j.rightEye)) return;
  const sizes = [
      2.9 * far(j.leftEye, j.rightEye),
      1.1 * far(j.leftEar, j.rightEar),
      l && r ? 0.85 * far(nose, [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]) : 0,
    ]
      .filter(Boolean)
      .sort((a, b) => a - b),
    size = sizes[sizes.length >> 1];
  return size
    ? { x: nose[0], y: nose[1], w: round(size / shape), h: round(size * 1.3) }
    : undefined;
}
async function peopleIn(f: Buffer, wide: number, high: number): Promise<Body[]> {
  const rtmo = await load(),
    x = new Float32Array(SIZE),
    g = N * N;
  for (let i = 0; i < g; i++) {
    x[i] = f[g + i];
    x[g + i] = f[i];
    x[2 * g + i] = f[2 * g + i];
  } // it wants blue, green, red
  const {
      dets: { data: d },
      keypoints: { data: k },
    } = await rtmo.run({ input: tensor(x, [1, 3, N, N]) }),
    out = [];
  for (let i = 0; i * 5 < d.length; i++) {
    if (d[i * 5 + 4] < SURE) continue;
    const joints: Joints = {},
      on = (n: number) => Math.min(Math.max(n, 0), 1);
    JOINTS.forEach((name, n) => {
      const [a, b, sure] = k.subarray((i * 17 + n) * 3, (i * 17 + n) * 3 + 3);
      if (sure >= 0.3) joints[name] = [round(a / wide), round(b / high)];
    });
    out.push({
      ...box(
        on(d[i * 5] / wide),
        on(d[i * 5 + 1] / high),
        on(d[i * 5 + 2] / wide),
        on(d[i * 5 + 3] / high),
      ),
      face: faceOf(joints, wide / high),
      joints,
    });
  }
  return out;
}
const over = (a: Box, b: Box) => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2),
    h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2),
    i = Math.max(w, 0) * Math.max(h, 0);
  return i / (a.w * a.h + b.w * b.h - i);
};
type Body = Omit<Person, "at" | "id">;
/** Everyone part of the way from one look to another, if whoever is large in them has hardly moved: those far off are as
 *  they were at the nearer look. */
export function between(a: Body[], b: Body[], part: number): Body[] | undefined {
  const large = (l: Body[]) => l.filter((p) => p.h > 0.4),
    then = large(b),
    pairs = large(a).map((p) => [p, then.find((q) => over(p, q) > STILL)] as const);
  if (
    pairs.length !== then.length ||
    new Set(pairs.map((p) => p[1])).size !== then.length ||
    pairs.some((p) => !p[1])
  )
    return;
  const mix = (x: number, y: number) => round(x + (y - x) * part),
    boxes = (p: Box, q: Box): Box => ({
      x: mix(p.x, q.x),
      y: mix(p.y, q.y),
      w: mix(p.w, q.w),
      h: mix(p.h, q.h),
    });
  return [
    ...pairs.map(([p, q]) => ({
      ...boxes(p, q!),
      ...(p.face && q!.face && { face: boxes(p.face, q!.face) }),
      joints: Object.fromEntries(
        Object.entries(p.joints).flatMap(([k, [x, y]]) => {
          const to = q!.joints[k as keyof Joints];
          return to ? [[k, [mix(x, to[0]), mix(y, to[1])]]] : [];
        }),
      ),
    })),
    ...(part < 0.5 ? a : b).filter((p) => p.h <= 0.4),
  ];
}
/** The same person from look to look is whoever is most nearly where they were. */
export function follow<T extends Box & { at: number }>(
  looks: T[],
  shots: number[],
): (T & { id: number })[] {
  let id = 0,
    was: (T & { id: number })[] = [];
  const out: typeof was = [];
  for (const at of new Set(looks.map((p) => p.at))) {
    const now = looks.filter((p) => p.at === at);
    was = was.filter((p) => p.at > at - 3 * EVERY && !shots.some((s) => s > p.at && s <= at));
    const ids = new Map<T, number>(),
      used = new Set<number>();
    for (const [n, p] of now
      .flatMap((n) => was.map((p) => [n, p, over(n, p)] as const))
      .filter((m) => m[2] > 0.2)
      .sort((a, b) => b[2] - a[2]))
      if (!ids.has(n) && !used.has(p.id)) {
        ids.set(n, p.id);
        used.add(p.id);
      }
    const here = now.map((n) => ({ ...n, id: ids.get(n) ?? ++id }));
    out.push(...here);
    was = [...was.filter((p) => !used.has(p.id)), ...here];
  }
  return out;
}

/** What's in the middle picture of each stretch it's given, looked at beside everything else until it's told that was all. */
function things(path: string, width: number, height: number) {
  const k = 512 / Math.max(width, height),
    stretches: [number, number][] = [],
    got: any[] = [],
    idle: (() => void)[] = [];
  let given = 0,
    all = false;
  const add = (s: [number, number][]) => {
    stretches.push(...s);
    for (const go of idle.splice(0)) go();
  };
  const work = Promise.all([model("cactus.cjs"), model("cactus.wasm"), model("mirage.cact")]).then(
    ([engine, wasm, file]) =>
      Promise.all(
        Array.from(
          { length: Math.min(4, Math.ceil(availableParallelism() / 3)) },
          () =>
            new Promise<void>((done, fail) => {
              const w = new Worker(new URL("./things.ts", import.meta.url), {
                workerData: {
                  path,
                  width: Math.round(width * k),
                  height: Math.round(height * k),
                  files: { engine, wasm, model: file },
                },
              });
              let mine = -1;
              const next = () => {
                if (given < stretches.length) {
                  mine = given++;
                  w.postMessage((stretches[mine][0] + stretches[mine][1]) / 2 / RATE);
                } else if (all) {
                  done();
                  w.terminate();
                } else idle.push(next);
              };
              w.on("error", fail)
                .on("exit", () => fail(new Error("it stopped before it was done")))
                .on("message", (m) => {
                  if (mine >= 0) got[mine] = m;
                  next();
                });
            }),
        ),
      ),
  );
  work.catch(() => {});
  return {
    add,
    end: async () => {
      all = true;
      add([]);
      await work;
      return found(stretches, got);
    },
  };
}
function found(stretches: [number, number][], got: any[]) {
  const out: Pick<Seen, "things" | "writing" | "places"> = { things: [], writing: [], places: [] };
  got.forEach((g, i) => {
    const [from, to] = stretches[i],
      at = (b: number[]) => box(b[0] / 1000, b[1] / 1000, b[2] / 1000, b[3] / 1000),
      like = (d?: object) => (d ? { like: Object.values(d).join(", ") } : {});
    for (const o of g.objects ?? [])
      if (o.bbox)
        out.things.push({ from, to, name: o.name, ...like(o.description), ...at(o.bbox) });
    for (const t of g.text ?? [])
      if (t.bbox && t.string) out.writing.push({ from, to, name: t.string, ...at(t.bbox) });
    if (g.scene)
      out.places.push({ from, to, name: [...new Set(Object.values(g.scene))].join(", ") });
  });
  return out;
}

export async function lookThrough(
  path: string,
  width: number,
  height: number,
  length: number,
): Promise<{ shots: number[]; seen: Seen }> {
  const k = N / Math.max(width, height),
    bodies: Body[][] = [],
    ready = load().then(
      () => undefined,
      (e) => `${e.message}`,
    );
  const child = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-nostats",
      ...(process.platform === "darwin" ? ["-hwaccel", "videotoolbox"] : []),
      "-i",
      path,
      "-filter_complex",
      `[0:v]scale=${N}:${N}:force_original_aspect_ratio=decrease,split[a][b];[a]scale=160:-2,select='gt(scene,0.35)',showinfo,nullsink;[b]fps=${RATE / EVERY}:start_time=0:round=up,pad=${N}:${N}:0:0:0x727272,format=gbrp[o]`,
      "-map",
      "[o]",
      "-fps_mode",
      "passthrough",
      "-f",
      "rawvideo",
      "-",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let said = "",
    rest: Buffer[] = [],
    have = 0,
    n = 0,
    done = 0,
    held: Buffer[] = [],
    from = 0;
  const shotsIn = () =>
    [...said.matchAll(/pts_time:([\d.]+)\s/g)].map((m) => Math.round(+m[1] * RATE));
  // up to a moment that's been read: a stretch ends where a shot does, or after four seconds if there's more than one to go
  const upToNow = (now: number) => {
    const shots = shotsIn(),
      out: [number, number][] = [];
    for (;;) {
      const cut = shots.find((s) => s > from),
        to =
          cut && cut <= from + STRETCH + RATE
            ? cut
            : from + STRETCH + RATE <= now
              ? from + STRETCH
              : now === length
                ? length
                : from;
      if (to <= from) break;
      out.push([from, to]);
      from = to;
    }
    mirage!.add(out);
  };
  child.stderr!.on("data", (d) => {
    said += d;
  });
  const ended = once(child, "close"),
    blind = await ready,
    mirage = blind === undefined ? things(path, width, height) : undefined;
  // it looks every two seconds, and in between only where someone has moved, come or gone
  const see = async (i: number) =>
    (bodies[i] ??= await peopleIn(held[i - done], width * k, height * k));
  const fill = async (a: number, b: number): Promise<void> => {
    const p = await see(a),
      q = await see(b),
      mid = (a + b) >> 1;
    if (b - a < 2) return;
    if (!between(p, q, 0)) {
      await fill(a, mid);
      return fill(mid, b);
    }
    for (let i = a + 1; i < b; i++) bodies[i] = between(p, q, (i - a) / (b - a))!;
  };
  const upTo = async (last: number) => {
    if (last > done) await fill(done, last);
    else if (last === done && held.length) await see(last);
    held = held.slice(last - done);
    done = last;
  };
  for await (const c of child.stdout!) {
    if (blind) continue;
    rest.push(c);
    have += c.length;
    if (have < SIZE) continue;
    let all = Buffer.concat(rest);
    for (; all.length >= SIZE; all = all.subarray(SIZE)) {
      held.push(all.subarray(0, SIZE));
      if (n++ === done + APART) {
        await upTo(n - 1);
        upToNow(Math.min(length - 1, (n - 4) * EVERY));
      }
    }
    rest = [all];
    have = all.length;
  }
  if (n) await upTo(n - 1);
  await ended;
  const looks = bodies.flatMap((l, i) => l.map((p) => ({ at: i * EVERY, ...p }))),
    shots = shotsIn();
  try {
    if (!mirage) throw new Error(blind);
    upToNow(length);
    return { shots, seen: { ...NOTHING, people: follow(looks, shots), ...(await mirage.end()) } };
  } catch (e: any) {
    return { shots, seen: { ...NOTHING, blind: e.message } };
  }
}

export type Spot = Box & {
  /** where it is from moment to moment */ path: (Box & { at: number })[];
};
/** Where something mostly is, and its way there. */
function mostly(path: Spot["path"]): Spot | undefined {
  const middle = (k: keyof Box) => path.map((f) => f[k]).sort((a, b) => a - b)[path.length >> 1];
  return path.length
    ? { x: middle("x"), y: middle("y"), w: middle("w"), h: middle("h"), path }
    : undefined;
}
/** Where a thing is in a stretch. */
export const spot = (things: Thing[], name: string, from: number, to: number) =>
  mostly(
    things
      .filter((t) => t.name.toLowerCase() === name.toLowerCase() && t.from < to && t.to > from)
      .map(({ x, y, w, h, ...t }) => ({ x, y, w, h, at: (t.from + t.to) / 2 })),
  );
/** Who a stretch is about: whoever is nearest and most turned to the camera through it, by their face. No one, if none is
 *  near enough to be the subject. */
export function subject(people: Person[], from: number, to: number): Spot | undefined {
  const near = people.filter((p) => p.face && p.face.h > 0.09 && p.at > from - EVERY && p.at < to),
    sum = new Map<number, number>();
  // eyes seen from the side are close together
  const turned = ({ face, joints: { leftEye: l, rightEye: r } }: Person) =>
    l && r ? Math.min(1, (2.9 * Math.abs(l[0] - r[0])) / face!.w) : 0;
  for (const p of near) sum.set(p.id, (sum.get(p.id) ?? 0) + p.face!.h * (0.2 + turned(p)));
  const who = [...sum].sort((a, b) => b[1] - a[1])[0]?.[0];
  return who === undefined
    ? undefined
    : mostly(near.filter((p) => p.id === who).map((p) => ({ at: p.at, ...p.face! })));
}
