// The commands that work on a project: raea add, find, keep, remove and the rest. What they print is for whoever typed them.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  around,
  type Box,
  type Cut,
  type Edit,
  type Entry,
  type Factors,
  type Op,
  RATE,
  spoken,
  standing,
  without,
} from "./cut.ts";
import { answers, type By, find, named, open, type Project, Refused } from "./project.ts";
import { entry, examples, job, note, where } from "./review.ts";

export const clock = (samples: number) => {
  const s = Math.floor(samples / (RATE / 100) + 1e-6) / 100;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
};
/** "0:14.5" or "14.5", in samples. */
export function moment(t: string) {
  const m = `${t}`.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m) throw new Refused(`"${t}" isn't a time like 0:14.5`);
  return Math.round((+(m[1] ?? 0) * 60 + +m[2]) * RATE);
}
const clip = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s),
  said = (cut: Cut, pick: number) =>
    cut.words
      .filter((w) => w.pick === pick && w.heard >= 0.5)
      .map((w) => w.text)
      .join(" ");

type Span = { source: number; from: number; to: number };
const seconds = (n: number) => (n / RATE).toFixed(2),
  stretch = (r: Span) => `s${r.source}:${seconds(r.from)}-${seconds(r.to)}`;
/** What an entry in the log did, in the words of the command that does it. */
export function says(e: Edit, word: (r: Span) => string): string {
  const span = (r: Span) => {
      const t = word(r);
      return `${t ? `"${clip(t, 50)}" ` : ""}${stretch(r)}`;
    },
    only = "for" in e && e.for && named(e.for) ? ` for ${named(e.for)}` : "";
  switch (e.op) {
    case "keep":
      return `keep p${e.id} ${span(e)}${e.over ? ` over ${span(e.over)}` : ""}${only}${e.after !== undefined ? ` after ${e.after ? `p${e.after}` : "the start"}` : ""}`;
    case "remove":
    case "restore":
      return `${e.op} ${span(e)}${e.pick ? ` in p${e.pick}` : ""}${only}`;
    case "split":
      return `split p${e.pick} at ${seconds(e.at)}, making p${e.id}`;
    case "move":
      return `move p${e.pick} to ${e.after ? `after p${e.after}` : "the start"}`;
    case "drop":
      return `remove p${e.pick}`;
    case "replace":
      return `replace p${e.pick} with ${span(e)}`;
    case "picture":
      return `p${e.pick}'s picture ${seconds(Math.abs(e.late))} s ${e.late < 0 ? "before" : "after"} its sound`;
    case "undo":
      return `undo ${e.edit}`;
    case "back":
      return `back to how it was after ${e.to}`;
    case "say":
      return `word ${e.word} is${e.text === undefined ? "" : ` "${e.text}"`}${e.to === undefined ? "" : ` at ${seconds(e.from!)}-${seconds(e.to)}`}`;
    case "use":
      return `turn on ${e.name}${Object.keys(e.options).length ? ` ${JSON.stringify(e.options)}` : ""}`;
    case "render":
      return `made r${e.id} ${e.file}, ${clock(e.length)}${only}`;
    case "note":
      return `note "${e.text}" at ${clock(e.shown)}${e.on ? ` of r${e.on}` : ""}`;
    case "answer":
      return `answer note ${e.note}: ${e.text}${e.like ? ` (as ${e.like})` : ""}`;
    case "approve":
      return `approve r${e.on}`;
  }
}
export function talk(p: Project) {
  const sources = p.spoken();
  return (e: Edit) =>
    says(
      e,
      (r) =>
        sources
          .get(r.source)
          ?.words.filter(
            (w) =>
              w.from < r.to &&
              w.to > r.from &&
              Math.min(w.to, r.to) - Math.max(w.from, r.from) > (w.to - w.from) / 2,
          )
          .map((w) => w.text)
          .join(" ") ?? "",
    );
}

/** Factors as they're typed: "opening=price,body=short". */
export const factorsOf = (s?: string): Factors =>
  Object.fromEntries(
    (s ? s.split(",") : []).map((one) => {
      const m = one.match(/^([^=]+)=(.+)$/);
      if (!m) throw new Refused(`"${one}" isn't a factor like opening=price`);
      return [m[1].trim(), m[2].trim()];
    }),
  );
const number = (s: string) => {
    if (!/^\d+$/.test(`${s}`)) throw new Refused(`"${s}" isn't a number`);
    return +s;
  },
  isPick = (s?: string) => /^p\d+$/.test(s ?? "");

type Given = {
  p: Project;
  args: string[];
  v: any;
  by: By;
  text: (e: Edit) => string;
  edit: (make: (cut: Cut, log: Edit[]) => Op[]) => Promise<string>;
  one: () => Factors;
};
/** A pick by its name, still in the cut. */
function pick(s: string | undefined, cut: Cut) {
  const k = cut.picks.find((q) => `p${q.id}` === s);
  if (!k)
    throw new Refused(
      `${s ? `"${s}" isn't a pick in the cut` : "which pick?"}: raea cut lists them, as p7`,
    );
  if (k.gone) throw new Refused(`${s} isn't in the cut any more`);
  return k;
}
const after = (v: any, cut: Cut) =>
  v.after === undefined ? undefined : v.after === "start" ? 0 : pick(v.after, cut).id;
const bare = ({ source, from, to }: Span): Span => ({ source, from, to });
const lengths = (p: Project) => {
  const all = p.videos().map((f) => p.cut(f).length),
    a = Math.min(...all),
    b = Math.max(...all);
  return a === b ? clock(a) : `${clock(a)} to ${clock(b)}`;
};
const written = (e: Edit, text: (e: Edit) => string) =>
  `${e.who.padEnd(9)} ${text(e)}${e.why ? `  (${e.why})` : ""}${e.note && e.op !== "answer" ? `  [note ${e.note}]` : ""}`;

function transcript(p: Project, only?: number) {
  const cut = p.cut(),
    used = new Set(cut.words.filter((w) => w.heard >= 0.5).map((w) => w.id)),
    out: string[] = [];
  const spoken = p.spoken();
  if (only && !spoken.has(only)) throw new Refused(`there's no source s${only}`);
  for (const r of p.rows()) {
    if (only && r.id !== only) continue;
    const s = spoken.get(r.id)!;
    out.push(
      `s${r.id} ${r.name}, ${(r.length / RATE).toFixed(1)} s${s.words.length ? "" : ", no words"}`,
    );
    let line: typeof s.words = [];
    const by = p.voice(r.id),
      many = new Set(s.words.map(by)).size > 1,
      flush = () => {
        if (line.length)
          out.push(
            `  ${`${line[0].id}-${line.at(-1)!.id}`.padEnd(11)} ${(line[0].from / RATE).toFixed(2).padStart(7)}  ${many ? `${by(line[0]) ?? "?"}: ` : ""}${line
              .map((w) => (used.has(w.id) ? w.text : `(${w.text})`))
              .join(" ")
              .replaceAll(") (", " ")}`,
          );
        line = [];
      };
    s.words.forEach((w, i) => {
      if (
        line.length &&
        (w.from - s.words[i - 1].to > RATE * 0.6 ||
          line.length >= 12 ||
          /[.?!]$/.test(s.words[i - 1].text) ||
          by(w) !== by(line[0]))
      )
        flush();
      line.push(w);
    });
    flush();
  }
  return `${out.join("\n")}\n(words in brackets aren't in the cut)`;
}
function sightings(p: Project, one?: number, want = "") {
  const out: string[] = [];
  for (const r of p.rows()) {
    if (one && r.id !== one) continue;
    const s = p.seen(r.id),
      rows = new Map<number, { to: number; place: string; names: string[]; says: string[] }>(),
      lines: [number, number, string][] = s.sounds.map((h) => [
        h.from,
        h.to,
        `hears ${h.name.toLowerCase()}`,
      ]);
    if (s.deaf && !want) out.push(`s${r.id} wasn't listened to: ${s.deaf}`);
    if (s.blind && !want) out.push(`s${r.id} wasn't looked at: ${s.blind}`);
    for (const [kind, list] of [
      ["place", s.places],
      ["names", s.things],
      ["says", s.writing],
    ] as const)
      for (const t of list) {
        const row = rows.get(t.from) ?? { to: t.to, place: "", names: [], says: [] };
        rows.set(t.from, row);
        if (kind === "place") row.place = t.name;
        else
          row[kind].push(
            kind === "says" ? t.name : (t as any).like ? `${t.name} (${(t as any).like})` : t.name,
          );
      }
    for (const [from, row] of rows) {
      const at = s.people.filter((q) => q.at >= from && q.at < row.to),
        near = Math.max(
          0,
          ...[...new Set(at.map((q) => q.at))].map(
            (t) => at.filter((q) => q.at === t && q.h > 0.4).length,
          ),
        ),
        line = [
          row.place,
          ...(near ? [`${near} ${near === 1 ? "person" : "people"} near`] : []),
          ...new Set(row.names),
          ...(row.says.length
            ? [`says ${[...new Set(row.says)].map((t) => `"${t}"`).join(" ")}`]
            : []),
        ]
          .filter(Boolean)
          .join("; ");
      lines.push([from, row.to, line]);
    }
    for (const [from, to, line] of lines.sort((a, b) => a[0] - b[0]))
      if (!want || line.toLowerCase().includes(want))
        out.push(
          `s${r.id}:${(from / RATE).toFixed(1)}-${(to / RATE).toFixed(1)}`.padEnd(15) + line,
        );
  }
  return out;
}

/** Every command here: how it's used, how many words it needs, and what it does. */
const LIST: Record<
  string,
  [usage: string, needs: number, run: (g: Given) => string | Promise<string>]
> = {
  add: [
    "add FILE... [--words FILE.json]        read footage into the project",
    1,
    async ({ p, args, v }) => {
      const out: string[] = [];
      for (const f of args) {
        const r = await p.add(f, { words: v.words });
        out.push(
          `s${r.id}  ${f} ${r.how}: ${r.seconds.toFixed(2)} s, ${r.transcribed ? `${r.words} words${r.voices > 1 ? ` by ${r.voices} people` : ""}${r.fixed.length ? ` (these had times that can't be right, so where they are is a guess: ${[...new Set(r.fixed)].slice(0, 6).join(", ")}${r.fixed.length > 6 ? ` and ${r.fixed.length - 6} more` : ""})` : ""}` : r.hears ? `no words (${r.deaf}): raea add it again, or put a transcript at ${f.replace(/\.[^.]+$/, ".words.json")}` : "no sound"}${r.shots ? `, already cut in ${r.shots} places` : ""}${r.blind ? `, but not looked at, so it isn't framed on anyone: ${r.blind}. raea add it again` : r.people ? "" : ", no one seen"}`,
        );
      }
      return out.join("\n");
    },
  ],
  find: [
    "find [sN] [IDS|TEXT] [--seen]          what's said, with the numbers edits use; what's seen; or where TEXT is",
    0,
    ({ p, args, v }) => {
      const only = /^s\d+$/.test(args[0] ?? "") ? +args.shift()!.slice(1) : undefined,
        all = p.spoken(),
        want = args.join(" ").toLowerCase();
      if (only && !all.has(only)) throw new Refused(`there's no source s${only}`);
      const line = (w: { id: number; source: number; from: number; to: number; text: string }) =>
        `${`${w.id}`.padStart(5)}  ${stretch(w)}  ${w.text}`;
      if (/^[\d,\s-]+$|^s\d+:|^p\d+$/.test(want))
        return (
          p
            .ranges(want)
            .flatMap((r) =>
              all
                .get(r.source)!
                .words.filter((w, i) =>
                  r.words ? i >= r.words[0] && i <= r.words[1] : w.to > r.from && w.from < r.to,
                )
                .map(line),
            )
            .join("\n") || "nothing is said there"
        );
      if (!want)
        return v.seen ? sightings(p, only).join("\n") || "nothing was seen" : transcript(p, only);
      const said = [...all.values()]
        .filter((s) => !only || s.id === only)
        .flatMap(({ words }) =>
          words.flatMap((w, i) => {
            const run = words.slice(i, i + want.split(/\s+/).length);
            return plain(run.map((x) => x.text).join(" ")) === plain(want)
              ? [
                  `${run.length > 1 ? `${w.id}-${run.at(-1)!.id}` : w.id}`.padEnd(11) +
                    `${stretch({ ...w, to: run.at(-1)!.to })}  said`,
                ]
              : [];
          }),
        );
      return (
        [...(v.seen ? [] : said), ...sightings(p, only, want)].join("\n") ||
        `nothing like "${want}" was said or seen`
      );
    },
  ],
  fix: [
    "fix WORD [TEXT] [--at 1.5-1.9]         correct a word, or where it's said (fix 63-64 --at 3.9-4.8,5.1-5.2), or every one: fix Jon John",
    1,
    ({ p, args, v, edit }) => {
      if (!/^\d/.test(args[0])) {
        const [was, ...to] = args,
          hits = [...p.spoken().values()].flatMap((s) =>
            s.words.filter((w) => plain(w.text) === plain(was)),
          );
        if (!to.length) throw new Refused("to what? raea fix Jon John");
        if (!hits.length) throw new Refused(`nobody says "${was}"`);
        return edit(() =>
          hits.map((w) => ({
            op: "say",
            word: w.id,
            text: w.text.replace(/[\p{L}\p{N}'’-]+/u, to.join(" ")),
          })),
        );
      }
      const text = args.slice(1).join(" "),
        [r, more] = p.ranges(args[0]);
      if (!r.words || more) throw new Refused("which word? raea fix 212, or 212-214 in one source");
      const { words } = p.spoken().get(r.source)!,
        [a, b] = r.words,
        mine = words.slice(a, b + 1);
      if (!text && !v.at) throw new Refused("to what? raea fix 212 Text, or --at 1.5-1.9");
      if (text && a !== b) throw new Refused("one word's text at a time");
      const times = v.at?.split(",").map((t: string) => {
        const m = t.trim().match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
        if (!m || +m[2] <= +m[1]) throw new Refused(`"${t}" isn't a stretch like 1.5-1.9`);
        return [Math.round(+m[1] * RATE), Math.round(+m[2] * RATE)];
      });
      if (times && times.length !== mine.length)
        throw new Refused(
          `${mine.length} words need ${mine.length} stretches: this is ${times.length}`,
        );
      const said = (w: { id: number; text: string; from: number; to: number }) =>
          `"${w.text}" (${w.id}), at ${(w.from / RATE).toFixed(2)}-${(w.to / RATE).toFixed(2)}`,
        before = words[a - 1],
        next = words[b + 1];
      if (times) {
        times.forEach((t: number[], i: number) => {
          if (i && t[0] < times[i - 1][1]) throw new Refused("those run into each other");
        });
        if (before && times[0][0] <= before.from)
          throw new Refused(`that starts before ${said(before)}: fix them together`);
        if (next && times.at(-1)[1] >= next.to)
          throw new Refused(`that runs past ${said(next)}: fix them together`);
        if (times.at(-1)[1] > p.sources().get(r.source)!.length)
          throw new Refused("that's past the end of the file");
      }
      const says = mine.map((w, i): Op & { op: "say" } => ({
        op: "say",
        word: w.id,
        ...(text && { text }),
        ...(times && { from: times[i][0], to: times[i][1] }),
      }));
      // a pick that begins or ends on a word still does, wherever the word turns out to be
      const was = p.spoken().get(r.source)!,
        now = spoken(
          new Map([[r.source, was]]),
          says.map((o, i) => ({ ...o, id: i + 1, by: "agent", who: "" })),
        ).get(r.source)!,
        near = was.words.flatMap((_, i) => (i >= a - 1 && i <= b + 1 && now.words[i] ? [i] : []));
      const edge = (at: number, end: "from" | "to") => {
        const i = near.find((n) => around(was, n, n)[end] === at);
        return i === undefined ? at : around(now, i, i)[end];
      };
      return edit((cut) => [
        ...says,
        ...cut.picks.flatMap((k): Op[] => {
          const from = edge(k.from, "from"),
            to = edge(k.to, "to");
          return k.gone || k.source !== r.source || to <= from || (from === k.from && to === k.to)
            ? []
            : [{ op: "replace", pick: k.id, source: k.source, from, to }];
        }),
      ]);
    },
  ],
  keep: [
    "keep IDS [--after pN|start] [--in F=V] [--over IDS]  put words (212-240), seconds (s2:1.5-4) or a name (dog) in the cut; only for some videos (--in opening=price); or only its picture, over what's said, until either ends",
    1,
    ({ p, args, v, edit }) =>
      edit((cut) => {
        const only = v.in && factorsOf(v.in),
          names = only && named(Object.fromEntries(Object.keys(only).map((k) => [k, ""]))),
          over = v.over && p.ranges(v.over),
          first = p.head() + 1;
        if (over?.some((r: Span) => r.source !== over[0].source))
          throw new Refused("--over is one stretch of one source");
        // another opening goes where the openings are
        let at =
          after(v, cut) ??
          (only &&
            cut.picks.findLast(
              (k) =>
                !k.gone &&
                named(Object.fromEntries(Object.keys(k.for ?? {}).map((x) => [x, ""]))) === names,
            )?.id);
        return p.ranges(args.join(",")).map((r, i) => {
          const o: Op = {
            op: "keep",
            ...bare(r),
            ...(at !== undefined && { after: at }),
            ...(only && { for: only }),
            ...(over && {
              over: { source: over[0].source, from: over[0].from, to: over.at(-1)!.to },
            }),
          };
          if (at !== undefined) at = first + i;
          return o;
        });
      }),
  ],
  remove: [
    "remove IDS|pN [--in pN|F=V]            take them out, everywhere or in one pick or some videos",
    1,
    ({ p, args, v, edit }) =>
      edit((cut) =>
        isPick(args[0])
          ? args.map((a) => ({ op: "drop", pick: pick(a, cut).id }))
          : p
              .ranges(args.join(","), without)
              .map((r) => ({ op: "remove", ...bare(r), ...within(v, cut) })),
      ),
  ],
  restore: [
    "restore IDS [--in pN|F=V]              put back what was taken out",
    1,
    ({ p, args, v, edit }) =>
      edit((cut) =>
        p
          .ranges(args.join(","), around)
          .map((r) => ({ op: "restore", ...bare(r), ...within(v, cut) })),
      ),
  ],
  move: [
    "move pN --after pN|start               put a pick somewhere else",
    1,
    ({ args, v, edit }) => {
      if (v.after === undefined) throw new Refused("where to? --after pN or --after start");
      return edit((cut) => [{ op: "move", pick: pick(args[0], cut).id, after: after(v, cut)! }]);
    },
  ],
  split: [
    "split pN --at WORD|SECONDS             make two picks of one, before a word or at a second of the source",
    1,
    ({ p, args, v, edit }) => {
      if (!v.at) throw new Refused("where? --at WORD, or --at SECONDS of the source, as 12.5");
      return edit((cut) => {
        const k = pick(args[0], cut),
          at = /^\d+$/.test(v.at)
            ? p.ranges(v.at)[0]
            : { source: k.source, from: Math.round(+v.at * RATE) };
        if (at.source !== k.source || !(at.from > k.from && at.from < k.to))
          throw new Refused(`that isn't inside p${k.id}, which is ${stretch(k)}`);
        return [{ op: "split", pick: k.id, at: at.from }];
      });
    },
  ],
  replace: [
    "replace pN IDS                         another take in a pick's place; what's tied to the pick stays",
    2,
    ({ p, args, edit }) =>
      edit((cut) => {
        const [r, more] = p.ranges(args.slice(1).join(","));
        if (more) throw new Refused("one stretch at a time");
        return [{ op: "replace", pick: pick(args[0], cut).id, ...bare(r) }];
      }),
  ],
  picture: [
    "picture pN --early S|--late S           a pick's picture starts this long before or after its sound; the one beside it fills in",
    1,
    ({ args, v, edit }) => {
      const late = +(v.late ?? -v.early);
      if (!Number.isFinite(late)) throw new Refused("by how long? raea picture p7 --early 0.3");
      return edit((cut) => [
        { op: "picture", pick: pick(args[0], cut).id, late: Math.round(late * RATE) },
      ]);
    },
  ],
  use: [
    "use NAME [--set key=value]...          turn on an automation, or run it again: pauses (longest=0.5 leave=0.25, in seconds), fillers, repeats, beats (song=FILE every=bar), or automations/NAME.ts",
    1,
    ({ args, v, edit }) => {
      const options = Object.fromEntries(
        [v.set ?? []].flat().map((s: string) => {
          const [k, ...r] = s.split("="),
            x = r.join("=");
          return [k, x !== "" && Number.isFinite(+x) ? +x : x];
        }),
      );
      return edit(() => [{ op: "use", name: args[0], options }]);
    },
  ],
  undo: [
    "undo [N|NAME]                          undo an edit: the last, number N, or an automation",
    0,
    ({ p, args, edit }) =>
      edit((_, log) => p.undoing(log, args[0] && /^\d+$/.test(args[0]) ? +args[0] : args[0])),
  ],
  cut: [
    "cut [--in F=V]                         the videos there are, and the cut, pick by pick",
    0,
    ({ p, v }) => {
      const all = p.videos(factorsOf(v.in)),
        many = all.length > 1,
        cut = p.cut(many ? undefined : all[0]);
      const rows = cut.picks
        .filter((k) => !k.gone)
        .map((k) => {
          const parts = (k.over ? cut.pictures : cut.parts).filter((q) => q.pick === k.id),
            len = parts.reduce((n, q) => n + q.to - q.from, 0),
            ws = cut.words.filter((w) => w.pick === k.id && w.heard >= 0.5),
            only = named(k.for ?? {});
          return (
            `p${k.id}`.padEnd(6) +
            (parts.length
              ? `${many ? (only || "every one").padEnd(18) : clock(parts[0].start)}  ${seconds(len).padStart(6)} s  s${k.source}${k.over ? ", its picture only" : parts.length > 1 ? ` in ${parts.length} parts` : ""}  ${ws.length ? `${ws[0].id}-${ws.at(-1)!.id} ` : ""}${clip(said(cut, k.id))}`
              : "nothing of it is left")
          );
        });
      return [
        ...(many ? [...all.map((f) => `${clock(p.cut(f).length)}  ${named(f)}`), ""] : []),
        ...rows,
        `${many ? `${all.length} videos` : `${clock(cut.length)} in all`}${cut.uses.length ? `, with ${cut.uses.map((u) => u.name).join(", ")}` : ""}`,
      ].join("\n");
    },
  ],
  why: [
    "why TIME [--in F=V]                    what plays at a moment, and the edits that made it so",
    1,
    ({ p, args, one, text }) => {
      const at = moment(args[0]),
        w = p.why(at, one());
      if (!w)
        throw new Refused(
          `the cut is ${clock(p.cut(one()).length)} long, so nothing of it plays at ${args[0]}: that's the scene's own`,
        );
      const names = new Map(p.rows().map((r) => [r.id, r.name])),
        is = (h: { part: Span & { pick: number }; at: number }) =>
          `s${h.part.source} (${names.get(h.part.source)}) at ${seconds(h.at)} s, in p${h.part.pick}`,
        apart = w.seen && (w.seen.part.pick !== w.part.pick || w.seen.at !== w.at);
      return [
        `${clock(at)} is ${is(w)}${w.word ? `, on "${w.word.text}" (${w.word.id})` : ", between words"}`,
        ...(apart ? [`     and the picture is ${is(w.seen!)}`] : []),
        ...w.edits.map((e) => `  ${`${e.id}`.padStart(4)} ${written(e, text)}`),
      ].join("\n");
    },
  ],
  log: [
    "log                                    everything done, who by and why",
    0,
    ({ p, text }) => {
      const log = p.log(),
        on = standing(log);
      return (
        log
          .map((e) => `${`${e.id}`.padStart(4)} ${on.has(e.id) ? " " : "x"} ${written(e, text)}`)
          .join("\n") || "no edits yet"
      );
    },
  ],
  back: [
    "back rN                                the cut and the scene as they were for a video",
    1,
    ({ p, args, edit }) => {
      const id = number(args[0].replace(/^r/, "")),
        log = p.log(),
        to =
          entry(log, "render", id) ??
          log.find((e): e is Entry<"back"> => e.id === id && e.op === "back");
      if (!to)
        throw new Refused(
          `there's no video ${args[0]}: ${
            log
              .filter((e) => e.op === "render")
              .map((e) => `r${e.id}`)
              .join(", ") || "none was made"
          }`,
        );
      const now = (f: string) => {
          const at = join(p.dir, f);
          return existsSync(at) ? readFileSync(at, "utf8") : "";
        },
        moved = Object.keys(to.files).filter((f) => now(f) !== to.files[f]),
        files = Object.fromEntries(Object.keys(to.files).map((f) => [f, now(f)]));
      return edit(() => [{ op: "back", to: to.op === "render" ? to.head : to.id - 1, files }]).then(
        (s) => {
          for (const f of moved) writeFileSync(join(p.dir, f), to.files[f]);
          return `${s}${moved.length ? `\n    ${moved.join(", ")} as it was` : ""}\n    raea back ${p.head()} returns to how it was before this`;
        },
      );
    },
  ],
  note: [
    "note [TIME TEXT] [--on rN] [--box x,y,w,h] [--in F=V]  say something about a moment of a video, and what it's about; or list what's been said",
    0,
    async ({ p, args, v, by, text, one }) => {
      if (!args.length) return notes(p, text, one()) || "no notes";
      if (args.length < 2) throw new Refused("raea note 0:14 TEXT");
      const box = v.box?.split(",").map(Number) as Box | undefined;
      if (box && (box.length !== 4 || box.some((n) => !(n >= 0 && n <= 1))))
        throw new Refused(
          "--box is left, top, width, height, each a share of the picture: 0.1,0.7,0.8,0.15",
        );
      const r = await note(p, by, moment(args[0]), args.slice(1).join(" "), {
        on: v.on && number(v.on.replace(/^r/, "")),
        box,
        for: v.in && factorsOf(v.in),
      });
      return `${r.id}  noted${r.on ? ` on r${r.on}` : " on the cut as it is"}${r.kept ? `, as it looked: notes/${r.id}-before.jpg` : ""}`;
    },
  ],
  answer: [
    "answer N TEXT [--like REF]             say what was done about note N; --like, if an earlier note said the same",
    2,
    async ({ p, args, v, edit, text }) => {
      const id = number(args[0]);
      if (!entry(p.log(), "note", id)) throw new Refused(`there's no note ${id}`);
      const known = examples(p, () => text).list;
      if (v.like && !known.some((e) => e.ref === v.like) && !/\/\d+$/.test(v.like))
        throw new Refused(`"${v.like}" isn't an earlier note, as raea brief names them`);
      return (
        await edit(() => [
          {
            op: "answer",
            note: id,
            text: args.slice(1).join(" "),
            ...(v.like && { like: v.like }),
          },
        ])
      ).split("\n")[0];
    },
  ],
  approve: [
    "approve rN                             a person's yes to a video",
    1,
    async ({ p, args, by, edit }) => {
      const id = number(args[0].replace(/^r/, ""));
      if (by.by !== "person") throw new Refused("only a person approves: --person NAME");
      if (!entry(p.log(), "render", id)) throw new Refused(`there's no video ${args[0]}`);
      return (await edit(() => [{ op: "approve", on: id }])).split("\n")[0];
    },
  ],
  brief: [
    "brief                                  the job, the notes to answer, and what people said of work like it",
    0,
    ({ p, text, one }) => {
      const { brief, about, factors } = job(p),
        open = notes(p, text, one(), true),
        { list, missed } = examples(p, talk),
        part = (name: string, s: string) => (s ? [`## ${name}\n${s}`] : []);
      return (
        [
          ...part("The client", about),
          ...part("The job", [named(factors), brief].filter(Boolean).join("\n")),
          ...part("Notes to answer", open),
          ...part(
            "What people said before",
            list
              .slice(0, 5)
              .map(
                (e) =>
                  `"${e.text}" (${[`${e.who}, ${e.ref}`, named(e.for), e.times > 1 && `said ${e.times} times`, e.approved && "then approved"].filter(Boolean).join("; ")})\n  ${e.did.join("; ")}${e.pictures.length ? `\n  ${e.pictures.join("  ")}` : ""}`,
              )
              .join("\n"),
          ),
          ...missed.map((m) => `(not read: ${m})`),
        ].join("\n\n") ||
        "write what this job is in brief.md; a client.md in the folder above lets its projects learn from each other"
      );
    },
  ],
  check: [
    "check [SCENE.tsx] [--in F=V]           what's wrong, before drawing anything",
    0,
    () => "",
  ],
};
export const COMMANDS: Record<string, string> = Object.fromEntries(
  Object.entries(LIST).map(([k, [usage]]) => [k, usage]),
);
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' ]/gu, "")
    .trim();
const within = (v: any, cut: Cut) =>
  !v.in ? {} : isPick(v.in) ? { pick: pick(v.in, cut).id } : { for: factorsOf(v.in) };
function notes(p: Project, text: (e: Edit) => string, factors: Factors, open = false) {
  const log = p.log(),
    on = standing(log);
  return log
    .filter((e): e is Entry<"note"> => e.op === "note" && on.has(e.id))
    .flatMap((n) => {
      const done = answers(log, n.id, on),
        r = n.on && entry(log, "render", n.on),
        now = where(p.cut(r ? r.for : factors), n);
      if (open && done.length) return [];
      const moved =
          now === undefined
            ? ", which has since been cut"
            : now !== n.shown
              ? `, now ${clock(now)}`
              : "",
        picture = join("notes", `${n.id}-before.jpg`);
      return [
        [
          `${`${n.id}`.padStart(4)} ${n.who} at ${clock(n.shown)}${r ? ` of r${r.id}${named(r.for) && ` (${named(r.for)})`}` : ""}${moved}: "${n.text}"${existsSync(join(p.dir, picture)) ? `  ${picture}` : ""}`,
          ...done.map((e) => `       ${e.id} ${text(e)}`),
          ...(done.length ? [] : ["       not answered yet"]),
        ].join("\n"),
      ];
    })
    .join("\n");
}

export async function command(name: string, args: string[], v: any): Promise<string> {
  const here = find(process.cwd());
  if (!here && !["add", "brief"].includes(name))
    throw new Refused("there's no project here yet: raea add FILE starts one");
  const [usage, needs, run] = LIST[name];
  if (args.length < needs) throw new Refused(`raea ${usage.replace(/ {2,}.*/, "")}`);
  const p = open(here ?? resolve("raea.db")),
    text = talk(p),
    whose = v.person ?? process.env.RAEA_PERSON;
  try {
    const by: By = {
      by: whose ? "person" : "agent",
      who: whose ?? process.env.RAEA_AGENT ?? "agent",
      why: v.why,
      ...(v.note !== undefined && { note: number(v.note) }),
    };
    const edit = async (make: (cut: Cut, log: Edit[]) => Op[]) => {
      const was = lengths(p),
        { ids, failed } = await p.edit(by, make),
        log = p.log(),
        auto = log.filter((e) => e.id > ids.at(-1)! && e.by === "automation");
      return [
        ...ids.map((id) => `${id}  ${text(log.find((e) => e.id === id)!)}`),
        ...(auto.length
          ? [`    and ${auto.length} by ${[...new Set(auto.map((e) => e.who))].join(", ")}`]
          : []),
        `    ${was} -> ${lengths(p)}`,
        ...failed.map((f) => `    ${f.name} failed, and what it did before was kept: ${f.error}`),
      ].join("\n");
    };
    return await run({ p, args, v, by, text, edit, one: () => p.videos(factorsOf(v.in))[0] });
  } finally {
    p.close();
  }
}

/** What a scene is given of the project. */
export function loaded(p: Project, factors: Factors = {}) {
  const cut = p.cut(factors),
    rows = p.rows(),
    sources = p.spoken(),
    text = talk(p),
    log = p.log();
  p.still = true;
  const files = new Map(
    rows.map((r) => [
      r.id,
      {
        path: p.file(r.id),
        width: r.width,
        height: r.height,
        ...p.seen(r.id),
        level: sources.get(r.id)!.level,
      },
    ]),
  );
  const pointed = (of: string) => {
    const k = of.match(/^p(\d+)$/),
      on = of.match(/^(\d+)-$/);
    if (k) {
      if (!cut.picks.some((q) => q.id === +k[1])) throw new Refused(`there's no pick ${of}`);
      return { pick: +k[1], spans: [], text: "" };
    }
    const spans = p.ranges(on ? on[1] : of),
      ws = spans.flatMap((r) =>
        r.words ? sources.get(r.source)!.words.slice(r.words[0], r.words[1] + 1) : [],
      );
    return {
      spans,
      ids: ws.length ? ws.map((w) => w.id) : undefined,
      on: !!on,
      text: ws.map((w) => w.text).join(" "),
    };
  };
  const gone = (of: string) => {
    const n = pointed(of),
      live = standing(log),
      e = n.pick
        ? log.findLast((x) => live.has(x.id) && x.op === "drop" && x.pick === n.pick)
        : log.findLast(
            (x) =>
              live.has(x.id) &&
              x.op === "remove" &&
              n.spans.some((r) => x.source === r.source && x.from < r.to && x.to > r.from),
          );
    return `<During of="${of}">${n.text ? ` ("${n.text}")` : ""} has nothing to follow: ${e ? `edit ${e.id} by ${e.who} was "${text(e)}"${e.why ? ` (${e.why})` : ""}` : "it isn't in the cut"}. Tie it to something else, or make it optional`;
  };
  return { cut, files, factors: { ...job(p).factors, ...factors }, named: pointed, gone };
}
