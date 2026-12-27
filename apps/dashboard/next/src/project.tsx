import { useEffect, useRef, useState } from "react"
import { Archive, ArchiveRestore, ArrowLeft, ArrowUp, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Copy, Download, Eye, EyeOff, Grid3x3, LayoutGrid, MessageSquare, PenLine, Pencil, Play, Reply, Square, Trash2, Undo2, X } from "lucide-react"
import { fetchUrl } from "/transport.js"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { allowed, allowedOn } from "./allowed"
import { at, Comment, Tags } from "./comment"
import { Decide, DecideButton, Things, Words } from "./decide"
import { Finish, MarkAs } from "./finish"
import type { Live, Space } from "./live"
import { Markup, Marks } from "./markup"
import { Matrix } from "./matrix"
import { RightClick, type Item, type MenuOf, type Said } from "./menu"
import { arrange, clock, dueOf, list, newest, plan, same, span, standing, STATUS, tagsOf, tone, turn, within, type Address, type Cut, type Face, type Ink, type Note, type Project as P, type Stage, type Status, type View, grouped, saidOf, versionName } from "./model"
import { askedOf } from "./wait"
import { Doing } from "./doing"
import { Share } from "./share"
import { IconButton, Logo, Player, type Part, type PlayerHandle } from "./parts"
import { covers, DueDates, type Put } from "./phases"
import { short } from "./when"

/** what a project page can do: the store's own acts (live.ts) */
export type Acts = Pick<Live, "mark" | "send" | "decide" | "accept" | "say" | "reword" | "settle" | "move" | "unsay" | "due" | "rename" | "stop" | "again" | "archive" | "link" | "relink" | "doing" | "tell">
type Props = { project: P; space: Space; me: Face; act: Acts; onView: (v: View) => void; first?: string; /** the comment to open on */ to?: { note?: string; every?: boolean }; /** a client on their review link: nothing of the team's */ guest?: boolean; /** a client's link that shows the work as it happens */ watch?: boolean; /** what a client's link has at the end of its header */ end?: React.ReactNode; onBack: () => void }
export const Project = (p: Props) => p.project.cuts.length ? <Cuts {...p} /> : <Started {...p} />

/** What can happen to a whole project, the same on its card and in its header. */
export const projectItems = (p: P, act: Pick<Acts, "stop" | "again" | "archive">, gone?: () => void): Item[] => {
  const s = standing(p).status
  return p.archived ? [{ name: "Put back", icon: <ArchiveRestore />, run: () => void act.archive(p.id, false) }] : [
    ...(p.halt ? [{ name: p.halt === "failed" ? "Try again" : "Carry on", icon: <Play />, run: () => void act.again(p.id) }] : s !== "approved" ? [{ name: "Stop", icon: <Square className="fill-current" />, danger: true, run: () => void act.stop(p.id) }] : []),
    { name: "Archive", icon: <Archive />, run: () => { void act.archive(p.id, true); gone?.() } }]
}

const Bar = ({ p, space, onBack, left, children, naming, onName }: { /** its name is being changed */ naming?: boolean; onName?: (n?: string) => void; p: P; space: Space; onBack?: () => void; left?: React.ReactNode; children?: React.ReactNode }) => <header data-bar className="flex max-lg:z-10 h-14 shrink-0 items-center gap-2.5 bg-background px-5 max-lg:sticky max-lg:top-0 max-md:px-3 max-sm:gap-2">{onBack && <IconButton name="Back" onClick={onBack} className="-ml-2"><ArrowLeft /></IconButton>}<span className="shrink-0 max-sm:hidden"><Logo src={space.logo} name={space.name} /></span>{naming ? <form className="min-w-0 flex-1" onSubmit={e => { e.preventDefault(); onName?.(new FormData(e.currentTarget).get("name") as string) }}><Input autoFocus name="name" aria-label="Project name" autoComplete="off" defaultValue={p.name} onFocus={e => e.target.select()} onBlur={e => onName?.(e.target.value)} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onName?.() } }} className="h-9 max-w-md text-xl! font-semibold tracking-tight" /></form> : <h1 className="line-clamp-2 min-w-0 text-xl font-semibold text-balance max-md:text-base tracking-tight">{p.name}</h1>}{left}<span className="min-w-0 flex-1" />{children}</header>

/** A project with nothing to watch yet: what was asked, and how it is going. */
function Started({ project: p, space, act, guest, watch, end, onBack }: Props) {
  const [naming, setNaming] = useState(false), [ask, setAsk] = useState<{ on: Address; name: string }>(), name = (n?: string) => { setNaming(false); if (n?.trim() && n.trim() !== p.name) void act.rename(p.id, n.trim()) }
  return <RightClick className="flex h-full flex-col" onAim={() => { }} menu={() => guest ? { groups: [] } : ({ name: p.name, groups: [[{ name: "Rename", icon: <Pencil />, run: () => { setTimeout(() => setNaming(true), 120) } }, { name: "Due date", icon: <CalendarDays />, hint: p.due ? short(p.due) : undefined, run: () => setAsk({ on: { "*": "all" }, name: "Everything" }) }], projectItems(p, act, onBack)] })}><Bar p={p} space={space} onBack={guest ? undefined : onBack} naming={naming} onName={name}>{!guest && <Share id={p.id} act={act} />}{!guest && <DueDates p={p} ask={ask} onPut={l => { for (const [on, due] of l) void act.due(p.id, on, due) }} />}{end}</Bar>
    <div className="quiet min-h-0 flex-1 overflow-y-auto px-5 pb-6 max-md:px-3"><div className="mx-auto flex max-w-3xl flex-col gap-5 pt-2">
      {(p.told || p.wait) && <>{p.told && <Words>{p.told}</Words>}<Things l={p.things ?? []} />{p.wait && <Decide key={p.report + p.wait.does} p={p} wait={p.wait} onReply={r => act.decide(p.id, r)} onStart={() => void act.accept(p.id)} />}</>}
      {p.halt ? <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-(--bad)/30 bg-(--bad)/10 p-3 max-sm:flex-wrap"><p className="min-w-0 flex-1 text-base">{(!guest && p.trouble) || standing(p).text}</p>{!guest && <Button onClick={() => void act.again(p.id)}>{p.halt === "failed" ? "Try again" : "Carry on"}</Button>}</div> : p.wait || (p.told && p.brief === undefined) ? null : <p className="flex items-center gap-2.5 text-base">{(p.brief !== undefined || p.open) && <span aria-hidden className="starting h-1.5 w-24 rounded-full bg-foreground/10" />}{p.brief === undefined ? p.open ? "Opening" : "Finished, with nothing to watch" : p.whole ? `${p.maker ?? "raea"} is working on the first version` : "Opening"}</p>}
      {p.brief !== undefined && !p.halt && !p.wait && p.whole && (!guest || watch) && <Doing id={p.id} act={act} team={!guest} />}
      {p.brief && <dl className="flex flex-col gap-4">{askedOf(p.brief).map((x, i) => <div key={i} className="flex flex-col gap-0.5">{x.q && <dt className="text-sm text-muted-foreground">{x.q}</dt>}<dd className="text-lg break-words whitespace-pre-wrap">{x.a}</dd></div>)}</dl>}</div></div></RightClick>
}

/* what is open beside the video. each side is its own choice, and stays as you left it from project to project */
type Panes = { grid: boolean; talk: boolean }
let left: Panes = { grid: true, talk: innerWidth >= 1280 }, before = left
function Cuts({ project: p, space, me, act, to: to0, first, guest, watch, end, onView, onBack }: Props) {
  const seen = arrange(p).seen, [cur, setCur] = useState(() => first ?? (p.cuts.find(c => c.status === "review") ?? newest(p)[0] ?? p.cuts[0]).id), [scope, setScope] = useState<Address>({}), one = p.cuts.length < 2, [panes, setPanes] = useState(() => (to0 ? (left = { ...left, talk: true }) : left)), grid = panes.grid && !one, talk = panes.talk, [say, setSay] = useState(""), [clocked, setClocked] = useState<boolean>(), [time, setTime] = useState(0), [answering, setAnswering] = useState<string>(), [reply, setReply] = useState(""), [part, setPart] = useState<Part | null>(null), [shown, setShown] = useState(to0?.note), [every, setEvery] = useState(!!to0?.every), first0 = useRef(to0?.note)
  const show = (v: Partial<Panes>) => { left = { ...left, ...v }; setPanes(left) }
  /* just the video, and back to what was open */
  const alone = () => { if (grid || talk) { before = panes; setPart(null); left = { grid: one && panes.grid, talk: false }; setPanes(left) } else { left = before; setPanes(left) } }
  const player = useRef<PlayerHandle>(null), any = Object.keys(scope).length > 0, group = any ? seen.filter(c => within(c, scope)) : seen, cut = seen.find(c => c.id === cur) ?? /* an earlier version, opened from a comment on it */ p.cuts.find(c => c.id === cur && c.id !== c.of) ?? group[0] ?? seen[0] ?? p.cuts[0], ix = group.includes(cut) ? group.indexOf(cut) : group.findIndex(c => c.id === cut.of), older = versionName(p, cut)
  /* what the bar at the bottom is about: the group that was picked, until you go to one video in it */
  const [solo, setSolo] = useState(false), wide = any && !solo, picks = wide ? group : [cut], target: Address = wide ? scope : { id: cut.id }
  /* a date with one group is that group; one with several, or with whatever is left, is its videos */
  const [peek, setPeek] = useState<Stage>(), stages = plan(p), reach = (s: Stage): Address => s.ons.length === 1 && newest(p).filter(c => within(c, s.ons[0])).length === s.cuts.length ? s.ons[0] : { id: s.cuts.map(c => c.id) }, stage = any ? stages.find(s => same(reach(s), scope)) : undefined
  const said = p.notes.filter(n => !n.re), film = cut.type === "video", notes = saidOf(p, cut), timed = film && !wide && (clocked ?? time > .3), open = notes.filter(n => !n.done), marked = notes.find(n => n.id === shown), listed = every ? said : notes
  useEffect(() => { if (!talk) return; const t = setInterval(() => setTime(player.current?.now() ?? 0), 150); return () => clearInterval(t) }, [talk, cut.id])
  /* a comment being shown puts the video where it was left */
  useEffect(() => { if (marked?.secs === undefined) return; const t = setInterval(() => { const x = player.current; if (!x) return; x.pause(); x.seek(marked.secs!); if (Math.abs(x.now() - marked.secs!) < .3) clearInterval(t) }, 120); return () => clearInterval(t) }, [shown, cut.id])
  const to = (id?: string) => { if (id) { setCur(id); setPart(null); setShown(undefined) } }, step = (d: number) => { if (group[ix + d]) { setSolo(true); to(group[ix + d].id) } }
  const names = (a: Address): { k: string; name: string }[] => a["*"] ? [{ k: "", name: "Everything" }] : a.id ? [] : Object.keys(a).map(k => ({ k, name: p.axes[k]?.values.filter(v => list(a[k]).includes(v.id)).map(v => v.name).join(" and ") ?? { review: "To review", changes: "Needs changes", changing: "Being changed", approved: "Approved" }[String(a[k])] ?? "" }))
  const called = Object.keys(p.axes).filter(k => !p.axes[k].version).flatMap(k => list(cut.at[k]).map(v => ({ k, v: p.axes[k].values.find(x => x.id === v)! }))), whole = any ? stage && scope.id ? covers(p, stage) : names(scope).map(n => n.name).join(", ") : cut.name

  /* a mark stays here until the review is finished. Pressing it again takes it off */
  const mark = (l: Cut[], a: Address, s: "approved" | "changes") => {
    const free = allowed(p, l, guest).mark, off = free.every(c => c.status === s); if (!free.length) return
    const next = l.length === 1 && s === "approved" && !off ? [...group.slice(ix + 1), ...group.slice(0, ix)].find(c => c.status === "review") : undefined
    void act.mark(p.id, a, free, off ? undefined : s)
    if (s === "changes" && !off) speak()
    to(next?.id)
  }, approve = () => mark(picks, target, "approved")
  /* from the box beside the video, or from a mark on it: then it is about this cut, at that moment */
  const send = (text: string, ink: Ink[] = [], on?: Part) => {
    if (!text && !ink.length) return
    const secs = !film ? undefined : on ? on.from : timed ? player.current!.now() : undefined
    void act.say(p.id, { on: on ? { id: cut.id } : target, cuts: on ? [cut] : picks, text: text || "Look here", ...(secs !== undefined && { secs }), ...(on && on.to - on.from > .3 && { to: on.to }), ...(ink.length && { ink }) }); setPart(null); if (on) show({ talk: true })
  }
  const respond = (n: Note) => { const text = reply.trim(); if (text) void (fixing ? act.reword(p.id, n.id, text) : act.say(p.id, { on: n.on, cuts: [], text, re: n.re ?? n.id })); setReply(""); setAnswering(undefined) }
  const scopeTo = (a: Address) => { setScope(a); setSolo(false); setClocked(undefined); const l = seen.filter(c => within(c, a)); if (Object.keys(a).length && l.length && !l.includes(cut)) to(l[0].id) }
  const goTo = (id: string) => { setSolo(true); to(id); const c = seen.find(c => c.id === id); if (any && c && !within(c, scope)) setScope({}) }
  const speak = () => { show({ talk: true }); setTimeout(() => document.querySelector<HTMLInputElement>("#say")?.focus(), 120) }
  const view = (n: Note) => { if (n.id === shown) { setPart(null); setShown(undefined); if (older && seen.some(c => c.id === cut.of)) setCur(cut.of); return } if (!within(cut, n.on)) { const c = p.cuts.find(c => within(c, n.on)); if (c) setCur(c.id) } setPart(null); setShown(n.id) }
  const [naming, setNaming] = useState(false), [ask, setAsk] = useState<{ on: Address; name: string }>(), [fixing, setFixing] = useState(false)

  /* right-click. The rules are in allowed.ts; here is only what each thing does */
  const said1 = (says: string, undo?: () => void): Said => ({ says, undo }), put = (view: View, says?: string) => { const was = p.view; setScope({}); onView(view); return says ? said1(says, () => onView(was)) : undefined }, dueAct = (l: Put) => { for (const [on, due] of l) void act.due(p.id, on, due) }
  const about1 = (l: Cut[], a: Address, name: string, more: { single?: boolean; video?: boolean } = {}): MenuOf => {
    const m = allowed(p, l, guest), n = l.length > 1 ? ` ${m.mark.length}` : "", k = Object.keys(a).at(-1)!, ax = p.axes[k], v = ax && String(a[k]), hidden = p.view.hide[k] ?? [], left = ax ? ax.values.length - hidden.length : 0, dues = [...new Set(l.map(c => dueOf(p, c)))], now = player.current?.now() ?? 0
    return { name: <>{name}{l.length > 1 && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{l.length}</span>}</>, groups: [
      [m.mark.length > 0 && { name: m.approved ? "Undo approval" : `Approve${n}`, icon: m.approved ? <X /> : <Check />, hint: m.approved ? undefined : "A", run: () => mark(l, a, "approved") },
        m.mark.length > 0 && { name: m.changes ? "Undo needs changes" : `Needs changes${n}`, icon: m.changes ? <X /> : <Undo2 />, run: () => mark(l, a, "changes") }],
      [more.video && film && now > .3 ? { name: `Comment at ${clock(now)}`, icon: <MessageSquare />, run: () => { player.current?.pause(); setClocked(true); speak() } } : { name: "Comment", icon: <MessageSquare />, hint: "C", run: speak },
        more.video && cut.type !== "playable" && { name: film ? "Draw on this frame" : "Draw on it", icon: <PenLine />, run: () => { player.current?.pause(); setPart({ from: now, to: now }) } }],
      [more.single && called.length > 0 && !one && { name: "Pick everything with", icon: <LayoutGrid />, more: called.map(({ k, v }) => ({ name: v.name, hint: p.axes[k].name, run: () => { show({ grid: true }); scopeTo({ [k]: v.id }) } })) },
        !guest && ax && left > 1 && { name: `Show only ${ax.values.find(x => x.id === v)!.name}`, icon: <Eye />, run: () => put({ ...p.view, hide: { ...p.view.hide, [k]: ax.values.map(x => x.id).filter(x => x !== v) } }, `Showing only ${ax.values.find(x => x.id === v)!.name}`) },
        !guest && ax && left > 1 && { name: `Hide ${ax.values.find(x => x.id === v)!.name}`, icon: <EyeOff />, run: () => put({ ...p.view, hide: { ...p.view.hide, [k]: [...hidden, v] } }, `${ax.values.find(x => x.id === v)!.name} hidden`) },
        !guest && ax && hidden.length > 0 && { name: `Show all ${ax.plural}`, icon: <Eye />, run: () => { const { [k]: _, ...hide } = p.view.hide; return put({ ...p.view, hide }, `All ${ax.plural} shown`) } }],
      [m.due && !a.status && { name: "Due date", icon: <CalendarDays />, hint: dues.length === 1 && dues[0] ? short(dues[0]) : undefined, run: () => setAsk({ on: a, name }) },
        m.save && { name: l.length > 1 ? `Download ${l.length}` : "Download", icon: <Download />, run: () => void save(l) }]] }
  }
  const aboutNote = (n: Note): MenuOf => {
    const m = allowedOn(p, n, guest), c = typeof n.on.id === "string" ? p.cuts.find(c => c.id === n.on.id) : undefined, wider = [...(c ? Object.keys(p.axes).filter(k => !p.axes[k].version).flatMap(k => list(c.at[k]).map(v => ({ name: p.axes[k].values.find(x => x.id === v)!.name, on: { [k]: v } as Address }))) : []), { name: "Everything", on: { "*": "all" } as Address }]
    return { name: n.by.name, groups: [
      [m.reply && { name: "Reply", icon: <Reply />, run: () => { setTimeout(() => { setFixing(false); setAnswering(n.id); setReply("") }, 120) } }, m.done && { name: n.done ? "Open again" : "Mark as done", icon: n.done ? <X /> : <Check />, run: () => void act.settle(p.id, n.id, !n.done) },
        !n.re && n.id !== shown && { name: "Show in the video", icon: <Play />, run: () => view(n) }],
      [m.edit && { name: "Edit", icon: <Pencil />, run: () => { setTimeout(() => { setFixing(true); setAnswering(n.id); setReply(n.text) }, 120) } },
        m.move && { name: "Make it about", icon: <LayoutGrid />, more: wider.map(w => ({ name: w.name, hint: String(seen.filter(c => within(c, w.on)).length), run: () => void act.move(p.id, n.id, w.on) })) },
        { name: "Copy text", icon: <Copy />, run: () => { navigator.clipboard?.writeText(n.text).catch(() => { }); return { says: "Copied" } } }],
      [m.remove && { name: "Delete", icon: <Trash2 />, danger: true, run: () => void act.unsay(p.id, n.id) }]] }
  }
  const page = (): MenuOf => ({ groups: [
    one ? [] : Object.keys(p.axes).map(k => ({ name: p.axes[k].name, on: p.view.on.includes(k), run: () => { put(turn(p.view, k)) } })),
    [!one && { name: "Matrix", on: grid, run: () => show({ grid: !left.grid }) }, { name: "Comments", on: talk, run: () => show({ talk: !left.talk }) }]] })
  const whole1 = (): MenuOf => { const ok = newest(p).filter(c => c.status === "approved"); return { name: p.name, groups: [
    [{ name: "Rename", icon: <Pencil />, run: () => { setTimeout(() => setNaming(true), 120) } }, { name: "Due date", icon: <CalendarDays />, hint: p.due ? short(p.due) : undefined, run: () => setAsk({ on: { "*": "all" }, name: plan(p).length > 1 ? "The rest" : "Everything" }) }],
    [ok.length > 0 && { name: `Download ${ok.length} approved`, icon: <Download />, run: () => void save(ok) }],
    projectItems(p, act, onBack)] } }
  const menu = (a: Parameters<Parameters<typeof RightClick>[0]["menu"]>[0]): MenuOf => {
    const n = a.note && p.notes.find(n => n.id === a.note), c = a.cut ? p.cuts.find(c => c.id === a.cut) : a.video ? cut : undefined
    return n ? aboutNote(n) : c ? about1([c], { id: c.id }, c.name, { single: true, video: a.video }) : a.on ? about1(seen.filter(c => within(c, a.on!)), a.on, names(a.on).map(x => x.name).join(", ") || whole) : a.bar && !guest ? whole1() : page()
  }
  const live = useRef({ step, approve, speak, back: () => { } }); live.current = { step, approve, speak, back: () => part ? setPart(null) : any ? setScope({}) : grid || one ? onBack() : show({ grid: true }) }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || t.closest("input,textarea,[role=dialog],[role=menu]") || document.querySelector("[role=dialog]")) return
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); live.current.step(e.key === "ArrowRight" ? 1 : -1) }
      else if (e.key === " " && !t.closest("button")) { e.preventDefault(); player.current?.toggle() } else if (e.key === "a") live.current.approve(); else if (e.key === "c") { e.preventDefault(); live.current.speak() } else if (e.key === "Escape") live.current.back()
    }
    addEventListener("keydown", key); return () => removeEventListener("keydown", key)
  }, [])
  const tag = (k: string, name: string, v: string) => <span key={k + name} data-on={JSON.stringify({ [k]: v })} className={cn("tone inline-flex h-6 items-center rounded-md px-2 text-xs font-medium", tone(p.axes, k))}>{name}</span>

  /* the video is as wide as its height allows, and gives way first so the matrix keeps its columns */
  const side = "clamp(260px,22cqw,320px)", video = grid ? `clamp(240px,calc((100cqh - 252px) * .5625),calc(100cqw - ${grouped(p.axes) ? 682 : 540}px${talk ? ` - 20px - ${side}` : ""}))` : "minmax(0,1fr)"
  const columns = [grid && "minmax(0,1fr)", video, talk && side].filter(Boolean).join(" ")
  const about = any ? <><ToggleGroup type="single" value={wide ? "all" : "one"} onValueChange={v => v && setSolo(v === "one")} aria-label="What this is about" className="min-w-0 rounded-lg bg-muted p-1">{([["all", whole, group.length], ["one", cut.name, 0]] as const).map(([v, name, n]) => <ToggleGroupItem key={v} value={v} {...(v === "all" ? { "data-on": JSON.stringify(scope) } : { "data-cut": cut.id })} className={cn("h-9 rounded-md px-2.5 data-[state=on]:bg-background data-[state=on]:shadow-xs", v === "all" ? "min-w-0 shrink" : "shrink-0")}><span className="truncate">{name}</span>{n > 0 && <span className="text-muted-foreground tabular-nums">{n}</span>}</ToggleGroupItem>)}</ToggleGroup><IconButton name="Let go of the group" side="top" className="-ml-2 text-muted-foreground" onClick={() => scopeTo({})}><X /></IconButton></> : <b data-cut={cut.id} className="truncate font-semibold">{cut.name}</b>
  return <RightClick stamp={p} menu={menu} onAim={a => { if (a.cut) goTo(a.cut); else if (a.on && !one) scopeTo(a.on); else if (a.video) setSolo(true) }} className="quiet @container-size flex h-full flex-col max-lg:overflow-y-auto">
    <Bar naming={naming} onName={n => { setNaming(false); if (n?.trim() && n.trim() !== p.name) void act.rename(p.id, n.trim()) }} p={p} space={space} onBack={guest ? undefined : onBack} left={!one && <span className="shrink-0 max-lg:hidden"><IconButton name={grid ? "Hide the matrix" : "Show the matrix"} variant={grid ? "secondary" : "ghost"} aria-expanded={grid} onClick={() => show({ grid: !left.grid })}><Grid3x3 /></IconButton></span>}>{!guest && <Share id={p.id} act={act} />}{!guest && <DueDates p={p} ask={ask} scope={any && !scope["*"] && !scope.id && !scope.status ? scope : undefined} whole={whole} onPut={dueAct} onPeek={setPeek} onPick={s => { if (!one) { show({ grid: true }); scopeTo(reach(s)) } }} />}<span className="shrink-0 max-lg:hidden"><IconButton name={talk ? "Hide comments" : "Show comments"} variant={talk ? "secondary" : "ghost"} aria-expanded={talk} onClick={() => show({ talk: !left.talk })} className="relative"><MessageSquare />{!talk && open.length > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-(--go) px-1 text-xs font-semibold text-background tabular-nums">{open.length}</span>}</IconButton></span>
      {p.wait && (!p.open || p.wait.does === "seen" || p.wait.does === "choose") ? <DecideButton p={p} wait={p.wait} told={p.told} onReply={r => act.decide(p.id, r)} onStart={() => void act.accept(p.id)} /> : <Finish p={p} guest={guest} onSend={r => act.send(p.id, r)} />}{end}</Bar>
    <main className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 px-5 pb-4 max-lg:flex max-lg:flex-none max-lg:flex-col max-md:px-3" style={{ gridTemplateColumns: columns }}>
      <section aria-label="Matrix" className={cn("flex min-h-0 min-w-0 flex-col gap-3 max-lg:order-3", one ? "hidden" : !grid && "lg:hidden")}><div className="min-h-0 flex-1"><Matrix project={p} plain={!!guest} peek={peek?.cuts.map(c => c.id)} scope={scope} current={seen.includes(cut) ? cut.id : cut.of} onView={view => { put(view) }} onScope={scopeTo} onCut={goTo} onEnter={() => show({ grid: false })} /></div></section>
      <section aria-label="Video" data-video className="flex min-h-0 min-w-0 flex-col gap-2.5 max-lg:order-1 max-lg:h-[72vh]">
        <div className="flex min-h-8 shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5"><div className="-ml-2 flex min-w-0 items-center">
          <IconButton name="Previous" disabled={ix < 1} onClick={() => step(-1)}><ChevronLeft /></IconButton><h2 className="min-w-14 truncate text-center text-base font-semibold">{cut.name}{older && <span className="ml-1.5 font-normal text-muted-foreground">{older}</span>}</h2><IconButton name="Next" disabled={ix < 0 || ix >= group.length - 1} onClick={() => step(1)}><ChevronRight /></IconButton></div>
          {called.length > 0 && <div aria-label="Made of" className="ml-auto flex min-w-0 flex-wrap justify-end gap-1.5">{called.map(({ k, v }) => tag(k, v.name, v.id))}</div>}</div>
        <div className="min-h-0 flex-1"><Player ref={player} cut={cut} part={part} onPart={x => { setPart(x); setShown(undefined) }} onOpen={alone} onMark={id => { setShown(id); show({ talk: true }) }} marks={open.filter(n => n.secs !== undefined && within(cut, n.on)).map(n => ({ id: n.id, secs: n.secs!, to: n.to, by: n.by }))}>{shape => part ? <Markup to={`Comment at ${span({ secs: part.from, to: part.to - part.from > .3 ? part.to : undefined })}`} me={me} r={shape} onSend={(text, ink) => send(text, ink, part)} /> : <Marks ink={marked?.ink ?? []} r={shape} />}</Player></div>
      </section>
      <section aria-label="Comments" className={cn("flex min-h-0 min-w-0 flex-col gap-2.5 max-lg:order-2", !talk && "lg:hidden")}>
        {said.length > notes.length || every ? <ToggleGroup type="single" value={every ? "all" : "cut"} onValueChange={v => v && setEvery(v === "all")} aria-label="Which comments" className="w-full shrink-0 rounded-lg bg-muted p-1">{([["cut", one ? "This video" : cut.name, notes.length], ["all", "All", said.length]] as const).map(([v, name, n]) => <ToggleGroupItem key={v} value={v} className="h-8 min-w-0 flex-1 rounded-md data-[state=on]:bg-background data-[state=on]:shadow-xs"><span className="truncate">{name}</span><span className="text-muted-foreground tabular-nums">{n}</span></ToggleGroupItem>)}</ToggleGroup> : null}
        {newest(p).some(c => c.status === "changing") && !p.halt && (!guest || watch) && <Doing id={p.id} act={act} team={!guest} few className="shrink-0 rounded-lg bg-muted p-2.5 empty:hidden" />}
        {!listed.length && <p className="flex h-9 items-center text-sm text-muted-foreground max-lg:hidden">No comments yet</p>}
        {listed.length > 0 && <ol className="quiet -mx-2 flex min-h-0 flex-col gap-3 overflow-y-auto px-2 py-1 lg:flex-1">{listed.map(n => { const one = typeof n.on.id === "string" ? p.cuts.find(c => c.id === n.on.id) : undefined, on = one ?? (n.secs !== undefined ? within(cut, n.on) ? cut : p.cuts.find(c => within(c, n.on)) : undefined), answer = () => { setFixing(false); setAnswering(n.id); setReply("") }, done = () => void act.settle(p.id, n.id, !n.done), below = p.notes.filter(x => x.re === n.id)
          return <li key={n.id} data-note={n.id} className="flex flex-col gap-2" ref={e => { if (e && n.id === first0.current) { first0.current = undefined; e.scrollIntoView({ block: "center" }) } }}><Comment who={n.by} text={n.text} faded={n.done} lit={n.id === shown} still={on && (every || n.secs !== undefined || n.ink) ? at(on, n) : undefined} tags={<>{n.secs !== undefined && <span className="tabular-nums">{span(n)}</span>}{one && versionName(p, one) && <span>{versionName(p, one)}</span>}<Tags p={p} l={tagsOf(p, n).filter(t => every || t.name !== cut.name)} /></>} onOpen={() => view(n)}>
              <span className="flex opacity-0 group-hover/note:opacity-100 focus-within:opacity-100 max-lg:opacity-100"><IconButton name="Reply" side="top" className="text-muted-foreground" onClick={answer}><Reply /></IconButton>{!guest && <IconButton name={n.done ? "Open again" : "Mark as done"} side="top" className="-ml-1.5 text-muted-foreground" onClick={done}>{n.done ? <X /> : <Check />}</IconButton>}</span></Comment>
            {below.map(x => <div key={x.id} data-note={x.id} className="pl-9"><Comment who={x.by} text={x.text} faded={n.done} /></div>)}
            {answering === n.id && <form className="pl-9" onSubmit={e => { e.preventDefault(); respond(n) }}><InputGroup className="border-transparent bg-muted opacity-100! bg-muted!"><InputGroupInput autoFocus autoComplete="off" aria-label={fixing ? "Edit your comment" : `Reply to ${n.by.name}`} placeholder={fixing ? "Your comment" : `Reply to ${n.by.name}`} value={reply} onChange={e => setReply(e.target.value)} onKeyDown={e => { if (e.key === "Escape") setAnswering(undefined) }} onBlur={() => { if (!reply.trim()) setAnswering(undefined) }} /><InputGroupAddon align="inline-end" className="gap-0 pr-0"><InputGroupButton type="submit" size="icon-sm" aria-label={fixing ? "Save" : "Send reply"} title={fixing ? "Save" : "Send reply"} disabled={!reply.trim()} className="mr-0!"><ArrowUp className="size-4" /></InputGroupButton></InputGroupAddon></InputGroup>{n.guest && !guest && !fixing && <p className="mt-1.5 text-sm text-muted-foreground">{n.by.name} will see this.</p>}</form>}</li> })}</ol>}
      </section>
    </main>
    {/* one row for all three panels, in their columns: what is picked, what you decide, what you say */}
    <footer aria-label="Review" className="z-10 grid shrink-0 items-center gap-x-4 gap-y-2 border-t bg-background px-5 py-3.5 max-lg:sticky max-lg:bottom-0 max-lg:grid-cols-1! max-md:px-3" style={{ gridTemplateColumns: columns }}>
      {!one && <div className={cn("flex min-w-0 items-center gap-2.5", !grid && "lg:hidden", !any && "max-lg:hidden")}>{about}<span className="ml-auto shrink-0 text-sm text-muted-foreground tabular-nums max-sm:hidden">{group.filter(c => c.status === "approved").length} of {group.length} approved</span></div>}
      <div className="flex min-w-0 items-center justify-center gap-3">{!grid && any && <span className="flex min-w-0 items-center gap-2.5 max-lg:hidden">{about}</span>}<MarkAs p={p} cuts={picks} onMark={s => mark(picks, target, s)} className={cn("w-full", !grid && "lg:max-w-sm")} /></div>
      <form onSubmit={e => { e.preventDefault(); send(say.trim()); setSay("") }} className={cn("min-w-0", part && "invisible", !talk && "lg:hidden")}><InputGroup className="h-9 border-transparent bg-muted opacity-100! bg-muted!">{film && <InputGroupAddon align="inline-start" className="pl-1.5"><InputGroupButton type="button" size="sm" aria-pressed={timed} aria-label={timed ? `At ${clock(time)}. Leave the time out` : "Add the time"} title={timed ? "Leave the time out" : "Add the time"} onClick={() => setClocked(!timed)} className={cn("gap-1 rounded-md px-1.5 tabular-nums", timed ? "bg-foreground text-background hover:bg-foreground/85 hover:text-background" : "text-muted-foreground")}><Clock className="size-4" />{timed && clock(time)}</InputGroupButton></InputGroupAddon>}<InputGroupInput id="say" autoComplete="off" aria-label="Comment" value={say} onChange={e => { if (timed && !say) player.current?.pause(); setSay(e.target.value) }} placeholder={`Comment on ${wide ? whole : cut.name}`} />
          <InputGroupAddon align="inline-end" className="gap-0 pr-0"><InputGroupButton type="submit" size="icon-sm" aria-label="Send comment" title="Send comment" disabled={!say.trim()} className="mr-0!"><ArrowUp className="size-4" /></InputGroupButton></InputGroupAddon></InputGroup></form>
    </footer>
  </RightClick>
}

/** each file under its own name, one after another */
const save = async (l: Cut[]) => { for (const c of l) { const r = await fetchUrl(c.src).catch(() => null); if (!r?.ok) { open(c.src, "_blank", "noopener"); continue } const a = document.createElement("a"); a.href = URL.createObjectURL(await r.blob()); a.download = c.file || c.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4) } }
