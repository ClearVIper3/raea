import { useRef, useState } from "react"
import { ListFilter, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Space } from "./live"
import { newest, type Project } from "./model"
import { IconButton, Logo } from "./parts"
import type { Flow } from "./start"

/** What a space is narrowed to. The same choice sorts the projects, whose turn it is and what happened. */
export type Pick = { q: string; on: string[] }
export const none: Pick = { q: "", on: [] }
export type Chip = { id: string; name: string; logo?: string; hit: (p: Project) => boolean }
const STATUS = [["review", "To review"], ["changes", "Needs changes"], ["changing", "Being changed"], ["approved", "Approved"]] as const
/** Only the filters that would leave something in, and some of it out. */
export const chipsFor = (projects: Project[], flows: Flow[], spaces: Space[] = []): Chip[][] => {
  const some = (l: Chip[]) => l.filter(c => { const n = projects.filter(c.hit).length; return n > 0 && n < projects.length })
  return [some(spaces.map(s => ({ id: "c:" + s.id, name: s.name, logo: s.logo, hit: p => p.space === s.id }))), some(STATUS.map(([id, name]) => ({ id: "s:" + id, name, hit: p => newest(p).some(c => c.status === id) }))), some(flows.map(f => ({ id: "f:" + f.id, name: f.name, hit: p => p.flow === f.id })))].filter(g => g.length)
}
export const says = (q: string, ...t: (string | undefined)[]) => { const s = t.join(" ").toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => s.includes(w)) }
/** One of each kind of filter that is on, and every word of the search. */
export const passes = (p: Project, pick: Pick, chips: Chip[][], ...more: (string | undefined)[]) => chips.every(g => { const on = g.filter(c => pick.on.includes(c.id)); return !on.length || on.some(c => c.hit(p)) }) && says(pick.q, p.name, ...more)

/** Two buttons. Each opens where it stands: one into a search, the other into the filters. */
export function Sift({ pick, chips, onPick }: { pick: Pick; chips: Chip[][]; onPick: (p: Pick) => void }) {
  const [look, setLook] = useState(false), [open, setOpen] = useState(false), box = useRef<HTMLInputElement>(null), any = pick.on.length > 0
  const toggle = (id: string) => onPick({ ...pick, on: pick.on.includes(id) ? pick.on.filter(x => x !== id) : [...pick.on, id] }), close = () => { setLook(false); onPick({ ...pick, q: "" }) }
  const chip = (c: Chip) => { const on = pick.on.includes(c.id); return <button key={c.id} type="button" aria-pressed={on} onClick={() => toggle(c.id)} className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring max-md:h-9", on ? "bg-foreground text-background" : "bg-muted hover:bg-foreground/10")}>{c.logo !== undefined && <Logo src={c.logo} name={c.name} className="-ml-1 size-4.5 rounded" />}{c.name}{on && !open && <X className="-mr-1 size-3.5" />}</button> }
  /* what is on stays in view when the filters close, so nothing is ever hidden without saying so */
  return <div className="flex min-w-0 flex-1 items-center gap-1 max-md:flex-wrap">
    {look ? <label className="flex h-9 w-56 shrink-0 items-center gap-2 rounded-lg bg-muted pl-2 focus-within:ring-3 focus-within:ring-ring/50"><Search aria-hidden className="size-4 shrink-0 text-muted-foreground" /><input ref={box} autoFocus aria-label="Search here" autoComplete="off" value={pick.q} onChange={e => onPick({ ...pick, q: e.target.value })} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); close() } }} onBlur={() => { if (!pick.q) setLook(false) }} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /><Button size="icon-sm" variant="ghost" aria-label="Close search" onPointerDown={e => e.preventDefault()} onClick={close}><X /></Button></label>
      : <IconButton name="Search here" className="shrink-0 text-muted-foreground" onClick={() => setLook(true)}><Search /></IconButton>}
    {chips.length > 0 && <IconButton name={open ? "Close filters" : "Filter"} aria-expanded={open} variant={open ? "secondary" : "ghost"} className={cn("shrink-0", !open && "text-muted-foreground")} onClick={() => setOpen(!open)}><ListFilter /></IconButton>}
    {(open || any) && <div className="quiet flex min-w-0 items-center gap-1 overflow-x-auto">{open ? chips.map((g, i) => <span key={i} className="flex shrink-0 gap-1 not-first:ml-3">{g.map(chip)}</span>) : chips.flat().filter(c => pick.on.includes(c.id)).map(chip)}</div>}
  </div>
}
