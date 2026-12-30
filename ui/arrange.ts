// The matrix, worked out: a project's videos laid out by their factors. The first factor makes the columns and the rest
// nest down the side. A factor every video shares says nothing, so it isn't one.
import { FACTS } from "../sdk/edit/learned.ts";
import type { Standing, Video } from "../sdk/edit/review.ts";

/** What a person changed about a matrix: factors that are off, and values that are hidden. */
export type View = { off: string[]; hidden: Record<string, string[]> };
export type Axis = { name: string; values: string[] };
export type Head = {
  name: string;
  value: string;
  where: Record<string, string>;
  at: number;
  size: number;
};

type Has = { factors: Record<string, string> };
export const axes = (videos: Has[]): Axis[] =>
  [...new Set(videos.flatMap((v) => Object.keys(v.factors)))]
    .map((name) => ({
      name,
      values: [...new Set(videos.map((v) => v.factors[name]).filter((x) => x !== undefined))],
    }))
    .filter((a) => a.values.length > 1)
    // where something was and its shape come after what it's like
    .sort((a, b) => +FACTS.includes(a.name) - +FACTS.includes(b.name));

/** `whole` leaves out what has no value for something that's on, instead of giving it a place without a name. */
export function arrange<T extends Has>(videos: T[], view: View, whole = false) {
  const all = axes(videos),
    on = all.filter((a) => !view.off.includes(a.name)),
    seen = videos.filter(
      (v) =>
        Object.entries(view.hidden).every(([k, l]) => !l.includes(v.factors[k])) &&
        !(whole && on.some((a) => v.factors[a.name] === undefined)),
    ),
    [column, ...down] = on.map((a) => ({
      ...a,
      values: a.values.filter((x) => !view.hidden[a.name]?.includes(x)),
    })),
    // what has none of its values comes last, with no name
    columns: string[] =
      column && seen.some((v) => v.factors[column.name] === undefined)
        ? [...column.values, ""]
        : (column?.values ?? []),
    key = (v: Has) => JSON.stringify(down.map((a) => v.factors[a.name])),
    order = (v: Has) => down.map((a) => a.values.indexOf(v.factors[a.name])),
    rows = [...new Map(seen.map((v) => [key(v), v])).values()].sort((a, b) => {
      const x = order(a),
        y = order(b),
        i = x.findIndex((n, k) => n !== y[k]);
      return i < 0 ? 0 : x[i] - y[i];
    });
  // a value beside several rows is one heading down all of them
  const side = down.map((_, level): Head[] => {
    const out: Head[] = [];
    rows.forEach((r, at) => {
      const where = Object.fromEntries(
          down.slice(0, level + 1).map((a) => [a.name, r.factors[a.name]]),
        ),
        last = out.at(-1);
      if (last && JSON.stringify(last.where) === JSON.stringify(where)) last.size++;
      else
        out.push({
          name: down[level].name,
          value: r.factors[down[level].name],
          where,
          at,
          size: 1,
        });
    });
    return out;
  });
  const cells = rows.flatMap((r, row) =>
    (column ? columns : [undefined]).map((value, col) => ({
      row,
      col,
      videos: seen.filter(
        (v) => key(v) === key(r) && (!column || (v.factors[column.name] ?? "") === value),
      ),
    })),
  );
  return { axes: all, column, columns, side, rows: rows.length, cells, seen };
}
/** A value as a person says it: a size is the shape of the picture. */
export function spoken(value: string) {
  const [w, h] = /^(\d+)x(\d+)$/.exec(value)?.slice(1).map(Number) ?? [],
    common = (a: number, b: number): number => (b ? common(b, a % b) : a);
  return w && h ? `${w / common(w, h)}:${h / common(w, h)}` : value;
}
/** Whether something with these factors is part of a group. */
export const within = (factors: Record<string, string>, group: Record<string, string>) =>
  Object.entries(group).every(([k, v]) => factors[k] === v);
/** Whether two groups are the same one, in whatever order they're written. */
export const same = (a: Record<string, string> | undefined, b: Record<string, string>) =>
  !!a && Object.keys(a).length === Object.keys(b).length && within(a, b);
/** Which colour a factor has: by its name's place, so it stays whatever order the posts are in. A plain fact has none. */
export const tone = (all: Axis[], name: string) => {
  const at = all
    .map((a) => a.name)
    .filter((n) => !FACTS.includes(n))
    .sort()
    .indexOf(name);
  return at < 0 ? "" : `t${at % 6}`;
};
/** The values that tell a video, or what a comment is about, from the others. */
export const called = (factors: Record<string, string>, all: Axis[]) =>
  all
    .filter((a) => factors[a.name] !== undefined)
    .map((a) => ({ name: a.name, value: factors[a.name] }));

export const STANDS: Record<Standing, string> = {
  unmade: "Not made yet",
  review: "To review",
  changes: "Needs changes",
  changing: "Being changed",
  approved: "Approved",
};
/** A project in a few words, by whatever is most worth knowing. */
export function summary(videos: Video[]) {
  const n = (s: Standing) => videos.filter((v) => v.standing === s).length;
  if (!videos.some((v) => v.versions.length))
    return { standing: "unmade" as const, text: "Just started" };
  for (const [s, text] of [
    ["review", "to review"],
    ["changes", "to change"],
    ["changing", "being changed"],
  ] as const)
    if (n(s)) return { standing: s, text: `${n(s)} ${text}` };
  return { standing: "approved" as const, text: "Approved" };
}
/** So many of something. */
export const many = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

const DAY = 864e5,
  start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
/** Whole days from today: 0 is today, -1 was yesterday. */
export const days = (t: number, now = Date.now()) => Math.round((start(t) - start(now)) / DAY);
/** A weekday when it's within the week, a date otherwise. */
export function named(t: number, now = Date.now()) {
  const n = days(t, now);
  return (
    { 0: "Today", 1: "Tomorrow", [-1]: "Yesterday" }[n] ??
    new Date(t).toLocaleDateString(
      "en-US",
      Math.abs(n) < 7 ? { weekday: "long" } : { month: "short", day: "numeric" },
    )
  );
}
export const hour = (t: number) =>
  new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
/** A day this week and the time of it, as somebody would say when something was last looked at. */
export const seenAt = (t: number | string) =>
  new Date(t).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
/** What there is of these, with something between them. */
export const joined = (between: string, ...parts: unknown[]) => parts.filter(Boolean).join(between);
/** A few of something, with one more of it, or without it if it was one of them. */
export const flipped = <T>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
/** A day as it's written in a brief, by the clock here. */
export const day = (due: string) => new Date(`${due}T12:00`).getTime();

type Did = {
  id: number;
  op: string;
  by: string;
  who: string;
  when?: string;
  stands: boolean;
  text?: string;
  for?: Record<string, string>;
};
/** Things done by the same hand, one after another, told as one. */
export type Act = {
  op: string;
  by: string;
  who: string;
  at: number;
  ids: number[];
  words: string[];
  /** the videos it was done to, each once */
  videos: string[];
};
export type Entry = { id: number; at: number; acts: Act[] };
const TOLD = ["render", "note", "answer", "approve"],
  QUIET_HOUR = 36e5;
/** What happened in a project, newest first: an hour in which nothing did ends an entry. */
export function entries(log: Did[]): Entry[] {
  const out: Entry[] = [];
  let last = Number.POSITIVE_INFINITY;
  for (const e of log.toReversed()) {
    if (!TOLD.includes(e.op) || !e.stands || !e.when) continue;
    const at = Date.parse(e.when);
    if (last - at > QUIET_HOUR) out.push({ id: e.id, at, acts: [] });
    last = at;
    const { acts } = out.at(-1)!,
      had = acts.find(
        (a) => a.op === e.op && a.by === e.by && (e.by !== "person" || a.who === e.who),
      ),
      act = had ?? { op: e.op, by: e.by, who: e.who, at, ids: [], words: [], videos: [] },
      video = JSON.stringify(e.for);
    if (!had) acts.push(act);
    act.ids.push(e.id);
    if (!act.videos.includes(video)) act.videos.push(video);
    if (e.text && !act.words.includes(e.text)) act.words.push(e.text);
  }
  return out;
}
