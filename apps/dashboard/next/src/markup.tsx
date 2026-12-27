import { useState } from "react"
import { ArrowUp, MoveUpRight, PenLine, Square, Undo2 } from "lucide-react"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { cn } from "@/lib/utils"
import { Pic } from "./cat"
import type { Face, Ink } from "./model"
import { IconButton } from "./parts"

/* a mark is kept as raea cloud keeps it, 0 to 1 across and down, and drawn in the picture's own shape */
type P = [number, number]
const TOOLS = [["rect", "Box", Square], ["arrow", "Arrow", MoveUpRight], ["pen", "Pen", PenLine]] as const
export const YELLOW = "#ffd60a"
const f = (n: number) => n.toFixed(1), keep = (n: number) => +n.toFixed(4)
const path = (m: Ink, W: number, H: number) => {
  const l: P[] = []; for (let i = 0; i + 1 < m.p.length; i += 2) l.push([m.p[i] * W, m.p[i + 1] * H]); if (!l.length) return ""
  const [a, b] = [l[0], l.at(-1)!]
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.5 && l.length < 6) return `M${f(a[0] - 3)} ${f(a[1])}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`
  if (m.k === "pen") return "M" + l.map(p => p.map(f).join(" ")).join("L")
  if (m.k === "rect") return `M${f(a[0])} ${f(a[1])}H${f(b[0])}V${f(b[1])}H${f(a[0])}Z`
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]), tip = (o: number) => `${f(b[0] - 6 * Math.cos(t + o))} ${f(b[1] - 6 * Math.sin(t + o))}`
  return `M${a.map(f).join(" ")}L${b.map(f).join(" ")}M${tip(.5)}L${b.map(f).join(" ")}L${tip(-.5)}`
}
const box = (r: number): P => r >= 1 ? [100 * r, 100] : [100, 100 / r]
const Lines = ({ l, r, thin }: { l: Ink[]; r: number; thin?: boolean }) => <g fill="none" strokeLinecap="round" strokeLinejoin="round">{l.map((m, i) => <path key={"b" + i} d={path(m, ...box(r))} stroke="#000" strokeOpacity={.5} strokeWidth={thin ? 3.5 : 6} vectorEffect="non-scaling-stroke" />)}{l.map((m, i) => <path key={i} d={path(m, ...box(r))} stroke={m.c} strokeWidth={thin ? 2 : 3.5} vectorEffect="non-scaling-stroke" />)}</g>

/** The marks of a comment, shown where they were made. */
export const Marks = ({ ink, r, thin }: { ink: Ink[]; /** the picture's width over its height */ r: number; /** on a small picture */ thin?: boolean }) => ink.length ? <svg viewBox={`0 0 ${box(r).join(" ")}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full"><Lines l={ink} r={r} thin={thin} /></svg> : null

/** Marking the picture: click for a spot, drag for a shape, and say it right there. */
export function Markup({ to, me, r, onSend }: { to: string; me: Face; r: number; onSend: (text: string, ink: Ink[]) => void }) {
  const [tool, setTool] = useState<Ink["k"]>("rect"), [ink, setInk] = useState<Ink[]>([]), [now, setNow] = useState<number[]>([]), [say, setSay] = useState("")
  const at = (e: React.PointerEvent): P => { const b = e.currentTarget.getBoundingClientRect(); return [keep(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width))), keep(Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)))] }
  const mark = (p: number[]): Ink => ({ k: tool, c: YELLOW, p: tool === "pen" ? p : [p[0], p[1], p.at(-2)!, p.at(-1)!] })
  const last = ink.at(-1), low = last ? Math.max(...last.p.filter((_, i) => i % 2)) : 1, under = low < .74
  return <>
    <svg viewBox={`0 0 ${box(r).join(" ")}`} preserveAspectRatio="none" className="absolute inset-0 size-full cursor-crosshair touch-none" aria-label="Mark the picture" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setNow(at(e)) }} onPointerMove={e => { if (now.length) { const p = at(e); setNow(l => [...l, ...p]) } }}
      onPointerUp={() => { if (now.length) setInk(l => [...l, mark(now)]); setNow([]); document.getElementById("mark-say")?.focus() }}><Lines l={[...ink, ...(now.length ? [mark(now)] : [])]} r={r} /></svg>
    <div role="toolbar" aria-label="Markup" className="absolute top-3 left-1/2 flex -translate-x-1/2 gap-0.5 rounded-xl bg-popover p-1 text-popover-foreground shadow-lg">{TOOLS.map(([id, name, Icon]) => <IconButton key={id} name={name} aria-pressed={tool === id} variant={tool === id ? "default" : "ghost"} onClick={() => setTool(id)}><Icon /></IconButton>)}<IconButton name="Undo" disabled={!ink.length} onClick={() => setInk(l => l.slice(0, -1))}><Undo2 /></IconButton></div>
    <form className={cn("absolute inset-x-3", now.length > 0 && "pointer-events-none opacity-0")} style={ink.length && under ? { top: `calc(${low * 100}% + 14px)` } : { bottom: 12 }} onSubmit={e => { e.preventDefault(); if (say.trim() || ink.length) onSend(say.trim(), ink) }}>
      <InputGroup className="border-transparent bg-popover! opacity-100! shadow-lg"><InputGroupAddon className="pl-1.5!"><Pic f={me} className="size-7" /></InputGroupAddon><InputGroupInput id="mark-say" autoFocus autoComplete="off" aria-label="Comment" placeholder={to} value={say} onChange={e => setSay(e.target.value)} /><InputGroupAddon align="inline-end" className="pr-0"><InputGroupButton type="submit" size="icon-sm" aria-label="Send comment" title="Send comment" disabled={!say.trim() && !ink.length} className="mr-0!"><ArrowUp className="size-[18px]" /></InputGroupButton></InputGroupAddon></InputGroup></form>
  </>
}
