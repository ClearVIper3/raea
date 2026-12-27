import { useMemo, useState } from "react"
import { Clapperboard, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { Cat, Pic } from "./cat"
import type { Person, Space as S } from "./live"
import { MenuBody } from "./menu"
import { needsYou, newest, nextDue, poster, standing, things, type Project } from "./model"
import type { Moment } from "./moments"
import { Logo, Shot } from "./parts"
import { projectItems, type Acts } from "./project"
import { chipsFor, none, passes, says, Sift } from "./sift"
import type { Flow } from "./start"
import { days, hour, named } from "./when"

type Act = Pick<Acts, "stop" | "again" | "archive">
type Props = { space?: S; spaces: S[]; projects: Project[]; flows: Flow[]; moments: Moment[]; /** whose turn it is, by project */ turns: Record<string, string>; people: Person[]; me?: string; ready: boolean; act: Act; onOpen: (id: string) => void; onNew?: () => void }
const RANK = { failed: -1, started: 0, review: 1, changes: 1, changing: 2, stopped: 3, approved: 4, cancelled: 5 }
/** A space: its projects, each once, saying whose turn it is, then what happened lately. */
export function Space({ space, spaces, projects, flows, moments, turns, people, me, ready, act, onOpen, onNew }: Props) {
  const [bin, setBin] = useState(false), [pick, setPick] = useState(none)
  const live = useMemo(() => projects.filter(p => !p.archived).sort((a, b) => Number(yours(b, turns, me)) - Number(yours(a, turns, me)) || RANK[standing(a).status] - RANK[standing(b).status] || b.at - a.at), [projects, turns, me]), kept = useMemo(() => projects.filter(p => p.archived).sort((a, b) => b.at - a.at), [projects])
  const chips = chipsFor(live, flows, space ? [] : spaces), narrowed = !!pick.q.trim() || pick.on.length > 0, home = (id: string) => spaces.find(s => s.id === id), hit = (p: Project) => passes(p, pick, chips, home(p.space)?.name)
  const shown = narrowed ? live.filter(hit) : live, story = (p: Project) => <Story key={p.id} p={p} home={space ? undefined : home(p.space)} act={act} mine={yours(p, turns, me)} who={needsYou(p) && !yours(p, turns, me) ? people.find(x => x.email === turns[p.id]) ?? { name: turns[p.id], pic: "" } : undefined} onOpen={() => onOpen(p.id)} />
  const feed = moments.filter(m => (!space || m.space === space.id) && (!narrowed || (says(pick.q, m.name, m.text, m.who?.name, home(m.space)?.name) && (!pick.on.length || shown.some(p => p.id === m.project)))))
  if (!ready) return <div aria-busy className="flex flex-wrap justify-center gap-4 overflow-hidden px-6 pt-14 max-md:gap-3 max-md:px-3">{Array.from({ length: 4 }, (_, i) => <span key={i} className={cn(tile, "starting bg-muted")} />)}</div>
  return <div className="quiet flex min-h-0 flex-1 flex-col overflow-y-auto pb-10">
    {live.length > 1 && <div className="flex shrink-0 px-5 pb-2 max-md:px-3"><span className="-ml-2" /><Sift pick={pick} chips={chips} onPick={setPick} /></div>}
    {(shown.length > 0 || !narrowed) && <section aria-label="Projects" className="flex shrink-0 flex-wrap justify-center gap-4 px-6 pt-4 max-md:gap-3 max-md:px-3">
      {!narrowed && onNew && <button type="button" onClick={onNew} className={cn(tile, "flex flex-col items-center justify-center gap-3.5 bg-muted font-medium transition-colors hover:bg-foreground/10")}><span className="grid size-11 place-items-center rounded-full bg-foreground text-background"><Plus className="size-5" /></span>New project</button>}
      {shown.map(story)}
      {!narrowed && kept.length > 0 && <button type="button" aria-label={`Archive, ${kept.length}`} onClick={() => setBin(true)} className={cn(tile, "group/bin flex flex-col items-center justify-center gap-5 font-medium ring-1 ring-border ring-inset")}>
        <span className="relative h-18 w-24">{kept.filter(p => poster(p)?.src).slice(0, 3).reverse().map((p, i, l) => { const n = l.length - 1 - i; return <span key={p.id} className="absolute inset-y-0 left-7 h-18 w-10 overflow-hidden rounded-md ring-2 ring-background transition-transform duration-200 group-hover/bin:scale-105" style={{ rotate: `${n * 11 - (l.length - 1) * 5.5}deg`, translate: `${n * 14 - (l.length - 1) * 7}px 0` }}><Shot cut={poster(p)!} className="size-full" /></span> })}</span>
        <span>Archive <span className="font-normal text-muted-foreground tabular-nums">{kept.length}</span></span></button>}
    </section>}
    <Feed list={feed} projects={projects} home={space ? undefined : home} onOpen={onOpen} />
    {!feed.length && !shown.length && <p className="py-12 text-center text-muted-foreground">{narrowed ? "Nothing matches." : "Nothing has happened here yet."}</p>}
    <Bin open={bin && kept.length > 0} onOpen={setBin} list={kept} flows={flows} spaces={space ? [] : spaces} story={story} />
  </div>
}

/** Everything put away, with its own search and filters. */
function Bin({ open, onOpen, list, flows, spaces, story }: { open: boolean; onOpen: (o: boolean) => void; list: Project[]; flows: Flow[]; spaces: S[]; story: (p: Project) => React.ReactNode }) {
  const PAGE = 48, [pick, setPick] = useState(none), [many, setMany] = useState(PAGE), chips = chipsFor(list, flows, spaces), shown = list.filter(p => passes(p, pick, chips, spaces.find(s => s.id === p.space)?.name))
  return <Dialog open={open} onOpenChange={o => { onOpen(o); if (!o) { setPick(none); setMany(PAGE) } }}><DialogContent tabIndex={-1} onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }} className="flex h-[86dvh] w-[calc(100vw-48px)] flex-col gap-3 rounded-xl p-4 max-md:w-[calc(100vw-24px)] sm:max-w-[1080px]" aria-describedby={undefined}>
    <div className="flex shrink-0 items-start gap-2 pr-9"><DialogTitle className="flex h-8 items-center text-lg font-semibold">Archive</DialogTitle><Sift pick={pick} chips={chips} onPick={p => { setPick(p); setMany(PAGE) }} /></div>
    <div className="quiet -m-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-1">{shown.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 *:w-full!">{shown.slice(0, many).map(story)}</div> : <p className="p-6 text-center text-muted-foreground">Nothing matches.</p>}
      {shown.length > many && <Button variant="ghost" className="self-center text-muted-foreground" onClick={() => setMany(n => n + PAGE)}>Show more</Button>}</div></DialogContent></Dialog>
}

/** nobody named means anybody here can take it */
const yours = (p: Project, turns: Record<string, string>, me?: string) => needsYou(p) && (!turns[p.id] || !me || turns[p.id] === me)
const tile = "h-74 w-48 shrink-0 overflow-hidden rounded-2xl max-md:h-64 max-md:w-[calc(50%-6px)] outline-none focus-visible:ring-3 focus-visible:ring-ring"
/** One project: its picture, its name, and whose turn it is. It plays while you point at it, and right-click has the rest. */
function Story({ p, home, act, mine, who, onOpen }: { p: Project; home?: S; act: Act; mine?: boolean; /** whoever else has to look */ who?: { name: string; pic: string }; onOpen: () => void }) {
  const [over, setOver] = useState(false), face = poster(p), s = standing(p), n = newest(p).filter(c => c.status === "review").length, due = s.status === "approved" || p.archived || p.halt ? undefined : nextDue(p), working = !p.halt && (s.status === "changing" || s.status === "started")
  const does = mine ? p.halt ? "See what happened" : n ? `Review ${things(p, n)}` : p.cuts.length ? "Finish" : "Answer" : "", says = p.archived && !p.halt ? named(p.at) : who ? `With ${who.name.split(/[ @]/)[0]}` : working ? n ? s.text : s.status === "started" ? "Being made" : s.text : s.text
  return <ContextMenu><ContextMenuTrigger asChild><button type="button" data-project={p.id} aria-label={`Open ${p.name}, ${does || says}`} onClick={onOpen} onPointerEnter={e => e.pointerType === "mouse" && setOver(true)} onPointerLeave={() => setOver(false)} className={cn(tile, "group/story dark relative bg-neutral-800 text-left text-white")}>
    {face?.src ? <Shot cut={face} className={cn("absolute inset-0 size-full", p.halt && "opacity-60 grayscale")} /> : <span className={cn("absolute inset-0 grid place-items-center text-white/25", working && "starting")}>{!working && <Clapperboard className="mb-10 size-7" strokeWidth={1.5} />}</span>}
    {over && face?.type === "video" && face.src && !p.halt && <video src={face.src} autoPlay muted loop playsInline className="absolute inset-0 size-full" />}
    <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/95 via-black/70 via-45% to-transparent" />
    {home && <Logo src={home.logo} name={home.name} className="absolute top-3 left-3 size-8 rounded-lg shadow-md" />}
    {who ? <Pic f={who} className="absolute top-3 right-3 size-8 shadow-md" /> : working && <span className="absolute top-3 right-3 rounded-full bg-black/60 p-1.5 backdrop-blur-sm"><Cat live className="size-5" /></span>}
    <span className="absolute inset-x-3.5 bottom-3.5 flex flex-col gap-1"><b className="line-clamp-2 text-base leading-5 font-semibold text-balance">{p.name}</b>
      {due && days(due) < 2 && <Due t={due} />}
      {does ? <span className="mt-1.5 rounded-lg bg-white py-1.5 text-center text-sm font-medium text-black transition-colors group-hover/story:bg-white/85">{does}</span> : <span className="text-sm text-white/75">{says}</span>}</span>
  </button></ContextMenuTrigger><MenuBody m={{ name: p.name, groups: [projectItems(p, act)] }} /></ContextMenu>
}
/* only when it presses: red once it is late, amber today and tomorrow */
const Due = ({ t }: { t: number }) => { const n = days(t); return <span className={cn("self-start rounded-md px-1.5 py-0.5 text-xs font-medium", n < 0 ? "bg-(--bad) text-white" : "bg-(--soon) text-black")}>{n < 0 ? `${-n} day${n < -1 ? "s" : ""} late` : `Due ${named(t).toLowerCase()}`}</span> }

const DID: Record<Moment["did"], string> = { started: "Started", approved: "approved it", changes: "asked for changes", delivered: "Delivered", said: "left a comment" }
/** What happened lately: a line a project a day, for where that day left it. The rest is in the project. */
function Feed({ list, projects, home, onOpen }: { list: Moment[]; projects: Project[]; home?: (id: string) => S | undefined; onOpen: (id: string) => void }) {
  const FEW = 6, [all, setAll] = useState(false), last = useMemo(() => { const m = new Map<string, Moment>(); for (const x of list) { const k = `${named(x.at)}|${x.project}`; if (!m.has(k)) m.set(k, x) } return [...m.values()] }, [list]), shown = all ? last : last.slice(0, FEW)
  if (!last.length) return null
  return <section aria-label="Lately" className="mx-auto mt-14 flex w-full max-w-2xl flex-col gap-3 px-6 max-md:mt-10 max-md:px-3"><h2 className="text-lg font-semibold">Lately</h2>
    <ul className="-mx-3 flex flex-col">{shown.map(m => { const c = projects.find(p => p.id === m.project), face = c && poster(c), h = home?.(m.space)
      return <li key={m.id}><button type="button" onClick={() => onOpen(m.project)} className="flex w-full items-center gap-4 rounded-2xl p-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring">
        {face?.src ? <Shot cut={face} className="h-16 w-12 shrink-0 rounded-lg" /> : h ? <Logo src={h.logo} name={h.name} className="size-12 rounded-lg" /> : <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Clapperboard className="size-5" /></span>}
        <span className="flex min-w-0 flex-1 flex-col gap-1.5"><b className="truncate text-base leading-5 font-medium">{m.name}</b><span className="flex min-w-0 items-center gap-2 text-muted-foreground">{m.who && <Pic f={m.who} className="size-5" />}<span className="truncate">{m.who ? `${m.who.name.split(" ")[0] === "The" ? m.who.name : m.who.name.split(" ")[0]} ${DID[m.did]}` : DID[m.did]}</span></span></span>
        <time className="shrink-0 text-sm text-muted-foreground tabular-nums" dateTime={new Date(m.at).toISOString()}>{days(m.at) === 0 ? hour(m.at) : named(m.at)}</time></button></li> })}</ul>
    {last.length > FEW && <Button variant="ghost" aria-expanded={all} className="self-center text-muted-foreground" onClick={() => setAll(!all)}>{all ? "Show less" : "Show earlier"}</Button>}</section>
}
