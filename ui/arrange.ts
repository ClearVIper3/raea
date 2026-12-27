// The matrix, worked out: a project's videos laid out by their factors. The first factor makes the columns and the rest
// nest down the side. A factor every video shares says nothing, so it isn't one.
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

export const axes = (videos: Video[]): Axis[] =>
  [...new Set(videos.flatMap((v) => Object.keys(v.factors)))]
    .map((name) => ({
      name,
      values: [...new Set(videos.map((v) => v.factors[name]).filter((x) => x !== undefined))],
    }))
    .filter((a) => a.values.length > 1);

export function arrange(videos: Video[], view: View) {
  const all = axes(videos),
    seen = videos.filter((v) =>
      Object.entries(view.hidden).every(([k, l]) => !l.includes(v.factors[k])),
    ),
    [column, ...down] = all
      .filter((a) => !view.off.includes(a.name))
      .map((a) => ({ ...a, values: a.values.filter((x) => !view.hidden[a.name]?.includes(x)) })),
    columns = column?.values ?? [],
    key = (v: Video) => JSON.stringify(down.map((a) => v.factors[a.name])),
    order = (v: Video) => down.map((a) => a.values.indexOf(v.factors[a.name])),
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
    (columns.length ? columns : [undefined]).map((value, col) => ({
      row,
      col,
      videos: seen.filter(
        (v) => key(v) === key(r) && (value === undefined || v.factors[column.name] === value),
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
/** Which colour a factor has. */
export const tone = (all: Axis[], name: string) => `t${all.findIndex((a) => a.name === name) % 4}`;
/** The values that tell a video, or what a comment is about, from the others. */
export const called = (factors: Record<string, string>, all: Axis[]) =>
  all
    .filter((a) => factors[a.name] !== undefined)
    .map((a) => ({ name: a.name, value: factors[a.name] }));

export const STANDS: Record<Standing, string> = {
  unmade: "Not made yet",
  review: "To review",
  changes: "Sent back",
  changing: "Being changed",
  approved: "Approved",
};
/** A project in a few words, by whatever is most worth knowing. */
export function summary(videos: Video[]) {
  const n = (s: Standing) => videos.filter((v) => v.standing === s).length;
  if (!videos.some((v) => v.versions.length))
    return { standing: "unmade" as const, text: "Just started" };
  for (const s of ["review", "changes", "changing"] as const)
    if (n(s)) return { standing: s, text: `${n(s)} ${STANDS[s].toLowerCase()}` };
  return { standing: "approved" as const, text: "Approved" };
}
