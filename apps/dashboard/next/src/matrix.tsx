import { useMemo, type CSSProperties } from "react"
import { Check, ListFilter, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { arrange, dueOf, grouped, list, plan, same, tone, turn, within, type Address, type Axis, type Cut, type Note, type Project, type Value, type View } from "./model"
import { Pic } from "./cat"
import { Shot, Tip } from "./parts"
import { press } from "./phases"
import { named } from "./when"

type Props = { /** a client sees no dates of ours */ plain?: boolean; /** the date being pointed at: its videos stay lit */ peek?: string[]; project: Project; scope: Address; current: string; onView: (v: View) => void; onScope: (a: Address) => void; onCut: (id: string) => void; onEnter: (id: string) => void }
const everything = { "*": "all" }

const Faces = ({ notes, on, className }: { notes: Note[]; on: Address; className?: string }) => {
  const l = [...new Map(notes.filter(n => !n.done && !n.re && same(n.on, on)).map(n => [n.by.name, n.by])).values()].slice(0, 3)
  return l.length ? <span className={cn("absolute flex", className)}>{l.map(f => <Pic key={f.name} f={f} className="ring-2 ring-background not-first:-ml-1.5" />)}</span> : null
}

/** The one filter, for a project’s matrix and for what a client learned: turn a group on or off, or hide some of its values. */
export function Filter({ axes, view, start, onView }: { axes: Record<string, Pick<Axis, "name" | "values">>; view: View; start: View; onView: (v: View) => void }) {
  const shape = (v: View) => JSON.stringify([[...v.on].sort(), v.hide]), changed = shape(view) !== shape(start)
  const drop = (k: string) => { const { [k]: _, ...hide } = view.hide; return hide }
  const flip = (k: string) => onView(turn(view, k))
  const value = (k: string, id: string) => { const h = view.hide[k] ?? [], n = h.includes(id) ? h.filter(x => x !== id) : [...h, id]; if (n.length === axes[k].values.length) return flip(k); onView({ ...view, hide: n.length ? { ...view.hide, [k]: n } : drop(k) }) }
  return <Popover><Tip name="Filter"><PopoverTrigger asChild><Button size="icon" variant="secondary" aria-label="Filter" className="relative"><ListFilter />{changed && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-(--go) ring-2 ring-secondary" />}</Button></PopoverTrigger></Tip>
    <PopoverContent align="start" className="quiet max-h-(--radix-popover-content-available-height) w-80 gap-0 divide-y overflow-y-auto rounded-xl px-3 py-1">
      {Object.keys(axes).map(k => { const on = view.on.includes(k); return <div key={k} className={tone(axes, k)}>
        <label className="flex h-9 cursor-pointer items-center justify-between font-medium">{axes[k].name}<Switch checked={on} onCheckedChange={() => flip(k)} aria-label={axes[k].name} /></label>
        {on && <div className="flex flex-wrap gap-1.5 pb-3">{axes[k].values.map(v => { const off = view.hide[k]?.includes(v.id); return <button key={v.id} type="button" aria-pressed={!off} onClick={() => value(k, v.id)} className={cn("h-7 rounded-lg px-2.5 text-sm font-medium", off ? "text-muted-foreground line-through ring-1 ring-border ring-inset" : "bg-[color-mix(in_oklab,var(--t)_16%,var(--popover))] text-[color-mix(in_oklab,var(--t)_78%,var(--foreground))]")}>{v.name}</button> })}</div>}
      </div> })}
      {changed && <div className="py-2"><Button variant="secondary" className="w-full" onClick={() => onView(start)}>Reset</Button></div>}
    </PopoverContent></Popover>
}

export function Matrix({ project: p, plain, peek, scope, current, onView, onScope, onCut, onEnter }: Props) {
  const { all, column, cols, levels, rows, blocks, seen } = useMemo(() => arrange(p), [p.axes, p.cuts, p.view]), H = levels.length, picked = Object.keys(scope).length > 0, pics = !grouped(p.axes), byStatus = levels[0] === "status" && !column
  /* dates live in the project's header. Here one shows on a video only when it presses and others don't */
  const own = (k: string, on: Address) => (p.phases ?? []).find(x => x.on[k] !== undefined && Object.keys(x.on).every(y => on[y] !== undefined && list(x.on[y]).includes(String(on[y])))), stages = plan(p), hot = (c: Cut) => { const d = stages.length > 1 && c.status !== "approved" ? dueOf(p, c) : undefined; return d && press(d, false) }
  const pick = (a: Address) => onScope(same(a, scope) ? {} : a)
  const head = (k: string, v: Value, on: Address, area: string, col = false) => <button key={k + area} type="button" data-on={JSON.stringify(on)} title={!plain && own(k, on) ? `${v.name}, due ${named(own(k, on)!.due)}` : v.name} aria-pressed={same(on, scope)} onClick={() => pick(on)} style={{ gridArea: area }}
    className={cn("tone relative min-h-8 min-w-0 rounded-lg text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50", tone(p.axes, k), col ? "w-full px-0.5 text-center text-xs leading-tight xl:text-sm" : "px-2.5 text-left")}><span className={"block break-words"}>{v.name}</span><Faces notes={p.notes} on={on} className={col ? "-top-1.5 right-0" : "-top-1 right-0.5"} /></button>
  const side = levels.flatMap((k, l) => {
    const upTo = (r: number) => Object.fromEntries(levels.slice(0, l + 1).map(x => [x, rows[r][x]])), out = []
    for (let r = 0, n = 1; r < rows.length; r += n, n = 1) { while (rows[r + n] && same(upTo(r), upTo(r + n))) n++; out.push(head(k, all[k].values.find(v => v.id === rows[r][k])!, upTo(r), `${2 + r}/${l + 1}/${2 + r + n}/${l + 2}`)) }
    return out
  })
  return <div className="quiet -m-2 h-[calc(100%+16px)] overflow-auto p-2 max-lg:h-auto"><div className="grid min-h-full min-w-min gap-1.5" style={{ gridTemplateColumns: `repeat(${H},minmax(76px,auto)) repeat(${cols.length},minmax(${byStatus ? 200 : 62}px,1fr))`, gridTemplateRows: `auto repeat(${Math.max(1, rows.length)},minmax(40px,${pics ? "auto" : "1fr"}))`, alignContent: pics ? "start" : undefined } as CSSProperties}>
    <div className="flex items-end gap-1.5" style={{ gridArea: `1/1/2/${H + 1}` }}>{Object.keys(p.axes).length > 0 && <Filter axes={p.axes} view={p.view} start={{ on: Object.keys(p.axes).filter(k => !p.axes[k].version), hide: {} }} onView={onView} />}<button type="button" data-on={JSON.stringify(everything)} aria-pressed={same(scope, everything)} onClick={() => pick(everything)} className="tone relative flex h-8 flex-1 items-center gap-2 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Everything<span className="tabular-nums opacity-65">{seen.length}</span><Faces notes={p.notes} on={everything} className="-top-1.5 right-0.5" /></button></div>
    {column && cols.map((v, c) => <div key={v.id} className="flex min-w-0 flex-col justify-end gap-1.5" style={{ gridArea: `1/${H + 1 + c}` }}>{v.pic && <img src={v.pic} alt="" className="h-[clamp(56px,11vh,104px)] w-full rounded-lg" />}{head(column, v, { [column]: v.id }, "auto", true)}</div>)}
    {side}
    {blocks.map(b => <div key={b.row + "," + b.col} style={{ gridArea: `${2 + b.row}/${H + 1 + b.col}` }} className={cn("grid min-w-0 gap-1.5", pics ? "grid-cols-[repeat(auto-fill,148px)] max-lg:grid-cols-[repeat(auto-fill,minmax(120px,1fr))]" : b.cuts.length > 1 && "grid-cols-[repeat(auto-fit,minmax(44px,1fr))]")}>{b.cuts.map(c =>
      <button key={c.id} type="button" data-cut={c.id} title={c.name} aria-label={`${c.name}, ${all.status.values.find(v => v.id === c.status)!.name}$`} aria-current={c.id === current || undefined} onClick={() => onCut(c.id)} onDoubleClick={() => onEnter(c.id)}
        className={cn("relative grid min-h-8 min-w-0 place-items-center rounded-lg text-sm tabular-nums outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring", pics ? "aspect-[4/5]" : c.status === "approved" ? "bg-[color-mix(in_oklab,var(--ok)_24%,var(--background))] text-(--ok)" : c.status === "changes" ? "bg-foreground/20 text-foreground" : c.status === "changing" ? "changing"  : "bg-foreground/7 text-muted-foreground hover:bg-foreground/14",
          peek && !peek.includes(c.id) && "opacity-25", picked && within(c, scope) && "shadow-[inset_0_0_0_2px_var(--muted-foreground)]", c.id === current && "z-1 font-semibold text-foreground shadow-[0_0_0_2px_var(--background),0_0_0_5px_var(--foreground)]")}>
        {pics ? <><Shot cut={c} className={cn("absolute inset-0 size-full rounded-lg", c.status === "changing" && "opacity-40")} />{c.status === "approved" && <span className="absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-full bg-(--ok) text-background"><Check className="size-4" strokeWidth={3} /></span>}{c.status === "changes" && <span className="absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-full bg-foreground text-background"><Undo2 className="size-4" strokeWidth={2.6} /></span>}</> : c.status === "approved" ? <Check className="size-4" strokeWidth={2.6} /> : c.status === "changes" ? <Undo2 className="size-4" strokeWidth={2.4} /> : c.n}
        {!pics && !plain && hot(c) && <i data-hot={hot(c)} className={cn("absolute inset-x-2 bottom-1 h-[3px] rounded-full", hot(c) === "bad" ? "bg-(--bad)" : "bg-(--soon)")} />}<Faces notes={p.notes} on={{ id: c.id }} className="top-1 right-1" /></button>)}</div>)}
  </div></div>
}
