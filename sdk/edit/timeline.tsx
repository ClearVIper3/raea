// The cut in a scene, and what's tied to it. Things are tied to words, stretches of a source or picks, and where those
// are in the finished video is asked of the cut each time: nobody writes it down.
import { For } from "solid-js";
import { Part, useFrame } from "../index";
import { world, type VideoProps } from "../scene";
import { type Cut as Worked, RATE, sourceAt } from "./cut";

export type Loaded = { cut: Worked; files: Map<number, { path: string; level: Int8Array; width: number }>; /** what a string like "212-240" names */ named: (of: string) => { source: number; from: number; to: number; ids?: number[]; text: string } | { pick: number }; gone: (of: string) => string };
export const project = (): Loaded => { const p = (globalThis as any).raea?.project; if (!p) throw new Error("this needs a project with footage in it: raea add FILE"); return p; };
const frame = (samples: number) => Math.ceil((samples * world.fps) / RATE - 1e-6);
/** How many frames the cut takes. */
export const cutFrames = (fps: number) => Math.ceil((project().cut.length * fps) / RATE - 1e-6);

export type Held = Pick<VideoProps, "position" | "zoom" | "origin">;
export type Now = { pick: number; source: number; /** in the source's own time */ seconds: number; /** how many times this pick has been cut into by now */ jump: number };
/** The footage and its sound, as cut. `hold` says how each moment is framed. */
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
      <For each={pictures}>{(p) => {
        const file = files.get(p.source)!, inside = p.from + (p.first * RATE) / world.fps - p.start, jump = cut.parts.filter((q) => q.pick === p.pick && q.start < p.start).length;
        const held = () => props.hold?.({ pick: p.pick, source: p.source, seconds: (inside + ((at() - p.first) * RATE) / world.fps) / RATE, jump }) ?? {};
        return <Part from={p.first} frames={p.frames}><video src={file.path} start={inside / RATE} volume={0} position={held().position} zoom={held().zoom} origin={held().origin} style={props.style} /></Part>;
      }}</For>
    </>
  );
}

export type Shown = { from: number; frames: number; text: string };
/** When something is on, in frames, once for every time it is: "212" or "212-240" for words, "s2:1.5-4" for seconds of a
 *  source, "p7" for a pick. */
export function when(of: string): Shown[] {
  const { cut, named } = project(), n = named(of), out: { from: number; to: number; text: string }[] = [];
  if ("ids" in n && n.ids) {
    const ids = new Set(n.ids); let was = -2;
    cut.words.filter((w) => w.heard >= 0.5).forEach((w, i) => { if (!ids.has(w.id)) return; const last = out.at(-1); if (last && was === i - 1 && !last.text.split(" ").includes(`\0${w.id}`)) { last.to = w.to; last.text += ` ${w.text}`; } else out.push({ from: w.from, to: w.to, text: w.text }); was = i; });
  } else for (const p of cut.parts) {
    const a = "pick" in n ? (p.pick === n.pick ? p.from : 1) : p.source === n.source ? Math.max(p.from, n.from) : 1, b = "pick" in n ? (p.pick === n.pick ? p.to : 0) : p.source === n.source ? Math.min(p.to, n.to) : 0; if (b <= a) continue;
    const from = p.start + a - p.from, to = p.start + b - p.from, last = out.at(-1); if (last && last.to === from) last.to = to; else out.push({ from, to, text: of });
  }
  return out.map(({ from, to, text }) => ({ from: frame(from), frames: Math.max(1, frame(to) - frame(from)), text }));
}
/** There for as long as something is on, with its own clock, `lead` seconds early and `hold` seconds after. If what it's
 *  tied to has been cut the render stops and says so, unless it's `optional`. */
export function During(props: { of: string; lead?: number; hold?: number; optional?: boolean; children: any }) {
  const shown = when(props.of), last = cutFrames(world.fps); world.ties.push({ of: props.of, shown, lost: !shown.length && !props.optional ? project().gone(props.of) : undefined });
  return <For each={shown}>{(s) => { const from = Math.max(0, s.from - Math.round((props.lead ?? 0) * world.fps)), to = Math.min(Math.max(last, s.from + s.frames), s.from + s.frames + Math.round((props.hold ?? 0) * world.fps)); return <Part from={from} frames={to - from}>{props.children}</Part>; }}</For>;
}

export type Line = { text: string; words: { id: number; text: string; from: number; to: number }[]; pick: number; /** where it starts, in its source's own time */ source: number; seconds: number; frames: number };
/** What's said, a line at a time: a new one after a pause, a full stop, a comma once there's enough to read, a cut to somewhere else, or `words` words. */
export function Captions(props: { words?: number; pause?: number; hold?: number; of?: string; children: (line: Line) => any }) {
  const { cut } = project(), rate = world.fps / RATE, only = props.of ? when(props.of) : undefined, lines: (Line & { from: number; to: number })[] = [];
  let was: (typeof cut.words)[number] | undefined;
  for (const w of cut.words) {
    if (w.heard < 0.5) continue; const from = frame(w.from), to = Math.max(from + 1, frame(w.to)); if (only && !only.some((o) => from >= o.from && from < o.from + o.frames)) continue;
    const last = lines.at(-1);
    if (!last || !was || was.pick !== w.pick || last.words.length >= (props.words ?? 5) || (w.from - was.to) / RATE > (props.pause ?? 0.4) || /[.!?…]["”']?$/.test(was.text) || (last.words.length > 2 && /[,;:]$/.test(was.text))) lines.push({ text: w.text, words: [{ id: w.id, text: w.text, from: 0, to: to - from }], pick: w.pick, source: w.source, seconds: sourceAt(cut, w.from)!.at / RATE, frames: 0, from, to });
    else { last.words.push({ id: w.id, text: w.text, from: from - last.from, to: to - last.from }); last.text += ` ${w.text}`; last.to = to; }
    was = w;
  }
  lines.forEach((l, i) => { l.frames = Math.max(1, Math.min(lines[i + 1]?.from ?? Infinity, l.to + Math.round((props.hold ?? 0.25) * world.fps), Math.ceil(cut.length * rate)) - l.from); });
  return <For each={lines}>{(l) => <Part from={l.from} frames={l.frames}>{props.children(l)}</Part>}</For>;
}

/** How loud the footage is at this frame, 0 to 1. */
export function useLoudness() {
  const f = useFrame(), { cut, files } = project();
  return () => { const here = sourceAt(cut, Math.round((world.frame * RATE) / world.fps)); f(); if (!here) return 0; const { level } = files.get(here.part.source)!, i = Math.floor(here.at / 240); let sum = 0, n = 0; for (let k = i - 3; k <= i + 3; k++) if (level[k] !== undefined) { sum += level[k]; n++; } return n ? Math.min(Math.max((sum / n + 55) / 45, 0), 1) : 0; };
}
