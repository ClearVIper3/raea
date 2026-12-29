// A film is made in pieces of two seconds or less, each kept under the name of exactly what's seen in it. So a change makes
// only the pieces it shows in, a page can play them as they're made, and a whole video is all of them, one after another.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync } from "node:fs";
import type { Info, Planned } from "./footage";
import type { Film } from "./index";
import { join } from "./path.ts";
import { type El, sharp, world } from "./scene";

/** Frames from one on, up to another, and the name of what they show. */
export type Piece = { from: number; to: number; name: string };
/** One frame, before it's known what of each clip is read: its pages in words, and which frame of which clips it has. */
type Look = { pages: string; clips: [clip: number, frame: number][]; plain: boolean };

const hash = (...of: unknown[]) =>
  createHash("md5")
    .update(of.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n"))
    .digest("hex");
const files = new Map<string, string>();
/** A file as it is now, without reading it. */
const stamp = (path: string) => {
  const had = files.get(path);
  if (had) return had;
  const s = existsSync(path) ? statSync(path) : undefined,
    is = `${path} ${s?.size} ${s?.mtimeMs}`;
  files.set(path, is);
  return is;
};

/** What there is of an element to paint. */
const painted = ({ el, text, props, children }: El): unknown => [
  el,
  text,
  Object.entries(props).filter(([, v]) => typeof v !== "function"),
  typeof props.src === "string" && stamp(props.src),
  children.map(painted),
];
const said = new WeakMap<object, string>();
/** What the frame that's been run shows. It isn't plain where there's more in it than pages and footage: what a shader or
 *  something in 3D looks like can't be told without drawing it. */
export function look(scene: any): Look {
  const written: any[] = scene.userData.kids ?? [],
    media: string[] = (globalThis as any).raea?.media ?? [];
  const pages = [...world.surfaces].map((s) => {
    sharp(s);
    if (s.stale || !said.has(s)) {
      const { width, height, borderRadius } = s.el.props.style ?? {},
        is = JSON.stringify(s.clip ? [width, height, borderRadius] : painted(s.el));
      said.set(s, hash(is, media.filter((m) => is.includes(m)).map(stamp)));
      s.stale = false;
    }
    const { opacity, scale, rotate, translate } = s.el.props.style ?? {};
    return [
      written.indexOf(s.el),
      said.get(s),
      s.scale,
      s.el.props.depth,
      opacity,
      scale,
      rotate,
      translate,
    ];
  });
  return {
    pages: hash(pages),
    clips: [...world.clips].map((c) => [world.filmed.indexOf(c), world.frame - c.from]),
    plain:
      !world.effects.size &&
      written.every((n) => n.el || !n.isObject3D) &&
      [...world.clips].every((c) => c.box && !c.props.shader),
  };
}

/** Which of a file's own frames is up at a moment. */
const frameAt = ({ times }: Info, seconds: number) => {
  let a = 0,
    b = times.length;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    times[m] <= seconds ? (a = m) : (b = m);
  }
  return a;
};
/** Where the pieces are: a new one wherever other footage comes in, so what moves in time as a whole keeps its pieces. */
export function pieces(film: Film, looks: Look[], clips: Planned[], depth: boolean): Piece[] {
  const { fps = 30, width, height } = film,
    { made, code, project } = (globalThis as any).raea ?? {},
    base = hash(made ?? "", width, height, fps, depth, (film.fonts ?? []).map(stamp)),
    whole = hash(code ?? "", project?.cut ?? "", project?.factors ?? "", film.frames);
  const names = looks.map((l) =>
      hash(
        l.pages,
        l.clips.map(([n, k]) => {
          const c = clips[n];
          return [
            stamp(c.src),
            frameAt(c.info, c.start + 0.001 + k / fps),
            c.part,
            c.size,
            c.shown[k],
          ];
        }),
      ),
    ),
    out: Piece[] = [];
  for (let from = 0, to = 1; from < looks.length; from = to++) {
    while (to < looks.length && to - from < fps * 2 && !looks[to].clips.some(([, k]) => k === 0))
      to++;
    const plain = looks.slice(from, to).every((l) => l.plain);
    out.push({ from, to, name: hash(base, plain ? "" : [whole, from], ...names.slice(from, to)) });
  }
  return out;
}

/** The most that's kept of one space's pieces: over an hour of film. */
const ROOM = 4e9;
/** Where pieces are kept. Those that were used least lately make room. */
export function shelf(dir: string) {
  mkdirSync(dir, { recursive: true });
  const at = (name: string) => join(dir, name);
  return {
    at,
    has(name: string) {
      if (!existsSync(at(name))) return false;
      const now = new Date();
      utimesSync(at(name), now, now);
      return true;
    },
    tidy() {
      let left = ROOM;
      for (const f of readdirSync(dir)
        .map((name) => ({ name, ...statSync(at(name)) }))
        .sort((a, b) => b.mtimeMs - a.mtimeMs))
        if ((left -= f.size) < 0) rmSync(at(f.name), { force: true });
    },
  };
}
