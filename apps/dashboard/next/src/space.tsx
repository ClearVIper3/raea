import { useMemo, useState } from "react"
import { Clapperboard, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { Cat, Pic } from "./cat"
import { Comment } from "./comment"
import type { Person, Space as S } from "./live"
import { MenuBody } from "./menu"
import { needsYou, newest, nextDue, openOn, poster, standing, things, type Project } from "./model"
import type { Moment } from "./moments"
import { Logo, Shot } from "./parts"
import { projectItems, type Acts } from "./project"
import { chipsFor, none, passes, says, Sift } from "./sift"
import { Badge, signOf } from "./signs"
import type { Flow } from "./start"
import { days, hour, named } from "./when"

type Act = Pick<Acts, "stop" | "again" | "archive">
type Props = { space?: S; spaces: S[]; projects: Project[]; flows: Flow[]; moments: Moment[]; /** whose turn it is, by project */ turns: Record<string, string>; people: Person[]; me?: string; ready: boolean; act: Act; onOpen: (id: string) => void; onNew?: () => void }
const RANK = { failed: -1, started: 0, review: 1, changes: 1, changing: 2, stopped: 3, approved: 4, cancelled: 5 }
/** A space: its projects along the top, whose turn it is, then what happened in it, newest first. */
export function Space({ space, spaces, projects, flows, moments, turns, people, me, ready, act, onOpen, onNew }: Props) {
  const [bin, setBin] = useState(false), [pick, setPick] = useState(none)
  const live = useMemo(() => projects.filter(p => !p.archived).sort((a, b) => RANK[standing(a).status] - RANK[standing(b).status] || b.at - a.at), [projects]), kept = useMemo(() => projects.filter(p => p.archived).sort((a, b) => b.at - a.at), [projects])
  const chips = chipsFor(live, flows, space ? [] : spaces), narrowed = !!pick.q.trim() || pick.on.length > 0, home = (id: string) => spaces.find(s => s.id === id), hit = (p: Project) => passes(p, pick, chips, home(p.space)?.name)
  const shown = narrowed ? live.filter(hit) : live, story = (p: Project) => <Story key={p.id} p={p} home={space ? undefined : home(p.space)} act={act} onOpen={() => onOpen(p.id)} />
  const feed = moments.filter(m => (!space || m.space === space.id) && (!narrowed || (says(pick.q, m.name, m.text, m.who?.name, home(m.space)?.name) && (!pick.on.length || shown.some(p => p.id === m.project)))))
  const waits = shown.filter(p => needsYou(p) || openOn(p).length), mine = (p: Project) => needsYou(p) && (!turns[p.id] || !me || turns[p.id] === me)
  if (!ready) return <div aria-busy className="flex gap-2.5 overflow-hidden px-5 pt-11 max-md:px-3">{Array.from({ length: 8 }, (_, i) => <span key={i} className={cn(tile, "starting bg-muted")} />)}</div>
  return <div className="quiet flex min-h-0 flex-1 flex-col overflow-y-auto pb-10">
    {live.length > 1 && <div className="flex shrink-0 px-5 pb-2 max-md:px-3"><span className="-ml-2" /><Sift pick={pick} chips={chips} onPick={setPick} /></div>}
    {(shown.length > 0 || !narrowed) && <section aria-label="Projects" className="quiet flex shrink-0 snap-x scroll-px-5 justify-center-safe gap-2.5 overflow-x-auto px-5 py-1 max-md:scroll-px-3 max-md:px-3">
      {!narrowed && onNew && <button type="button" onClick={onNew} className={cn(tile, "flex flex-col items-center justify-center gap-2.5 bg-muted text-sm font-medium transition-colors hover:bg-foreground/10")}><span className="grid size-9 place-items-center rounded-full bg-foreground text-background"><Plus className="size-4.5" /></span>New project</button>}
      {shown.map(story)}
      {!narrowed && kept.length > 0 && <button type="button" aria-label={`Archive, ${kept.length}`} onClick={() => setBin(true)} className={cn(tile, "group/bin flex flex-col items-center justify-center gap-3.5 text-sm font-medium ring-1 ring-border ring-inset")}>
        <span className="relative h-18 w-24">{kept.filter(p => poster(p)?.src).slice(0, 3).reverse().map((p, i, l) => { const n = l.length - 1 - i; return <span key={p.id} className="absolute inset-y-0 left-7 h-18 w-10 overflow-hidden rounded-md ring-2 ring-background transition-transform duration-200 group-hover/bin:scale-105" style={{ rotate: `${n * 11 - (l.length - 1) * 5.5}deg`, translate: `${n * 14 - (l.length - 1) * 7}px 0` }}><Shot cut={poster(p)!} className="size-full" /></span> })}</span>
        <span>Archive <span className="font-normal text-muted-foreground tabular-nums">{kept.length}</span></span></button>}
    </section>}
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 pt-6 max-md:px-3">
      <Group name="For you" list={waits.filter(mine)} row={p => <Turn key={p.id} p={p} home={space ? undefined : home(p.space)} act={act} onOpen={() => onOpen(p.id)} />} />
      <Group name="With others" two list={waits.filter(p => !mine(p))} row={p => <Theirs key={p.id} p={p} home={space ? undefined : home(p.space)} who={needsYou(p) ? people.find(x => x.email === turns[p.id]) ?? { name: turns[p.id], pic: "" } : undefined} onOpen={() => onOpen(p.id)} />} />
      <Feed list={feed} projects={projects} home={space ? undefined : home} onOpen={onOpen} />
      {!feed.length && !waits.length && <p className="py-6 text-center text-muted-foreground">{narrowed ? "Nothing matches." : projects.length ? "Nothing going on right now." : "Nothing has happened here yet."}</p>}
    </div>
    <Bin open={bin && kept.length > 0} onOpen={setBin} list={kept} flows={flows} spaces={space ? [] : spaces} story={story} />
  </div>
}

/** Everything put away, with its own search and filters. */
function Bin({ open, onOpen, list, flows, spaces, story }: { open: boolean; onOpen: (o: boolean) => void; list: Project[]; flows: Flow[]; spaces: S[]; story: (p: Project) => React.ReactNode }) {
  const PAGE = 48, [pick, setPick] = useState(none), [many, setMany] = useState(PAGE), chips = chipsFor(list, flows, spaces), shown = list.filter(p => passes(p, pick, chips, spaces.find(s => s.id === p.space)?.name))
  return <Dialog open={open} onOpenChange={o => { onOpen(o); if (!o) { setPick(none); setMany(PAGE) } }}><DialogContent tabIndex={-1} onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }} className="flex h-[86dvh] w-[calc(100vw-48px)] flex-col gap-3 rounded-xl p-4 max-md:w-[calc(100vw-24px)] sm:max-w-[1080px]" aria-describedby={undefined}>
    <div className="flex shrink-0 items-start gap-2 pr-9"><DialogTitle className="flex h-8 items-center text-lg font-semibold">Archive</DialogTitle><Sift pick={pick} chips={chips} onPick={p => { setPick(p); setMany(PAGE) }} /></div>
    <div className="quiet -m-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-1">{shown.length ? <div className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2.5 *:w-full!">{shown.slice(0, many).map(story)}</div> : <p className="p-6 text-center text-muted-foreground">Nothing matches.</p>}
      {shown.length > many && <Button variant="ghost" className="self-center text-muted-foreground" onClick={() => setMany(n => n + PAGE)}>Show more</Button>}</div></DialogContent></Dialog>
}

const tile = "h-54 w-35 shrink-0 snap-start overflow-hidden rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
/* done first, so green grows from the left */
const FILL = [["approved", "bg-(--ok)"], ["changes", "bg-white/50"], ["review", "bg-white"], ["changing", "moving"]] as const
/** One project: its picture, its name, and where it stands. It plays while you point at it, and right-click has the rest. */
function Story({ p, home, act, onOpen }: { p: Project; home?: S; act: Act; onOpen: () => void }) {
  const [over, setOver] = useState(false), cuts = newest(p), face = poster(p), sign = signOf(p), s = standing(p), due = s.status === "approved" ? undefined : nextDue(p), working = s.status === "changing" || s.status === "started"
  return <ContextMenu><ContextMenuTrigger asChild><button type="button" data-project={p.id} aria-label={`Open ${p.name}, ${sign?.says ?? s.text}`} onClick={onOpen} onPointerEnter={e => e.pointerType === "mouse" && setOver(true)} onPointerLeave={() => setOver(false)} className={cn(tile, "dark relative bg-neutral-800 text-left text-white")}>
    {face?.src ? <Shot cut={face} className={cn("absolute inset-0 size-full", p.halt && "opacity-60 grayscale")} /> : <span className={cn("absolute inset-0 grid place-items-center text-white/25", working && "starting")}>{!working && <Clapperboard className="mb-8 size-6" strokeWidth={1.5} />}</span>}
    {over && face?.type === "video" && face.src && !p.halt && <video src={face.src} autoPlay muted loop playsInline className="absolute inset-0 size-full" />}
    <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/90 via-black/35 via-40% to-transparent" />
    {working && !p.halt && <span className="absolute top-2 right-2 rounded-full bg-black/60 p-1 backdrop-blur-sm"><Cat live className="size-4.5" /></span>}
    <span className="absolute inset-x-2.5 bottom-2.5 flex flex-col gap-0.5">{home && <Logo src={home.logo} name={home.name} className="mb-1 size-6 rounded-md" />}<b className="line-clamp-3 text-sm leading-4 font-semibold text-balance">{p.name}</b>
      <span className="flex items-center gap-1 text-xs text-white/80">{sign && !p.archived && <Badge s={sign} className="size-3.5 [&_svg]:size-2.5" />}{due && !p.halt && days(due) >= 0 ? `Due ${named(due).replace(/^To/, "to")}` : p.archived && !p.halt ? named(p.at) : p.halt || !cuts.length ? s.text : sign && s.status !== "review" ? sign.says : s.text}</span>
      {cuts.length > 1 && !p.halt && s.status !== "approved" && <span role="img" aria-label={s.text} className="mt-1 flex h-1 gap-0.5 overflow-hidden rounded-full">{FILL.map(([id, fill]) => { const n = cuts.filter(c => c.status === id).length; return n > 0 && <i key={id} className={fill} style={{ flexGrow: n }} /> })}</span>}</span>
  </button></ContextMenuTrigger><MenuBody m={{ name: p.name, groups: [projectItems(p, act)] }} /></ContextMenu>
}

function Group({ name, list, two, row }: { name: string; list: Project[]; two?: boolean; row: (p: Project) => React.ReactNode }) {
  const [all, setAll] = useState(false), show = list.length < 6 ? list.length : 4 /* never hides just one */
  return list.length > 0 && <section aria-label={name} className="@container flex flex-col gap-2"><h2 className="font-semibold">{name}</h2><ul className={cn("grid gap-1.5", two && "@xl:grid-cols-2")}>{(all ? list : list.slice(0, show)).map(row)}</ul>
    {list.length > show && <Button variant="ghost" size="sm" aria-expanded={all} className="-ml-2 self-start text-muted-foreground" onClick={() => setAll(!all)}>{all ? "Show less" : `${list.length - show} more`}</Button>}</section>
}
const Small = ({ p, className }: { p?: Project; className?: string }) => { const c = p && poster(p); return c?.src ? <Shot cut={c} className={cn("h-11 w-8 shrink-0 rounded-md", className)} /> : <span className={cn("grid h-11 w-8 shrink-0 place-items-center rounded-md bg-foreground/10 text-muted-foreground", className)}><Clapperboard className="size-4" /></span> }
/* red once it is late, amber today and tomorrow, and quiet before that */
const Due = ({ t }: { t: number }) => { const n = days(t); return <span className={cn("rounded-md text-xs font-medium", n < 0 ? "bg-(--bad)/12 px-1.5 py-0.5 text-(--bad-ink)" : n < 2 ? "bg-(--soon)/15 px-1.5 py-0.5 text-(--soon-ink)" : "font-normal text-muted-foreground")}>{n < 0 ? `${-n} day${n < -1 ? "s" : ""} late` : `Due ${named(t).replace(/^To/, "to")}`}</span> }
/** Yours: the project, what it needs, and the button that does it. */
function Turn({ p, home, act, onOpen }: { p: Project; home?: S; act: Act; onOpen: () => void }) {
  const due = nextDue(p), sign = signOf(p), failed = p.halt === "failed", n = newest(p).filter(c => c.status === "review").length
  return <li data-turn={p.id} className="group/turn relative flex items-center gap-3 rounded-lg bg-muted/70 p-2 pr-2.5 dark:bg-muted/60"><button type="button" aria-label={`Open ${p.name}`} onClick={onOpen} className="absolute inset-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring" />
    <span className="pointer-events-none relative shrink-0"><Small p={p} />{sign && <Badge s={sign} className="absolute -right-1 -bottom-1 ring-2 ring-muted" />}</span>
    <div className="pointer-events-none min-w-0 flex-1"><h3 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium">{home && <Logo src={home.logo} name={home.name} className="size-4 rounded" />}<span className="group-hover/turn:underline underline-offset-3">{p.name}</span>{due && <Due t={due} />}</h3><p className="text-sm text-muted-foreground">{failed ? standing(p).text : n ? `${things(p, n)} ready to check` : standing(p).text}</p></div>
    <span className="relative shrink-0">{failed ? <Button size="sm" onClick={() => void act.again(p.id)}>Try again</Button> : <Button size="sm" onClick={onOpen}>{n ? "Review" : "Answer"}</Button>}</span></li>
}
/** Somebody else's: who has it comes first, then what they have to do and on which project. */
const Theirs = ({ p, home, who, onOpen }: { p: Project; home?: S; /** left out while raea has it */ who?: { name: string; pic: string }; onOpen: () => void }) => { const n = newest(p).filter(c => c.status === (who ? "review" : "changing")).length
  return <li data-turn={p.id} className="group/turn relative flex items-center gap-2.5 rounded-lg p-2 ring-1 ring-border ring-inset"><button type="button" aria-label={`Open ${p.name}`} onClick={onOpen} className="absolute inset-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring" />
    {who ? <Pic f={who} className="size-8" /> : <Cat live className="size-8" />}
    <div className="pointer-events-none min-w-0 flex-1"><h3 className="truncate font-medium">{who?.name ?? "raea"}</h3><p className="truncate text-sm text-muted-foreground">{who ? n ? `${things(p, n)} to check` : "Has to answer" : n ? `Changing ${things(p, n)}` : "Making the first cuts"}</p><p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">{home && <Logo src={home.logo} name={home.name} className="size-3.5 rounded-sm" />}<span className="truncate group-hover/turn:underline">{p.name}</span></p></div><Small p={p} className="pointer-events-none" /></li> }

const DID: Record<Moment["did"], string> = { started: "Started", approved: "approved it", changes: "asked for changes", delivered: "Delivered", said: "" }
/** What happened, newest first: one entry a project a day, with everything that was done to it that day. */
function Feed({ list, projects, home, onOpen }: { list: Moment[]; projects: Project[]; home?: (id: string) => S | undefined; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false), entries = useMemo(() => { const m = new Map<string, Moment[]>(); for (const x of list) { const k = `${named(x.at)}|${x.project}`; m.set(k, [...(m.get(k) ?? []), x]) } return [...m.values()] }, [list]), shown = all ? entries : entries.slice(0, 12)
  if (!entries.length) return null
  return <div aria-label="Timeline" role="feed" className="flex flex-col gap-5 pt-1">{[...new Set(shown.map(e => named(e[0].at)))].map(d => <section key={d} aria-label={d} className="flex flex-col gap-3"><h3 className="text-xs font-medium text-muted-foreground">{d}</h3>
    <ol className="flex flex-col">{shown.filter(e => named(e[0].at) === d).map(e => { const p = projects.find(x => x.id === e[0].project), h = home?.(e[0].space)
      return <li key={e[0].id} className="group/entry relative flex gap-3 pb-5 not-last:before:absolute not-last:before:top-12 not-last:before:bottom-1 not-last:before:left-4 not-last:before:w-px not-last:before:bg-border last:pb-0"><Small p={p} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5"><h4 className="flex max-w-full items-center gap-1.5 font-medium">{h && <Logo src={h.logo} name={h.name} className="size-4 rounded" />}<button type="button" onClick={() => onOpen(e[0].project)} className="truncate rounded outline-none hover:underline underline-offset-3 focus-visible:ring-3 focus-visible:ring-ring">{e[0].name}</button></h4>
          {e.map(m => m.did === "said" ? <Comment key={m.id} who={m.who!} text={m.text!} onOpen={() => onOpen(m.project)} /> : <div key={m.id} className="flex max-w-full items-start gap-2 text-sm">{m.who ? <Pic f={m.who} className="mt-px size-4.5 [&>span]:text-[8px]" /> : null}<div className="min-w-0"><p>{m.who && <b className="font-medium">{m.who.name} </b>}<span className={cn(m.who && "text-muted-foreground")}>{DID[m.did]}</span><span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{hour(m.at)}</span></p>{m.text && <p className="line-clamp-2 max-w-xl text-pretty text-muted-foreground">{m.text}</p>}</div></div>)}</div></li> })}</ol></section>)}
    {entries.length > 12 && <Button variant="ghost" size="sm" aria-expanded={all} className="self-center text-muted-foreground" onClick={() => setAll(!all)}>{all ? "Show less" : "Show earlier"}</Button>}</div>
}
