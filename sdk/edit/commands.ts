// The commands that work on a project: raea add, words, keep, remove and the rest. What they print is for whoever typed them.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { around, type Cut, type Edit, type Op, RATE, sourceAt, standing, without } from "./cut.ts";
import { type By, find, open, type Project, Refused } from "./project.ts";

export const clock = (samples: number) => { const s = Math.floor(samples / (RATE / 100) + 1e-6) / 100; return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`; };
/** "0:14.5" or "14.5", in samples. */
export function moment(t: string) { const m = `${t}`.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); if (!m) throw new Refused(`"${t}" isn't a time like 0:14.5`); return Math.round((+(m[1] ?? 0) * 60 + +m[2]) * RATE); }
const clip = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s), said = (cut: Cut, pick: number) => cut.words.filter((w) => w.pick === pick && w.heard >= 0.5).map((w) => w.text).join(" ");

export function says(e: Edit, names: Map<number, string>, word: (source: number, from: number, to: number) => string): string {
  const span = (r: { source: number; from: number; to: number }) => { const t = word(r.source, r.from, r.to); return `${t ? `"${clip(t, 50)}" ` : ""}s${r.source}:${(r.from / RATE).toFixed(2)}-${(r.to / RATE).toFixed(2)}`; };
  switch (e.op) {
    case "keep": return `keep p${e.id} ${span(e)}${e.after !== undefined ? ` after ${e.after ? `p${e.after}` : "the start"}` : ""}`;
    case "remove": case "restore": return `${e.op} ${span(e)}${e.pick ? ` in p${e.pick}` : ""}`;
    case "split": return `split p${e.pick} at ${(e.at / RATE).toFixed(2)}, making p${e.id}`;
    case "move": return `move p${e.pick} to ${e.after ? `after p${e.after}` : "the start"}`;
    case "drop": return `drop p${e.pick}`; case "undo": return `undo ${e.edit}`; case "back": return `back to ${e.to}`;
    case "say": return `word ${e.word} is${e.text === undefined ? "" : ` "${e.text}"`}${e.to === undefined ? "" : ` at ${(e.from! / RATE).toFixed(2)}-${(e.to / RATE).toFixed(2)}`}`; case "use": return `turn on ${e.name}${Object.keys(e.options).length ? ` ${JSON.stringify(e.options)}` : ""}`; case "stop": return `turn off ${e.name}`;
    case "note": return `note "${e.text}" at ${clock(e.shown)}`; case "answer": return `answer note ${e.note}: ${e.text}`; case "version": return `version "${e.name}"`;
  }
}
function talk(p: Project) {
  const names = new Map(p.rows().map((r) => [r.id, r.name])), sources = p.spoken();
  return (e: Edit) => says(e, names, (s, a, b) => sources.get(s)?.words.filter((w) => w.from < b && w.to > a && Math.min(w.to, b) - Math.max(w.from, a) > (w.to - w.from) / 2).map((w) => w.text).join(" ") ?? "");
}

/** Every command here, with how it's used. */
export const COMMANDS: Record<string, string> = {
  add: "add FILE... [--words FILE.json]        read footage into the project",
  words: "words [sN|IDS]                         what's said, who says it (A, B), with the numbers edits use; for IDS, each word's times",
  seen: "seen [sN] [NAME]                       what's in the footage and when: people, things, writing, places, sounds",
  cut: "cut                                    the cut as it is, pick by pick",
  keep: "keep IDS [--after pN|start]            put words (212-240) or seconds (s2:1.5-4) in the cut",
  remove: "remove IDS [--in pN]                   take them out",
  restore: "restore IDS                            put back what was taken out",
  move: "move pN --after pN|start               put a pick somewhere else",
  split: "split pN --at WORD|SECONDS             make two picks of one, before a word or at a second of the source",
  drop: "drop pN                                take a pick out",
  fix: "fix WORD [TEXT] [--at 1.5-1.9]         correct what a word says, or where in its source it's said; or fix 63-65 --at 3.9-4.8,5.1-5.2,5.2-5.7",
  use: "use NAME [--set key=value]...          turn on an automation: pauses, fillers, repeats, or automations/NAME.ts",
  stop: "stop NAME                              turn it off, with all it did",
  rerun: "rerun                                  run the automations again after changing one",
  undo: "undo [N]                               undo an edit: the last, or number N",
  log: "log                                    every edit, who made it and why",
  why: "why TIME                               what plays at a moment, and the edits that made it so",
  note: "note TIME TEXT                         say something about a moment",
  notes: "notes                                  what's been said, where it is now, and what was done",
  answer: "answer N TEXT                          say what was done about note N",
  version: "version NAME [SCENE.tsx]               keep the cut and the scene as they are now, over an older NAME",
  back: "back NAME                              go back to a version",
  check: "check [SCENE.tsx]                      what's wrong, before drawing anything",
};

export async function command(name: string, args: string[], v: any, scene: (file: string) => Promise<string[]>): Promise<string> {
  const here = find(process.cwd()); if (!here && name !== "add") throw new Refused("there's no project here yet: raea add FILE starts one");
  const p = open(here ?? resolve("raea.db")); try { return await act(p, name, args, v, scene); } finally { p.close(); }
}
async function act(p: Project, name: string, args: string[], v: any, scene: (file: string) => Promise<string[]>): Promise<string> {
  const need = (n: number) => { if (args.length < n) throw new Refused(`raea ${COMMANDS[name].replace(/ {2,}.*/, "")}`); }, whose = v.person ?? process.env.RAEA_PERSON, text = talk(p);
  const by: By = { by: whose ? "person" : "agent", who: whose ?? process.env.RAEA_AGENT ?? "agent", why: v.why, ...(v.note !== undefined && { note: number(v.note) }) };
  const pick = (s: string | undefined, cut: Cut) => { const id = /^p\d+$/.test(s ?? "") ? +s!.slice(1) : NaN, k = cut.picks.find((q) => q.id === id); if (!k) throw new Refused(`${s ? `"${s}" isn't a pick in the cut` : "which pick?"}: raea cut lists them, as p7`); if (k.gone) throw new Refused(`p${id} isn't in the cut any more`); return id; };
  const after = (cut: Cut) => (v.after === undefined ? undefined : v.after === "start" ? 0 : pick(v.after, cut));
  const edit = async (make: (cut: Cut, log: Edit[]) => Op[]) => {
    const { ids, before, after, failed } = await p.edit(by, make), log = p.log(), auto = log.filter((e) => e.id > ids.at(-1)! && e.by === "automation");
    return [...ids.map((id) => `${id}  ${text(log.find((e) => e.id === id)!)}`), ...(auto.length ? [`    and ${auto.length} by ${[...new Set(auto.map((e) => e.who))].join(", ")}`] : []), `    ${clock(before.length)} -> ${clock(after.length)}`, ...failed.map((f) => `    ${f.name} failed, and what it did before was kept: ${f.error}`)].join("\n");
  };
  switch (name) {
    case "add": { need(1); const out: string[] = []; for (const f of args) { const r = await p.add(f, { words: v.words }); out.push(`s${r.id}  ${f} ${r.how}: ${r.seconds.toFixed(2)} s, ${r.transcribed ? `${r.words} words${r.voices > 1 ? ` by ${r.voices} people` : ""}${r.fixed.length ? ` (these had times that can't be right, now fixed: ${[...new Set(r.fixed)].slice(0, 6).join(", ")}${r.fixed.length > 6 ? ` and ${r.fixed.length - 6} more` : ""})` : ""}` : r.hears ? `no words (${r.deaf}): raea add it again, set GROQ_API_KEY for Groq to hear it, or put a transcript at ${f.replace(/\.[^.]+$/, ".words.json")}` : "no sound"}${r.shots ? `, already cut in ${r.shots} places` : ""}${r.blind ? `, but not looked at, so it isn't framed on anyone: ${r.blind}. raea add it again` : r.people ? "" : ", no one seen"}${r.deaf && r.transcribed ? `, but not listened to for whose voice it is or for sounds: ${r.deaf}. raea add it again` : ""}`); } return out.join("\n"); }
    case "words": {
      if (args[0] && !/^s\d+$/.test(args[0])) {
        const all = p.spoken(); return p.ranges(args.join(",")).flatMap((r) => all.get(r.source)!.words.filter((w, i) => (r.words ? i >= r.words[0] && i <= r.words[1] : w.to > r.from && w.from < r.to)).map((w) => `${`${w.id}`.padStart(5)}  s${w.source}:${(w.from / RATE).toFixed(2)}-${(w.to / RATE).toFixed(2)}  ${w.text}`)).join("\n") || "nothing is said there";
      }
      const cut = p.cut(), used = new Set(cut.words.filter((w) => w.heard >= 0.5).map((w) => w.id)), out: string[] = [], only = args[0] && number(args[0].replace(/^s/, ""));
      const spoken = p.spoken(); if (only && !spoken.has(only)) throw new Refused(`there's no source s${only}`);
      for (const r of p.rows()) { if (only && r.id !== only) continue; const s = spoken.get(r.id)!; out.push(`s${r.id} ${r.name}, ${(r.length / RATE).toFixed(1)} s${s.words.length ? "" : ", no words"}`); let line: typeof s.words = []; const by = p.voice(r.id), many = new Set(s.words.map(by)).size > 1; const flush = () => { if (line.length) out.push(`  ${`${line[0].id}-${line.at(-1)!.id}`.padEnd(11)} ${(line[0].from / RATE).toFixed(2).padStart(7)}  ${many ? `${by(line[0]) ?? "?"}: ` : ""}${line.map((w) => (used.has(w.id) ? w.text : `(${w.text})`)).join(" ").replaceAll(") (", " ")}`); line = []; }; s.words.forEach((w, i) => { if (line.length && (w.from - s.words[i - 1].to > RATE * 0.6 || line.length >= 12 || by(w) !== by(s.words[i - 1]) || /[.?!]$/.test(s.words[i - 1].text))) flush(); line.push(w); }); flush(); }
      return `${out.join("\n")}\n(words in brackets aren't in the cut)`;
    }
    case "seen": {
      const one = /^s\d+$/.test(args[0] ?? "") ? number(args.shift()!.slice(1)) : undefined, want = args.join(" ").toLowerCase(), out: string[] = []; if (one && !p.rows().some((r) => r.id === one)) throw new Refused(`there's no source s${one}`);
      for (const r of p.rows()) {
        if (one && r.id !== one) continue; const s = p.seen(r.id), rows = new Map<number, { to: number; place: string; names: string[]; says: string[] }>(), lines: [number, number, string][] = s.sounds.map((h) => [h.from, h.to, `hears ${h.name}`]); if (s.blind) out.push(`s${r.id} wasn't looked at: ${s.blind}`); if (s.deaf) out.push(`s${r.id} wasn't listened to: ${s.deaf}`);
        for (const [kind, list] of [["place", s.places], ["names", s.things], ["says", s.writing]] as const) for (const t of list) { const row = rows.get(t.from) ?? { to: t.to, place: "", names: [], says: [] }; rows.set(t.from, row); if (kind === "place") row.place = t.name; else row[kind].push(kind === "says" ? t.name : (t as any).like ? `${t.name} (${(t as any).like})` : t.name); }
        for (const [from, row] of rows) {
          const at = s.people.filter((q) => q.at >= from && q.at < row.to), near = Math.max(0, ...[...new Set(at.map((q) => q.at))].map((t) => at.filter((q) => q.at === t && q.h > 0.4).length)), line = [row.place, ...(near ? [`${near} ${near === 1 ? "person" : "people"} near`] : []), ...new Set(row.names), ...(row.says.length ? [`says ${[...new Set(row.says)].map((t) => `"${t}"`).join(" ")}`] : [])].filter(Boolean).join("; ");
          lines.push([from, row.to, line]);
        }
        for (const [from, to, line] of lines.sort((a, b) => a[0] - b[0])) if (!want || line.toLowerCase().includes(want)) out.push(`s${r.id}:${(from / RATE).toFixed(1)}-${(to / RATE).toFixed(1)}`.padEnd(15) + line);
      }
      return out.join("\n") || (want ? `nothing like "${want}" was seen` : "nothing was seen");
    }
    case "cut": { const cut = p.cut(), out = cut.picks.filter((k) => !k.gone).map((k) => { const parts = cut.parts.filter((q) => q.pick === k.id), len = parts.reduce((n, q) => n + q.to - q.from, 0), at = parts[0]?.start, ws = cut.words.filter((w) => w.pick === k.id && w.heard >= 0.5); return `p${k.id}`.padEnd(6) + (parts.length ? `${clock(at)}  ${(len / RATE).toFixed(2).padStart(6)} s  s${k.source}${parts.length > 1 ? ` in ${parts.length} parts` : ""}  ${ws.length ? `${ws[0].id}-${ws.at(-1)!.id} ` : ""}${clip(said(cut, k.id))}` : "nothing of it is left"); }); return [...out, `${clock(cut.length)} in all${cut.uses.length ? `, with ${cut.uses.map((u) => u.name).join(", ")}` : ""}`].join("\n"); }
    case "keep": need(1); return edit((cut) => { let at = after(cut); const first = p.head() + 1; return p.ranges(args.join(",")).map(({ words: _, ...r }, i) => { const o: Op = { op: "keep", ...r, ...(at !== undefined && { after: at }) }; if (at !== undefined) at = first + i; return o; }); });
    case "remove": need(1); return edit((cut) => { const one = v.in ? pick(v.in, cut) : undefined; return p.ranges(args.join(","), without).map(({ words: _, ...r }) => ({ op: "remove", ...r, ...(one && { pick: one }) })); });
    case "restore": need(1); return edit(() => p.ranges(args.join(","), around).map(({ words: _, ...r }) => ({ op: "restore", ...r })));
    case "move": need(1); if (v.after === undefined) throw new Refused("where to? --after pN or --after start"); return edit((cut) => [{ op: "move", pick: pick(args[0], cut), after: after(cut)! }]);
    case "split": need(1); if (!v.at) throw new Refused("where? --at WORD, or --at SECONDS of the source, as 12.5"); return edit((cut) => { const id = pick(args[0], cut), k = cut.picks.find((q) => q.id === id)!, at = /^\d+$/.test(v.at) ? p.ranges(v.at)[0] : { source: k.source, from: Math.round(+v.at * RATE) }; if (at.source !== k.source || !(at.from > k.from && at.from < k.to)) throw new Refused(`that isn't inside p${id}, which is s${k.source}:${(k.from / RATE).toFixed(2)}-${(k.to / RATE).toFixed(2)}`); return [{ op: "split", pick: id, at: at.from }]; });
    case "drop": need(1); return edit((cut) => [{ op: "drop", pick: pick(args[0], cut) }]);
    case "fix": {
      need(1); const text = args.slice(1).join(" "), [r, more] = p.ranges(args[0]); if (!r.words || more) throw new Refused("which word? raea fix 212, or 212-214 in one source"); const { words } = p.spoken().get(r.source)!, [a, b] = r.words, mine = words.slice(a, b + 1);
      if (!text && !v.at) throw new Refused("to what? raea fix 212 Text, or --at 1.5-1.9"); if (text && a !== b) throw new Refused("one word's text at a time");
      const times = v.at?.split(",").map((t: string) => { const m = t.trim().match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/); if (!m || +m[2] <= +m[1]) throw new Refused(`"${t}" isn't a stretch like 1.5-1.9`); return [Math.round(+m[1] * RATE), Math.round(+m[2] * RATE)]; }); if (times && times.length !== mine.length) throw new Refused(`${mine.length} words need ${mine.length} stretches: this is ${times.length}`);
      const said = (w: { id: number; text: string; from: number; to: number }) => `"${w.text}" (${w.id}), at ${(w.from / RATE).toFixed(2)}-${(w.to / RATE).toFixed(2)}`, before = words[a - 1], next = words[b + 1];
      if (times) { times.forEach((t: number[], i: number) => { if (i && t[0] < times[i - 1][1]) throw new Refused("those run into each other"); }); if (before && times[0][0] <= before.from) throw new Refused(`that starts before ${said(before)}: fix them together`); if (next && times.at(-1)[1] >= next.to) throw new Refused(`that runs past ${said(next)}: fix them together`); if (times.at(-1)[1] > p.sources().get(r.source)!.length) throw new Refused("that's past the end of the file"); }
      return edit(() => mine.map((w, i) => ({ op: "say", word: w.id, ...(text && { text }), ...(times && { from: times[i][0], to: times[i][1] }) })));
    }
    case "use": { need(1); const options = Object.fromEntries([v.set ?? []].flat().map((s: string) => { const [k, ...r] = s.split("="), x = r.join("="); return [k, x !== "" && Number.isFinite(+x) ? +x : x]; })); return edit(() => [{ op: "use", name: args[0], options }]); }
    case "stop": need(1); return edit((cut) => { if (!cut.uses.some((u) => u.name === args[0])) throw new Refused(`${args[0]} isn't on`); return [{ op: "stop", name: args[0] }]; });
    case "rerun": { const { changed, ran } = await p.rerun(); return [`${changed} edits changed`, ...ran.filter((r) => r.error).map((r) => `${r.name} failed, and what it did before was kept: ${r.error}`)].join("\n"); }
    case "undo": return edit((_, log) => p.undoing(log, args[0] ? number(args[0]) : undefined));
    case "log": { const log = p.log(), on = standing(log); return log.map((e) => `${`${e.id}`.padStart(4)} ${on.has(e.id) ? " " : "x"} ${e.who.padEnd(9)} ${text(e)}${e.why ? `  (${e.why})` : ""}${e.note ? `  [note ${e.note}]` : ""}`).join("\n") || "no edits yet"; }
    case "why": {
      need(1); const at = moment(args[0]), w = p.why(at); if (!w) throw new Refused(`the cut is ${clock(p.cut().length)} long, so nothing of it plays at ${args[0]}: that's the scene's own`);
      const names = new Map(p.rows().map((r) => [r.id, r.name])); return [`${clock(at)} is s${w.part.source} (${names.get(w.part.source)}) at ${(w.at / RATE).toFixed(2)} s, in p${w.part.pick}${w.word ? `, on "${w.word.text}" (${w.word.id})` : ", between words"}`, ...w.edits.map((e) => `  ${`${e.id}`.padStart(4)} ${e.who.padEnd(9)} ${text(e)}${e.why ? `  (${e.why})` : ""}${e.note ? `  [note ${e.note}]` : ""}`)].join("\n");
    }
    case "note": need(2); return edit((cut) => { const at = moment(args[0]), here = sourceAt(cut, at); return [{ op: "note", text: args.slice(1).join(" "), shown: at, ...(here && { source: here.part.source, at: here.at }) }]; }).then((s) => s.split("\n")[0]);
    case "notes": { const log = p.log(), on = standing(log), cut = p.cut(); return log.filter((e): e is Edit & { op: "note" } => e.op === "note" && on.has(e.id)).map((n) => { const now = p.where(cut, n), done = log.filter((e) => e.note === n.id && on.has(e.id)), said = log.findLast((e): e is Edit & { op: "answer" } => e.op === "answer" && e.note === n.id && on.has(e.id)); return [`${`${n.id}`.padStart(4)} ${n.who} at ${clock(n.shown)}${n.source === undefined ? " (after the cut)" : now === undefined ? ", which has since been cut" : now !== n.shown ? `, now ${clock(now)}` : ""}: "${n.text}"`, ...done.map((e) => `       ${e.id} ${text(e)}`), said ? `       answered: ${said.text}` : "       not answered yet"].join("\n"); }).join("\n") || "no notes"; }
    case "answer": need(2); return edit((_, log) => { const id = number(args[0]), on = standing(log); if (!log.some((e) => e.id === id && e.op === "note" && on.has(id))) throw new Refused(`there's no note ${id}`); return [{ op: "answer", note: id, text: args.slice(1).join(" ") }]; }).then((s) => s.split("\n")[0]);
    case "version": { need(1); const files = args[1] ? p.kept(await scene(args[1])) : {}; return edit(() => [{ op: "version", name: args[0], files }]).then((s) => `${s.split("\n")[0]}${args[1] ? `, with ${Object.keys(files).join(", ")}` : ", the cut only: name the scene to keep it too"}`); }
    case "back": {
      need(1); const log = p.log(), on = standing(log), to = log.findLast((e): e is Edit & { op: "version" } => e.op === "version" && e.name === args[0] && on.has(e.id)); if (!to) throw new Refused(`there's no version "${args[0]}": ${log.filter((e) => e.op === "version").map((e: any) => `"${e.name}"`).join(", ") || "none was kept"}`);
      // nothing that isn't kept is written over
      const now = Object.keys(to.files).filter((f) => existsSync(join(p.dir, f)) && readFileSync(join(p.dir, f), "utf8") !== to.files[f]), kept = (f: string) => log.some((e) => e.op === "version" && e.files[f] === readFileSync(join(p.dir, f), "utf8")), loose = now.filter((f) => !kept(f));
      if (loose.length) throw new Refused(`${loose.join(", ")} has changes no version has kept: raea version NAME ${relative(process.cwd(), join(p.dir, Object.keys(to.files)[0]))} first`);
      const moved = log.some((e) => e.id > to.id && on.has(e.id) && !["note", "answer", "version"].includes(e.op)), out = moved ? await edit(() => [{ op: "back", to: to.id }]) : "the cut is already as it was"; for (const f of now) writeFileSync(join(p.dir, f), to.files[f]);
      return `${out}${now.length ? `\n    ${now.join(", ")} as it was` : ""}`;
    }
  }
  throw new Refused(`there's no command ${name}`);
}
function number(s: string) { if (!/^\d+$/.test(`${s}`)) throw new Refused(`"${s}" isn't a number`); return +s; }

/** What a scene is given of the project. */
export function loaded(p: Project) {
  const cut = p.cut(), rows = p.rows(), sources = p.spoken(), text = talk(p), log = p.log(); p.still = true;
  const files = new Map(rows.map((r) => [r.id, { path: p.file(r.id), width: r.width, height: r.height, people: p.seen(r.id).people, level: sources.get(r.id)!.level }]));
  const named = (of: string) => { const k = of.match(/^p(\d+)$/), on = of.match(/^(\d+)-$/); if (k) { if (!cut.picks.some((q) => q.id === +k[1])) throw new Refused(`there's no pick ${of}`); return { pick: +k[1], spans: [], text: "" }; } const spans = p.ranges(on ? on[1] : of), ws = spans.flatMap((r) => (r.words ? sources.get(r.source)!.words.slice(r.words[0], r.words[1] + 1) : [])); return { spans, ids: ws.length ? ws.map((w) => w.id) : undefined, on: !!on, text: ws.map((w) => w.text).join(" ") }; };
  const gone = (of: string) => { const n = named(of), live = standing(log), e = n.pick ? log.findLast((x) => live.has(x.id) && x.op === "drop" && x.pick === n.pick) : log.findLast((x) => live.has(x.id) && x.op === "remove" && n.spans.some((r) => x.source === r.source && x.from < r.to && x.to > r.from)); return `<During of="${of}">${n.text ? ` ("${n.text}")` : ""} has nothing to follow: ${e ? `edit ${e.id} by ${e.who} was "${text(e)}"${e.why ? ` (${e.why})` : ""}` : "it isn't in the cut"}. Tie it to something else, or make it optional`; };
  return { cut, files, named, gone };
}
