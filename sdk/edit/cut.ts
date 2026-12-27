// The cut, worked out: sources and the log of edits in, a timeline out. Nothing here is stored or read from anywhere, so
// the same log always gives the same cut. Every time is a whole number of samples, 48,000 a second, in its source's own time.
export const RATE = 48000;
export type Who = "person" | "agent" | "automation";
export type Word = { id: number; source: number; from: number; to: number; text: string };
export type Source = { id: number; length: number; /** loudness every 5 ms, in dB */ level: Int8Array; words: Word[] };
type Range = { source: number; from: number; to: number };
/** What an edit does. A pick is a stretch of a source put in the cut, named by the edit that put it there. */
export type Op =
  | ({ op: "keep"; after?: number } & Range)
  | { op: "split"; pick: number; at: number }
  | { op: "move"; pick: number; after: number }
  | { op: "drop"; pick: number }
  | ({ op: "remove" | "restore"; pick?: number } & Range)
  | { op: "say"; word: number; text?: string; from?: number; to?: number }
  | { op: "use"; name: string; options: Record<string, unknown> }
  | { op: "stop"; name: string }
  | { op: "undo"; edit: number }
  | { op: "back"; to: number }
  | { op: "note"; text: string; source?: number; at?: number; shown: number }
  | { op: "answer"; note: number; text: string }
  | { op: "version"; name: string; files: Record<string, string> };
export type Edit = Op & { id: number; by: Who; who: string; why?: string; note?: number; /** the first edit of the command that made it, if it made several */ with?: number };
export type Pick = Range & { id: number; gone: boolean; parent?: number; born: number };
/** A stretch that plays without a break: `start` is where it is in the finished video. */
export type Part = Range & { pick: number; start: number };
export type Said = { id: number; text: string; pick: number; source: number; from: number; to: number; heard: number };
export type Cut = { picks: Pick[]; parts: Part[]; length: number; words: Said[]; uses: { name: string; options: Record<string, unknown>; edit: number }[] };

/** Which edits count: an undone one doesn't, nor does anything between a `back` and the point it went back to, but for
 *  notes: what someone said was still said. */
export function standing(log: Edit[]): Set<number> {
  const off = new Set<number>(), on = new Set<number>(); let floor = Infinity;
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]; if (off.has(e.id)) continue;
    if (e.id > floor) { if (e.op === "note") on.add(e.id); continue; }
    floor = Infinity; on.add(e.id);
    if (e.op === "undo") off.add(e.edit); else if (e.op === "back") floor = e.to;
  }
  return on;
}

const order = (picks: Pick[], id: number) => picks.findIndex((p) => p.id === id);
/** Whether an edit that named a pick means this one too: the pick itself, or one split off it since. */
function covers(picks: Pick[], pick: Pick, named: number, edit: number) {
  for (let p: Pick | undefined = pick; p; p = picks[order(picks, p.parent ?? -1)]) { if (p.id === named) return true; if (p.born < edit) return false; }
  return false;
}
/** A list of stretches in order, with one more taken in or taken out. */
export function join(list: [number, number][], [a, b]: [number, number]): [number, number][] {
  const out: [number, number][] = [];
  for (const [x, y] of list) if (y < a || x > b) out.push([x, y]); else { a = Math.min(a, x); b = Math.max(b, y); }
  out.push([a, b]); return out.sort((p, q) => p[0] - q[0]);
}
export const take = (list: [number, number][], [a, b]: [number, number]) => list.flatMap(([x, y]): [number, number][] => (y <= a || x >= b ? [[x, y]] : ([[x, a], [b, y]] as [number, number][]).filter(([p, q]) => q > p)));

const firstAfter = (words: Word[], at: number) => { let lo = 0, hi = words.length; while (lo < hi) { const m = (lo + hi) >> 1; words[m].to <= at ? (lo = m + 1) : (hi = m); } return lo; };
/** What's left between two removals that nobody would hear as anything: under a thirtieth of a second, with no word in it. */
const CRUMB = RATE / 30;

/** The sources with what's been corrected in their words: what one says, and where it's said. */
export function spoken(sources: Map<number, Source>, log: Edit[], on = standing(log)): Map<number, Source> {
  const says = new Map<number, { text?: string; from?: number; to?: number }>(); for (const e of log) if (e.op === "say" && on.has(e.id)) says.set(e.word, { ...says.get(e.word), ...(e.text !== undefined && { text: e.text }), ...(e.to !== undefined && { from: e.from, to: e.to }) });
  if (!says.size) return sources;
  return new Map([...sources].map(([id, s]) => {
    if (!s.words.some((w) => says.has(w.id))) return [id, s];
    const words = s.words.map((w) => { const { text = w.text, from = w.from, to = w.to } = says.get(w.id) ?? {}; return { ...w, text, from, to }; }).sort((a, b) => a.from - b.from);
    // one put right pushes its neighbours aside
    for (let i = 1; i < words.length; i++) { const a = words[i - 1], b = words[i]; if (b.from >= a.to) continue; if (says.get(b.id)?.to !== undefined) a.to = Math.max(a.from + 1, b.from); b.from = Math.max(b.from, a.to); b.to = Math.max(b.to, b.from + 1); }
    return [id, { ...s, words: words.filter((w) => w.to <= s.length) }];
  }));
}

export function resolve(read: Map<number, Source>, log: Edit[], automations = Infinity): Cut {
  const on = standing(log), sources = spoken(read, log, on), picks: Pick[] = [], uses: Cut["uses"] = [];
  const place = (p: Pick, after?: number) => { const i = after === undefined ? picks.length : after === 0 ? 0 : order(picks, after) + 1; picks.splice(after && !i ? picks.length : i, 0, p); };
  for (const e of log) {
    const live = on.has(e.id);
    // one that was undone still holds its place, for whatever was put after it
    if (e.op === "keep") place({ id: e.id, source: e.source, from: e.from, to: e.to, gone: !live, born: e.id }, e.after);
    else if (e.op === "split") {
      const p = picks[order(picks, e.pick)], can = live && p && e.at > p.from && e.at < p.to;
      if (p) { place({ id: e.id, source: p.source, from: can ? e.at : p.to, to: p.to, gone: !can || p.gone, parent: p.id, born: e.id }, p.id); if (can) p.to = e.at; }
    } else if (!live) continue;
    else if (e.op === "drop") { const p = picks[order(picks, e.pick)]; if (p) p.gone = true; }
    else if (e.op === "move") { const i = order(picks, e.pick); if (i >= 0 && e.after !== e.pick) { const [p] = picks.splice(i, 1); place(p, e.after); } }
    else if (e.op === "use") { const i = uses.findIndex((u) => u.name === e.name), u = { name: e.name, options: e.options, edit: e.id }; if (i < 0) uses.push(u); else uses[i] = u; }
    else if (e.op === "stop") { const i = uses.findIndex((u) => u.name === e.name); if (i >= 0) uses.splice(i, 1); }
  }
  // automations first, in the order they were turned on, so whatever a person or an agent says goes over them
  const rank = new Map(uses.slice(0, automations).map((u, i) => [u.name, i]));
  const trims = log.filter((e): e is Edit & { op: "remove" | "restore" } => (e.op === "remove" || e.op === "restore") && on.has(e.id) && (e.by !== "automation" || rank.has(e.who)));
  trims.sort((a, b) => (a.by === "automation" ? rank.get(a.who)! : Infinity) - (b.by === "automation" ? rank.get(b.who)! : Infinity) || a.id - b.id);
  const parts: Part[] = [], words: Said[] = []; let at = 0;
  for (const p of picks) {
    if (p.gone) continue;
    const { words: all } = sources.get(p.source)!; let out: [number, number][] = [];
    for (const e of trims) if (e.source === p.source && e.to > p.from && e.from < p.to && (e.pick === undefined || covers(picks, p, e.pick, e.id))) out = e.op === "remove" ? join(out, [e.from, e.to]) : take(out, [e.from, e.to]);
    let kept: [number, number][] = [[p.from, p.to]]; for (const o of out) kept = take(kept, o);
    if (out.length) kept = kept.filter(([a, b]) => { if (b - a >= CRUMB) return true; const w = all[firstAfter(all, a)]; return !!w && Math.min(w.to, b) - Math.max(w.from, a) >= (w.to - w.from) / 2; });
    const said = new Map<number, Said>();
    for (const [from, to] of kept) {
      parts.push({ pick: p.id, source: p.source, from, to, start: at });
      for (let i = firstAfter(all, from); i < all.length && all[i].from < to; i++) {
        const w = all[i], a = Math.max(w.from, from), b = Math.min(w.to, to), was = said.get(w.id);
        if (was) { was.heard += (b - a) / (w.to - w.from); was.to = at + b - from; }
        else said.set(w.id, { id: w.id, text: w.text, pick: p.id, source: p.source, from: at + a - from, to: at + b - from, heard: (b - a) / (w.to - w.from) });
      }
      at += to - from;
    }
    words.push(...said.values());
  }
  return { picks, parts, length: at, words, uses };
}

/** What plays at a moment of the finished video, and where that is in its source. */
export function sourceAt(cut: Cut, at: number): { part: Part; at: number } | undefined {
  let lo = 0, hi = cut.parts.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1, p = cut.parts[m]; if (at < p.start) hi = m - 1; else if (at >= p.start + p.to - p.from) lo = m + 1; else return { part: p, at: p.from + at - p.start }; }
}
/** Everywhere a moment of a source is in the finished video. */
export const finishedAt = (cut: Cut, source: number, at: number) => cut.parts.filter((p) => p.source === source && at >= p.from && at < p.to).map((p) => p.start + at - p.from);

const HOP = RATE / 200;
/** The quietest moment between two, so a cut lands where it's least heard. */
function quiet(s: Source, a: number, b: number) {
  let best = a, low = Infinity;
  for (let i = Math.ceil(a / HOP); i <= Math.floor(b / HOP); i++) { const l = (s.level[i - 1] ?? -99) + (s.level[i] ?? -99); if (l < low) { low = l; best = i * HOP; } }
  return Math.round(Math.min(Math.max(best, a), b));
}
const ms = (n: number) => (n * RATE) / 1000;
/** Where to cut to have these words and no others: into the pause on each side, a little way. */
export function around(s: Source, first: number, last: number): Range {
  const a = s.words[first], b = s.words[last], half = (w?: Word) => w && (w.from + w.to) / 2, before = s.words[first - 1]?.to ?? 0, after = s.words[last + 1]?.from ?? s.length;
  const from = a.from - before > ms(20) ? quiet(s, Math.max(before, a.from - ms(120)), a.from - ms(5)) : quiet(s, Math.max(half(s.words[first - 1]) ?? 0, a.from - ms(20)), a.from + ms(10));
  const to = after - b.to > ms(20) ? quiet(s, b.to + ms(10), Math.min(after, b.to + ms(160))) : quiet(s, b.to - ms(10), Math.min(half(s.words[last + 1]) ?? s.length, b.to + ms(20)));
  // never past the word itself, however short it is
  const start = Math.max(0, Math.min(from, a.from + ms(10), b.to - 1)); return { source: s.id, from: start, to: Math.min(s.length, Math.max(to, start + 1)) };
}
/** Where to cut to lose these words: the pause that was before them is the one that stays. */
export function without(s: Source, first: number, last: number): Range {
  const near = around(s, first, last), next = s.words[last + 1]?.from ?? s.length, before = s.words[first].from - (s.words[first - 1]?.to ?? 0);
  // with no pause before, some of the one after stays, so the words on either side don't run together
  const leave = before > ms(80) ? ms(20) : ms(80);
  return { ...near, to: next - s.words[last].to > leave + ms(20) ? Math.round(next - leave) : near.to };
}
