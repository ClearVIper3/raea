import { useEffect, useState } from "react"
import { ArrowLeft, CalendarDays, Check, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { and, dueOf, list, newest, plan, same, tone, type Address, type Project, type Stage } from "./model"
import { days, short } from "./when"

const at5 = (d: Date) => new Date(d).setHours(17, 0, 0, 0)
const called = (p: Project, a: Address) => a.id ? and(list(a.id).map(id => p.cuts.find(c => c.id === id)?.name ?? "")) : Object.keys(a).map(k => and(list(a[k]).map(v => p.axes[k]?.values.find(x => x.id === v)?.name ?? ""))).join(", ")
/** What a date covers, in the matrix's own words */
export const covers = (p: Project, s: Stage) => !s.ons.length ? plan(p).length > 1 ? "The rest" : "Everything" : and([...s.ons.map(a => called(p, a)), ...(s.rest ? ["the rest"] : [])])
/** Red is late, amber is today or tomorrow. A finished one is never either. */
export const press = (due: number, done: boolean) => done ? undefined : days(due) < 0 ? "bad" : days(due) < 2 ? "soon" : undefined
const ink = (h?: string) => h === "bad" ? "text-(--bad-ink)" : h === "soon" ? "text-(--soon-ink)" : ""

/** what to change: each group, and its date or none */
export type Put = [on: Address, due?: number][]
type Row = { key: string; name: string; due?: number; stage?: Stage; done?: boolean; put: (t?: number) => Put }
const EVERY: Address = { "*": "all" }
const rowsOf = (p: Project): Row[] => {
  /* before there is anything to watch, the only date is the whole project's */
  if (!newest(p).length) return [{ key: "all", name: "Everything", due: p.due, put: due => [[EVERY, due]] }]
  const l = plan(p).map((s): Row => ({ key: "s" + s.due, name: covers(p, s), due: s.due, stage: s, done: s.cuts.every(c => c.status === "approved"), put: due => [...s.ons, ...(s.rest ? [EVERY] : [])].map(on => [on, due]) }))
  return newest(p).some(c => dueOf(p, c) === undefined) ? [...l, { key: "all", name: l.length ? "The rest" : "Everything", put: due => [[EVERY, due]] }] : l
}

/** A project's due dates, in its header. It says what is due next; everything else about dates is behind it, because they are mostly set once. */
export function DueDates({ p, ask, scope, whole, onPut, onPeek, onPick }: { p: Project; /** opened from a menu, on the date of one thing */ ask?: { on: Address; name: string }; /** a group that is picked in the matrix, to give a date of its own */ scope?: Address; whole?: string; onPut: (l: Put) => void; onPeek?: (s?: Stage) => void; onPick?: (s: Stage) => void }) {
  type Pick = { name: string; due?: number; put: (t?: number) => Put }
  const rows = rowsOf(p), begun = newest(p).length > 0, axes = Object.keys(p.axes).filter(k => !p.axes[k].version), parts = begun && axes.length > 0
  const [open, setOpen] = useState(false), [day, setDay] = useState<Pick>(), [adding, setAdding] = useState(false), [on, setOn] = useState<Record<string, string[]>>({}), k0 = Object.keys(on)[0]
  const next = rows.find(r => r.due && !r.done), hot = next && press(next.due!, false), only = !parts && rows.length === 1 ? rows[0] : undefined, at = day ?? only
  const reset = () => { setDay(undefined); setAdding(false); setOn({}); onPeek?.() }, save = (l: Put) => { onPut(l); reset(); if (only) setOpen(false) }
  useEffect(() => { if (!ask) return; const t = setTimeout(() => { setOpen(true); setDay({ name: ask.name, due: ask.on["*"] ? p.due : p.phases?.find(x => same(x.on, ask.on))?.due, put: due => [[ask.on, due]] }) }, 120); return () => clearTimeout(t) }, [ask])
  const flip = (k: string, v: string) => setOn(k !== k0 ? { [k]: [v] } : on[k].includes(v) ? on[k].length > 1 ? { [k]: on[k].filter(x => x !== v) } : {} : { [k]: [...on[k], v] })
  const add = (t: number): Put => on[k0].map(v => [{ [k0]: v }, t])
  const head = (name: string) => <h3 className="flex min-h-8 items-center gap-1 font-semibold">{!only && <Button size="icon-sm" variant="ghost" aria-label="Back to all dates" className="-ml-1.5" onClick={reset}><ArrowLeft /></Button>}<span className="min-w-0 truncate">{name}</span></h3>
  const when = next && (days(next.due!) === 0 || days(next.due!) === 1 ? short(next.due!).toLowerCase() : short(next.due!))
  return <Popover open={open} onOpenChange={o => { setOpen(o); reset() }}><PopoverTrigger asChild><Button variant="ghost" aria-label={next ? `${next.name} due ${when}. All due dates` : "Due dates"} title="Due dates" className={cn("shrink-0 px-2.5", ink(hot))}><CalendarDays />{next && <span className="flex min-w-0 max-sm:hidden">{rows.length > 1 && <span className="max-w-32 truncate">{next.name}</span>}<span className="whitespace-pre">{rows.length > 1 ? " due " : "Due "}{when}</span></span>}</Button></PopoverTrigger>
    <PopoverContent align="end" className="flex w-80 flex-col gap-2 rounded-xl p-2.5">
      {at ? <>{head(at.name)}<Calendar mode="single" className="self-center p-0" selected={at.due ? new Date(at.due) : undefined} defaultMonth={at.due ? new Date(at.due) : undefined} onSelect={d => d && save(at.put(at5(d)))} />{at.due && <Button variant="ghost" onClick={() => save(at.put())}>{rows.length > 1 && at.name !== "The rest" ? "No date of its own" : "No date"}</Button>}</>
      : adding ? <>{head("What’s due on its own day?")}
        {axes.map(k => <div key={k} role="group" aria-label={p.axes[k].name} className={cn("flex flex-wrap gap-1.5", tone(p.axes, k), k0 && k !== k0 && "hidden")}>{p.axes[k].values.map(v => <button key={v.id} type="button" aria-pressed={!!on[k]?.includes(v.id)} onClick={() => flip(k, v.id)} className="tone h-8 rounded-lg px-2.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{v.name}</button>)}</div>)}
        {k0 && <Calendar mode="single" className="self-center p-0" onSelect={d => d && save(add(at5(d)))} />}</>
      : <><ul aria-label="Due dates" className="flex flex-col">{rows.map(r => { const n = r.stage?.cuts.length, ok = r.stage?.cuts.filter(c => c.status === "approved").length ?? 0, about = <><span className="min-w-0 truncate font-medium">{r.name}</span>{n && (r.done ? <Check aria-label="Approved" className="size-4 shrink-0 text-(--ok)" strokeWidth={2.6} /> : <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{ok}/{n}</span>)}</>
          return <li key={r.key} className="flex items-center gap-1">{r.stage && onPick ? <button type="button" data-stage title="Pick these videos" onPointerEnter={() => onPeek?.(r.stage)} onPointerLeave={() => onPeek?.()} onClick={() => { onPick(r.stage!); setOpen(false); reset() }} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">{about}</button> : <span className="flex h-9 min-w-0 flex-1 items-center gap-2 px-2">{about}</span>}
            <Button variant="ghost" aria-label={`${r.name}, ${r.due ? "due " + short(r.due) : "no date"}. Change it`} onClick={() => { onPeek?.(); setDay(r) }} className={cn("shrink-0 px-2", r.due ? ink(press(r.due, !!r.done)) : "text-muted-foreground")}>{r.due ? short(r.due) : "Add a date"}</Button></li> })}</ul>
        {parts && <Button variant="secondary" className="justify-start" onClick={() => scope ? setDay({ name: whole!, put: due => [[scope, due]] }) : setAdding(true)}><Plus /><span className="truncate">{scope ? `A date for ${whole}` : "A date for part of it"}</span></Button>}</>}
    </PopoverContent></Popover>
}
