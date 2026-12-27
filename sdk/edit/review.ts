// What was made and what was said about it: renders, notes on their moments, and what a note teaches the next job. It's
// all in the log; beside it, in notes/, is what each note was about to look at, before and after.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve as full } from "node:path";
import {
  type Box,
  type Cut,
  type Edit,
  type Entry,
  type Factors,
  type Files,
  fits,
  RATE,
  sourceAt,
  standing,
} from "./cut.ts";
import { answers, type By, lineage, named, open, type Project, Refused } from "./project.ts";

const stamp = (file: string) => {
  const s = statSync(file);
  return `${s.size} ${s.mtimeMs}`;
};
export const entry = <K extends Edit["op"]>(log: Edit[], op: K, id: number) =>
  log.find((e): e is Entry<K> => e.id === id && e.op === op && standing(log).has(id));

/** A picture of a moment of a video, with what was marked, and three seconds around it to watch. */
function keep(
  p: Project,
  r: Entry<"render">,
  note: Entry<"note">,
  at: number,
  when: "before" | "after",
) {
  const file = full(p.dir, r.file);
  if (!existsSync(file) || stamp(file) !== r.stamp) return false;
  const out = join(p.dir, "notes", `${note.id}-${when}`),
    [x, y, w, h] = note.box ?? [],
    seconds = Math.min(at, r.length - RATE / 20) / RATE;
  mkdirSync(dirname(out), { recursive: true });
  const ff = (...a: string[]) =>
    execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: ["ignore", "ignore", "pipe"] });
  const mark =
    note.box && when === "before"
      ? `,drawbox=x=iw*${x}:y=ih*${y}:w=iw*${w}:h=ih*${h}:color=red:t=4`
      : "";
  ff(
    "-ss",
    `${Math.max(0, seconds)}`,
    "-i",
    file,
    "-frames:v",
    "1",
    "-vf",
    `scale=540:-2${mark}`,
    `${out}.jpg`,
  );
  ff(
    "-ss",
    `${Math.max(0, seconds - 1.5)}`,
    "-t",
    "3",
    "-i",
    file,
    "-vf",
    "scale=360:-2",
    "-pix_fmt",
    "yuv420p",
    `${out}.mp4`,
  );
  return true;
}

/** Puts a finished video in the log, with all it was made from, and takes the "after" of every note answered since. */
export async function rendered(
  p: Project,
  file: string,
  head: number,
  factors: Factors,
  cut: Cut,
  length: number,
  files: Files,
) {
  const at = full(file),
    op = {
      op: "render" as const,
      file: relative(p.dir, at),
      stamp: stamp(at),
      head,
      for: factors,
      length,
      pictures: cut.pictures,
      parts: cut.parts,
      files,
    };
  const {
    ids: [id],
  } = await p.edit({ by: "agent", who: process.env.RAEA_AGENT ?? "agent" }, () => [op]);
  const log = p.log(),
    on = standing(log),
    me = entry(log, "render", id)!,
    last =
      log.findLast((e) => e.op === "render" && e.id < id && named(e.for) === named(factors))?.id ??
      0;
  for (const n of log) {
    if (n.op !== "note" || !on.has(n.id)) continue;
    const from = n.on && entry(log, "render", n.on),
      done = answers(log, n.id, on).at(-1);
    if (
      !done ||
      (from && !fits(from.for, factors)) ||
      (done.id < last && existsSync(join(p.dir, "notes", `${n.id}-after.jpg`)))
    )
      continue;
    const now = where(cut, n, length);
    if (now !== undefined) keep(p, me, n, now, "after");
  }
  return id;
}

/** Where a note's moment is now: the same moment of the same pick, or nowhere. What was only the scene's stays put. */
export function where(cut: Cut, n: Entry<"note">, length = cut.length) {
  if (n.pick === undefined) return n.shown < length ? n.shown : undefined;
  const p = [...cut.pictures, ...cut.parts].find(
    (q) =>
      q.source === n.source &&
      n.at! >= q.from &&
      n.at! < q.to &&
      lineage(cut, q.pick).includes(n.pick!),
  );
  return p && p.start + n.at! - p.from;
}

/** What someone said of a moment, tied to what was playing in the video they watched. */
export async function note(
  p: Project,
  by: By,
  shown: number,
  text: string,
  o: { on?: number; box?: Box; for?: Factors } = {},
) {
  const log = p.log(),
    on = standing(log),
    all = log.filter((e): e is Entry<"render"> => e.op === "render" && on.has(e.id)),
    latest = [...new Map(all.map((r) => [named(r.for), r])).values()];
  const list = () =>
      latest
        .slice(-6)
        .map((r) => `r${r.id} ${r.file}`)
        .join(", "),
    was = (r: Entry<"render">) =>
      JSON.stringify([p.cut(r.for).parts, p.cut(r.for).pictures]) ===
      JSON.stringify([r.parts, r.pictures]);
  let r = o.on === undefined ? undefined : all.find((e) => e.id === o.on);
  if (o.on !== undefined && !r)
    throw new Refused(`there's no video r${o.on}: ${list() || "none was made"}`);
  if (!r && latest.length) {
    if (latest.length > 1 || !was(latest[0]))
      throw new Refused(`which video did they watch? --on ${list()}`);
    r = latest[0];
  }
  const factors = r?.for ?? p.videos()[0],
    cut = r ?? p.cut(factors),
    seen = sourceAt(cut as Cut, shown, cut.pictures);
  if (r && shown >= r.length)
    throw new Refused(`r${r.id} is ${(r.length / RATE).toFixed(2)} s long`);
  const {
    ids: [id],
  } = await p.edit(by, () => [
    {
      op: "note",
      text,
      shown,
      for: o.for ?? { ...job(p).factors, ...factors },
      ...(r && { on: r.id }),
      ...(o.box && { box: o.box }),
      ...(seen && { pick: seen.part.pick, source: seen.part.source, at: seen.at }),
    },
  ]);
  return { id, on: r?.id, kept: !!r && keep(p, r, entry(p.log(), "note", id)!, shown, "before") };
}

/** What a job is: brief.md, whose first lines may name its factors, and the client.md of the folder it's in. */
export function job(p: Project) {
  const read = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").trim() : ""),
    brief = read(join(p.dir, "brief.md")),
    head = brief.match(/^---\n([\s\S]*?)\n---\n?/);
  const client = [dirname(p.dir), dirname(dirname(p.dir))].find((d) =>
    existsSync(join(d, "client.md")),
  );
  const factors: Factors = Object.fromEntries(
    (head?.[1] ?? "").split("\n").flatMap((l) => {
      const m = l.match(/^\s*([\w -]+?)\s*:\s*(.+?)\s*$/);
      return m ? [[m[1], m[2]]] : [];
    }),
  );
  return {
    brief: brief.slice(head?.[0].length ?? 0).trim(),
    client,
    about: client ? read(join(client, "client.md")) : "",
    factors,
  };
}

export type Example = {
  ref: string;
  text: string;
  who: string;
  did: string[];
  for: Factors;
  like?: string;
  approved: boolean;
  pictures: string[] /** how many times it's been said */;
  times: number;
};
/** What people said and what was done about it. One that says what another did is the same one again: it's about only
 *  what the two have in common, so a note said of two openings isn't about the opening. */
export function examples(p: Project, says: (p: Project) => (e: Edit) => string) {
  const { client } = job(p),
    missed: string[] = [],
    all: Example[] = [],
    within = (d: string) =>
      existsSync(d)
        ? readdirSync(d, { withFileTypes: true })
            .filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules")
            .map((e) => join(d, e.name))
        : [];
  const dirs = client
    ? within(client)
        .flatMap((d) => [d, ...within(d)])
        .filter((d) => d !== p.dir && existsSync(join(d, "raea.db")))
    : [];
  const read = (q: Project) => {
    const log = q.log(),
      on = standing(log),
      text = says(q),
      name = basename(q.dir);
    for (const n of log) {
      if (n.op !== "note" || n.by !== "person" || !on.has(n.id)) continue;
      const done = answers(log, n.id, on);
      if (!done.length) continue;
      const file = (w: string) => join(q.dir, "notes", `${n.id}-${w}.jpg`),
        after = log.some((a) => a.op === "approve" && on.has(a.id) && a.on > done.at(-1)!.id);
      all.push({
        ref: `${name}/${n.id}`,
        text: n.text,
        who: n.who,
        did: done.map((e) => (e.op === "answer" ? e.text : text(e))),
        for: n.for,
        like: done.findLast((e): e is Entry<"answer"> => e.op === "answer" && !!e.like)?.like,
        approved: after,
        pictures: ["before", "after"].map(file).filter((f) => existsSync(f)),
        times: 1,
      });
    }
  };
  for (const d of dirs) {
    let q: Project | undefined;
    try {
      q = open(join(d, "raea.db"));
      read(q);
    } catch (e) {
      missed.push(`${basename(d)}: ${(e as Error).message}`);
    } finally {
      q?.close();
    }
  }
  read(p);
  const by = new Map(all.map((e) => [e.ref, e])),
    first = (e: Example, n = 0): Example =>
      e.like && by.has(e.like) && n < 50 ? first(by.get(e.like)!, n + 1) : e,
    groups = new Map<Example, Example[]>();
  for (const e of all) groups.set(first(e), [...(groups.get(first(e)) ?? []), e]);
  const { factors } = job(p),
    mine = new Map<string, Set<string>>();
  for (const f of [factors, ...p.videos()])
    for (const [k, v] of Object.entries(f)) mine.set(k, (mine.get(k) ?? new Set()).add(v));
  const out = [...groups.values()].map((g) => ({
    ...(g.findLast((e) => e.approved) ?? g.at(-1)!),
    times: g.length,
    for: Object.fromEntries(
      Object.entries(g[0].for).filter(([k, v]) => g.every((e) => e.for[k] === v)),
    ),
  }));
  const near = (e: Example) =>
    Object.entries(e.for).reduce(
      (n, [k, v]) => n + (!mine.has(k) ? 0 : mine.get(k)!.has(v) ? 1 : -2),
      0,
    ) +
    Math.log2(e.times) +
    (e.approved ? 0.5 : 0);
  return { missed, list: out.sort((a, b) => near(b) - near(a)) };
}
