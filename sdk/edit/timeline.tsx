// The cut in a scene, and what's tied to it. Things are tied to words, stretches of a source or picks, and where those
// are in the finished video is asked of the cut each time: nobody writes it down.
import { For } from "solid-js";
import { Part, useFrame } from "../index";
import { world, type VideoProps } from "../scene";
import { type Cut as Worked, RATE, sourceAt } from "./cut";
import { type Box, type Person, subject } from "./look";

export type Loaded = { cut: Worked; files: Map<number, { path: string; level: Int8Array; width: number; height: number; people: Person[] }>; /** what a string like "212-240" names */ named: (of: string) => { pick?: number; spans: { source: number; from: number; to: number }[]; ids?: number[]; on?: boolean; text: string }; gone: (of: string) => string };
export const project = (): Loaded => { const p = (globalThis as any).raea?.project; if (!p) throw new Error("this needs a project with footage in it: raea add FILE"); return p; };
const frame = (samples: number) => Math.ceil((samples * world.fps) / RATE - 1e-6);
/** How many frames the cut takes. */
export const cutFrames = (fps: number) => Math.ceil((project().cut.length * fps) / RATE - 1e-6);

export type Held = Pick<VideoProps, "position" | "zoom" | "origin">;
export type Now = { pick: number; source: number; /** in the source's own time */ seconds: number; /** how many times this pick has been cut into by now */ jump: number };
/** How to hold a stretch so whoever it's about is in it: in the middle, their eyes a third of the way down, as far as the
 *  footage reaches. A zoom goes in on them. */
function about(who: Box | undefined, [w, h]: [number, number], [W, H]: [number, number]): Held {
  if (!who) return {}; const k = Math.max(W / w, H / h), within = (n: number) => Math.min(Math.max(n, 0), 1), spare = (at: number, all: number, box: number, want: number) => (all * k - box > 1 ? within((at * all * k - box * want) / (all * k - box)) : 0.5);
  const x = spare(who.x, w, W, 0.5), y = spare(who.y, h, H, 0.36); return { position: [x, y], origin: [within((who.x * w * k - x * (w * k - W)) / W), within((who.y * h * k - y * (h * k - H)) / H)] };
}
/** The footage and its sound, as cut. It's framed on whoever is talking; what `hold` gives for a moment goes over that. */
export function Cut(props: { hold?: (now: Now) => Held; volume?: number; style?: VideoProps["style"] }) {
  const { cut, files } = project(), at = useFrame(), end = (p: { start: number; from: number; to: number }) => p.start + p.to - p.from;
  const pictures = cut.parts.map((p) => ({ ...p, first: frame(p.start), frames: frame(end(p)) - frame(p.start) })).filter((p) => p.frames > 0 && files.get(p.source)!.width);
  // where one part carries straight on from another there's no cut to hear
  const heard = cut.parts.reduce<{ source: number; from: number; to: number; start: number; pick: number }[]>((l, p) => { const last = l.at(-1); if (last && last.source === p.source && last.to === p.from) last.to = p.to; else l.push({ ...p }); return l; }, []);
  return (
    <>
      <For each={heard}>{(p) => {
        const pick = cut.picks.find((k) => k.id === p.pick)!, first = Math.floor((p.start * world.fps) / RATE);
        return <Part from={first} frames={Math.ceil((end(p) * world.fps) / RATE) - first}><sound voice volume={props.volume} src={files.get(p.source)!.path} stretch={{ at: p.start, from: p.from, to: p.to, whole: [Math.min(pick.from, p.from), Math.max(pick.to, p.to)] }} /></Part>;
      }}</For>
      <For each={pictures}>{(p, i) => {
        const file = files.get(p.source)!, inside = p.from + (p.first * RATE) / world.fps - p.start, jump = cut.parts.filter((q) => q.pick === p.pick && q.start < p.start).length;
        const size: [number, number] = [Number(props.style?.width ?? world.W), Number(props.style?.height ?? world.H)], own = about(subject(file.people, p.from, p.to), [file.width, file.height], size);
        const held = (): Held => ({ ...own, ...props.hold?.({ pick: p.pick, source: p.source, seconds: (inside + ((at() - p.first) * RATE) / world.fps) / RATE, jump }) });
        return <Part from={p.first} frames={i() === pictures.length - 1 ? Infinity : p.frames}><video src={file.path} start={inside / RATE} volume={0} position={held().position} zoom={held().zoom} origin={held().origin} style={props.style} /></Part>;
      }}</For>
    </>
  );
}

export type Shown = { from: number; frames: number; text: string };
/** When something is on, in frames, once for every time it is: "212" or "212-240" for words, "212-" from a word to the end
 *  of its pick, "s2:1.5-4" for seconds of a source, "p7" for a pick. */
export function when(of: string): Shown[] {
  const { cut, named } = project(), n = named(of), out: { from: number; to: number; text: string }[] = [], end = (pick: number) => { const p = cut.parts.findLast((q) => q.pick === pick)!; return p.start + p.to - p.from; };
  if (n.ids) {
    const ids = new Set(n.ids); let was = -2;
    cut.words.filter((w) => w.heard >= 0.5).forEach((w, i) => { if (!ids.has(w.id)) return; const last = out.at(-1), to = n.on ? end(w.pick) : w.to; if (last && was === i - 1) { last.to = to; last.text += ` ${w.text}`; } else out.push({ from: w.from, to, text: w.text }); was = i; });
  } else for (const p of cut.parts) for (const r of n.pick ? [p.pick === n.pick ? p : undefined] : n.spans.filter((s) => s.source === p.source)) {
    if (!r) continue; const a = Math.max(p.from, r.from), b = Math.min(p.to, r.to); if (b <= a) continue;
    const from = p.start + a - p.from, to = p.start + b - p.from, last = out.at(-1); if (last && last.to === from) last.to = to; else out.push({ from, to, text: of });
  }
  return out.map(({ from, to, text }) => ({ from: frame(from), frames: Math.max(1, frame(to) - frame(from)), text }));
}
/** There for as long as something is on, with its own clock, `lead` seconds early and `hold` seconds after; one
 *  that lasts to the end of the cut lasts to the end of the film. If what it's
 *  tied to has been cut the render stops and says so, unless it's `optional`. */
export function During(props: { of: string; lead?: number; hold?: number; optional?: boolean; children: any }) {
  const shown = when(props.of), last = cutFrames(world.fps); world.ties.push({ of: props.of, shown, lost: !shown.length && !props.optional ? project().gone(props.of) : undefined });
  return <For each={shown}>{(s) => { const from = Math.max(0, s.from - Math.round((props.lead ?? 0) * world.fps)), end = s.from + s.frames, to = end >= last ? Infinity : end + Math.round((props.hold ?? 0) * world.fps); return <Part from={from} frames={to - from}>{props.children}</Part>; }}</For>;
}

export type Line = { text: string; words: { id: number; text: string; from: number; to: number }[]; pick: number; /** where it starts, in its source's own time */ source: number; seconds: number; frames: number };
/** What's said, a line at a time: a new one after a pause, a full stop, or a cut to somewhere else, and otherwise of up to
 *  `words` words, shared out so none is left alone. A line stays `hold` seconds after, but never into the next shot. */
export function Captions(props: { words?: number; pause?: number; hold?: number; of?: string; children: (line: Line) => any }) {
  const { cut } = project(), only = props.of ? when(props.of) : undefined, most = Math.max(1, props.words ?? 5), ends = (w: { text: string }, by: RegExp) => by.test(w.text);
  const words = cut.words.filter((w) => w.heard >= 0.5).map((w) => ({ ...w, first: frame(w.from), last: Math.max(frame(w.from) + 1, frame(w.to)) })).filter((w) => !only || only.some((o) => w.first >= o.from && w.first < o.from + o.frames)), groups: (typeof words)[] = [];
  words.forEach((w, i) => { const was = words[i - 1]; if (!was || was.pick !== w.pick || (w.from - was.to) / RATE > (props.pause ?? 0.4) || ends(was, /[.!?…]["”']?$/)) groups.push([w]); else groups.at(-1)!.push(w); });
  const lines = groups.flatMap((g) => { const at: (typeof words)[] = [[]]; g.forEach((w, i) => { at.at(-1)!.push(w); if (at.at(-1)!.length > 2 && ends(w, /[,;:]$/) && g.length - i > 2) at.push([]); }); return at.flatMap((l) => { const n = Math.ceil(l.length / most); return Array.from({ length: n }, (_, k) => l.slice(Math.round((k * l.length) / n), Math.round(((k + 1) * l.length) / n))); }); });
  const shown = lines.map((l, i) => {
    const from = l[0].first, shot = cut.parts.findLast((p) => p.pick === l[0].pick)!, to = Math.min(lines[i + 1]?.[0].first ?? Infinity, l.at(-1)!.last + Math.round((props.hold ?? 0.25) * world.fps), frame(shot.start + shot.to - shot.from));
    return { text: l.map((w) => w.text).join(" "), words: l.map((w) => ({ id: w.id, text: w.text, from: w.first - from, to: w.last - from })), pick: l[0].pick, source: l[0].source, seconds: sourceAt(cut, l[0].from)!.at / RATE, from, frames: Math.max(1, to - from) };
  });
  return <For each={shown}>{(l) => <Part from={l.from} frames={l.frames}>{props.children(l)}</Part>}</For>;
}

/** How loud the footage is at this frame, 0 to 1. */
export function useLoudness() {
  const f = useFrame(), { cut, files } = project();
  return () => { const here = sourceAt(cut, Math.round((world.frame * RATE) / world.fps)); f(); if (!here) return 0; const { level } = files.get(here.part.source)!, i = Math.floor(here.at / 240); let sum = 0, n = 0; for (let k = i - 3; k <= i + 3; k++) if (level[k] !== undefined) { sum += level[k]; n++; } return n ? Math.min(Math.max((sum / n + 55) / 45, 0), 1) : 0; };
}
