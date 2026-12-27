// The workspace's workflows as one drawing (tree.ts): read it by looking, one part at a time by pressing it; change it by
// saying what should change, or by hand. Nothing changes for a project until it is saved, and a save is a version.
import { useEffect, useRef, useState } from "react"
import { ArrowUp, CalendarClock, CalendarDays, Check, CirclePause, Copy, FileText, Link2, List, AlignLeft, Mail, MessageSquare, Paperclip, Pencil, Play, Plus, Send, Trash2, Type, UserRound, Users, Webhook, X, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { Canvas, type Hand } from "./canvas"
import { Cat, Pic } from "./cat"
import type { Live, Person, Question, Space } from "./live"
import type { Project } from "./model"
import { IconButton, Logo, Shot } from "./parts"
import type { Ask, Kind } from "./start"
import { learnedAt, type Lesson } from "./lessons"
import { FORM, huesOf, lookOf, stepPic } from "./looks"
import { Mark } from "./settings"
import { addStep, change, draw as lay, dropStep, newMade, newStop, now, setStep, tidy, unfinished, type Draft, type Goes, type Node, type Step, type Version, type Workflow } from "./tree"
import { since } from "./when"
/** words written for the agent (a file, a command) stay in the open step, not on its card */
const CODE = /`|\b[\w-]+\.(tsx?|js|md|json)\b/

const KINDS: Record<Kind, [string, LucideIcon]> = { long: ["Long answer", AlignLeft], text: ["Short answer", Type], choice: ["Pick one", List], file: ["Files", Paperclip], document: ["Document", FileText], date: ["Date", CalendarDays], url: ["Link", Link2], email: ["Email", Mail] }
const First = (t: string) => t.replace(/^./, c => c.toUpperCase())
const APPS: Record<string, string> = { clickup: "ClickUp", github: "GitHub", none: "raea" }, app = (id: string) => APPS[id] ?? First(id)
const every = (r: string) => { const m = r.match(/(\d+)([hdwmy])/); if (!m) return ""; const u = { h: "hour", d: "day", w: "week", m: "month", y: "year" }[m[2]]!; return m[1] === "1" ? `Every ${u}` : `Every ${m[1]} ${u}s` }
const SIGNAL: Record<string, (v: string) => string> = { status: v => `changes to ${v}`, label: v => `is labelled ${v}`, assigned: v => `is given to ${v}`, new: () => "is added", mention: v => `mentions ${v || "raea"}`, field: v => `is set to ${v}` }
const startSays = (w: Workflow) => w.kind === "schedule" ? every(w.schedule?.repeat ?? "") || "On a day" : w.kind === "webhook" ? "Another app sends it" : w.watch ? `Something in ${app(w.watch.app)} ${SIGNAL[w.watch.signal]?.(w.watch.value) ?? "changes"}` : "Someone fills in the form"
const startIcon = (w: Workflow): LucideIcon => w.kind === "schedule" ? CalendarClock : w.kind === "webhook" ? Webhook : w.watch ? List : FileText
const placesOf = (w: Workflow): Goes[] => [...w.deliver, ...(w.reply.via === "none" ? [] : [w.reply])]
const placeSays = (g: Goes) => g.via === "publish" ? (g.auto ? "Posted by itself" : "Posted when somebody presses Publish") : g.via === "item" ? "Back on the task it came from" : g.via === "email" ? g.to || "Whoever filled in the form" : g.to ? `${app(g.via)}, ${g.to}` : app(g.via)
const placeIcon = (g: Goes): LucideIcon => g.via === "email" ? Mail : g.via === "publish" ? Send : g.via === "webhook" ? Webhook : MessageSquare

const draw = (l: Workflow[]) => lay(l, w => lookOf(w.name).family)
/** the ones that are an app show its own logo */
const APP: Record<string, string> = { drive: "googledrive" }, logo = (via: string) => /^(email|publish|item|webhook|none)$/.test(via) ? "" : `https://logos.composio.dev/api/${APP[via] ?? via}`

type Props = { /** what raea has learned, by the step it is about */ learned: () => Promise<Lesson[]>; onLearned: () => void; trees: Workflow[]; first?: string; spaces: Space[]; people: Person[]; projects: Project[]; /** what isn't saved yet, kept while you look at something else */ draft: Draft; setDraft: (u: (d: Draft) => Draft) => void; act: Live; onOpen: (id?: string) => void }
export function Workflows({ learned, onLearned, trees, first, spaces, people, projects, draft, setDraft, act, onOpen }: Props) {
  const [open, setOpen] = useState(first), [edit, setEdit] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(""), [wide, setWide] = useState(innerWidth >= 1180), [lessons, setLessons] = useState<Lesson[]>([])
  useEffect(() => { let on = true; learned().then(l => { if (on) setLessons(l) }, () => { }); return () => { on = false } }, [])
  const hand = useRef<Hand>(null), l = now(trees, draft), d = draw(l), at = d.nodes.find(n => n.id === open), changed = Object.keys(draft).length > 0, bad = unfinished(trees, draft), side = wide && !!at
  useEffect(() => { const on = () => setWide(innerWidth >= 1180); addEventListener("resize", on); return () => removeEventListener("resize", on) }, [])
  useEffect(() => { if (at) hand.current?.show({ x: at.x - at.w / 2, y: at.y, w: at.w, h: at.h }); else hand.current?.rest() }, [open, wide])
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setOpen(undefined) }; addEventListener("keydown", esc); return () => removeEventListener("keydown", esc) }, [])
  /* what isn't saved is not lost by closing the page without being asked */
  useEffect(() => { if (!changed) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", stay); return () => removeEventListener("beforeunload", stay) }, [changed])
  const pick = (id?: string) => { setOpen(o => o === id ? undefined : id); setEdit(false); onOpen(trees.some(w => w.id === id) ? id : undefined) }
  const run = async (go: () => Promise<unknown>) => { setBusy(true); setWrong(""); try { await go(); return true } catch (e) { setWrong(e instanceof Error ? e.message : String(e)); return false } finally { setBusy(false) } }
  const save = () => bad ? (setOpen(bad), setEdit(true)) : void run(async () => { await act.save(tidy(draft)); setDraft(() => ({})); setEdit(false) })
  const hues = huesOf(l), hue = (id: string) => hues.get(id)!, going = (id: string) => projects.some(p => p.flow === id && !p.archived && p.brief !== undefined && !p.halt), lit = at?.on
  return <div className="relative h-full overflow-hidden">
    <Canvas w={d.w} h={d.h} clear={{ top: 84, right: side ? 456 : 24, bottom: !wide && at ? 96 + innerHeight * 0.5 : 108, left: 24 }} hand={hand} label="Workflow">{far => <div className={cn("contents", far && "far")}>
      {d.frames.map(f => <div key={f.name} aria-hidden className="absolute rounded-[32px] bg-foreground/[0.04] ring-1 ring-foreground/[0.06]" style={{ left: f.x, top: f.y, width: f.w, height: f.h }}><b className="family absolute top-4 left-5 font-semibold text-muted-foreground">{f.name}</b></div>)}
      <svg aria-hidden width={d.w} height={d.h} className="absolute inset-0 overflow-visible"><defs><marker id="back" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M2 1 8 5l-6 4" fill="none" stroke="context-stroke" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></marker></defs>
        {d.lines.map(x => <path key={x.id} d={x.d} fill="none" stroke={hue(x.id)} strokeWidth={4} strokeLinecap="round" className="transition-opacity duration-300" opacity={(lit && !lit.includes(x.id)) || l.find(w => w.id === x.id)?.paused ? 0.15 : 1} />)}
        {d.lines.filter(x => going(x.id) && (!lit || lit.includes(x.id))).map(x => <path key={x.id} d={x.d} fill="none" stroke="white" strokeWidth={4} strokeLinecap="round" className="flow" />)}
        {d.ways.filter(w => open ? w.from === open || w.to === open : w.calm).map(w => <path key={w.id} d={w.d} fill="none" stroke="var(--muted-foreground)" strokeWidth={3} strokeDasharray="8 9" strokeLinecap="round" markerEnd="url(#back)" />)}</svg>
      {d.nodes.map(n => <Spot key={n.id} n={n} l={l} learned={n.step ? n.on.flatMap(i => learnedAt(lessons, i, n.step!.name)).length : 0} hue={hue(n.on[0])} spaces={spaces} people={people} projects={projects} open={open === n.id} dim={!!lit && !n.on.some(i => lit.includes(i))} onOpen={() => pick(n.id)} onSee={() => hand.current?.show({ x: n.x - n.w / 2, y: n.y, w: n.w, h: n.h })} />)}</div>}</Canvas>

    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-14 items-center gap-2 bg-gradient-to-b from-background to-transparent px-5 max-md:px-3"><h1 className="flex-1 text-xl font-semibold tracking-tight">Workflow</h1>
      <div className="pointer-events-auto flex items-center gap-2">{changed ? <><Button variant="secondary" disabled={busy} onClick={() => { setDraft(() => ({})); setWrong(""); if (!draw(trees).nodes.some(n => n.id === open)) setOpen(undefined) }}>Undo</Button><Button disabled={busy} onClick={save}>Save</Button></>
        : trees[0] && <IconButton name="Add a workflow" variant="secondary" disabled={busy} onClick={() => void run(async () => { const id = await act.make("New workflow", l.find(w => w.id === at?.on[0]) ?? trees[0]); setOpen(id); setEdit(true) })}><Plus /></IconButton>}</div></header>

    {at && <aside key={open} aria-label={nameOf(at, l)} className="quiet absolute top-[72px] right-6 bottom-6 z-20 w-[416px] overflow-y-auto rounded-3xl bg-popover p-5 shadow-xl ring-1 ring-foreground/10 max-[1179px]:inset-x-3 max-[1179px]:top-auto max-[1179px]:bottom-[88px] max-[1179px]:max-h-[56%] max-[1179px]:w-auto max-sm:p-4">
      <div className="sticky top-0 z-10 flex h-0 justify-end gap-1 *:-mt-1.5 *:bg-popover">{(at.kind === "work" || at.kind === "step") && <IconButton name={edit ? "Done" : "Change by hand"} side="top" onClick={() => setEdit(!edit)}>{edit ? <Check /> : <Pencil />}</IconButton>}<IconButton name="Close" side="top" onClick={() => pick(open)}><X /></IconButton></div>
      {edit ? <Hands n={at} l={l} trees={trees} draft={draft} people={people} setDraft={setDraft} onOpen={setOpen} /> : <Read n={at} l={l} lessons={lessons} onLearned={onLearned} spaces={spaces} people={people} act={act} clean={!draft[at.id]} run={run} />}</aside>}

    <Say l={l} trees={trees} at={at} side={side} changed={changed} wrong={wrong} act={act} onDraft={(id, p) => { setDraft(x => change(trees, x, id, p)); setWrong("") }} /></div>
}

const nameOf = (n: Node, l: Workflow[]) => { const w = l.find(w => w.id === n.on[0])!; return n.kind === "start" ? "How work comes in" : n.kind === "form" ? "Enough to start?" : n.kind === "end" ? "Where it goes" : n.kind === "work" ? w.name || "New workflow" : n.step!.name || "New step" }
const whoOf = (who: string, people: Person[]) => who === "assignee" ? { name: "Whoever started it", pic: "" } : who === "link" ? { name: "Anyone with the review link", pic: "" } : /^(agent|mcp):/.test(who) ? { name: "Another agent", pic: "" } : { name: people.find(p => p.email === who)?.name ?? who, pic: people.find(p => p.email === who)?.pic ?? "" }

const Who = ({ who, f, className }: { who: string; f: { name: string; pic: string }; className: string }) => who === "assignee" || who === "link" ? <span className={cn("grid shrink-0 place-items-center rounded-full bg-muted", className)}>{who === "link" ? <Users className="size-1/2" /> : <UserRound className="size-1/2" />}</span> : /^(agent|mcp):/.test(who) ? <Cat className={cn("shrink-0", className)} /> : <Pic f={f} className={className} />

/** One part. A workflow has the last thing it made, a step what it makes, a person their face. */
function Spot({ n, l, learned, hue, spaces, people, projects, open, dim, onOpen, onSee }: { n: Node; l: Workflow[]; learned: number; hue: string; spaces: Space[]; people: Person[]; projects: Project[]; open: boolean; dim: boolean; onOpen: () => void; onSee: () => void }) {
  const w = l.find(w => w.id === n.on[0])!, s = n.step, base = { type: "button" as const, "data-part": n.id, "aria-expanded": open, "aria-label": nameOf(n, l), onClick: onOpen, onFocus: (e: React.FocusEvent) => { if (e.target.matches(":focus-visible")) onSee() }, style: { left: n.x - n.w / 2, top: n.y, width: n.w, height: n.h } }
  const box = cn("spot absolute overflow-hidden rounded-3xl bg-card text-left shadow-[0_10px_30px_-14px_rgb(0_0_0/.55)] ring-1 ring-foreground/14 outline-none transition-[opacity,box-shadow] duration-300 hover:ring-2 hover:ring-foreground/35 focus-visible:ring-4 focus-visible:ring-ring", open && "ring-3! ring-foreground!", dim && "opacity-25"), pill = cn(box, "flex items-center gap-2.5 rounded-full px-3"), name = "name line-clamp-2 min-w-0 flex-1 font-semibold"
  const round = (I: LucideIcon, k = "") => <span key={k} className="grid size-9 shrink-0 place-items-center rounded-full bg-muted"><I className="size-5" /></span>
  if (n.kind === "start") return <button {...base} className={pill}>{round(startIcon(w))}<span className={name}>{startSays(w)}</span></button>
  if (n.kind === "end") { const g = placesOf(w); return <button {...base} className={pill}>{g.length ? <>{logo(g[0].via) ? <span className="grid size-9 shrink-0 place-items-center"><Mark src={logo(g[0].via)} name={app(g[0].via)} className="size-7" /></span> : round(placeIcon(g[0]))}<span className={name}>{placeSays(g[0])}{g.length > 1 && `, and ${g.length - 1} more`}</span></> : <><Cat color="#b9b9c0" className="size-9 shrink-0" /><span className={name}>Stays in the project</span></>}</button> }
  if (s?.kind === "person") { const f = whoOf(s.who, people); return <button {...base} className={pill}><Who who={s.who} f={f} className="size-11" /><span className={name}>{nameOf(n, l)}</span></button> }
  /* the picture of what is done here, and the cat that does it: awake in the workflow's colour while there is work */
  if (s || n.kind === "form") { const pic = s ? stepPic(s.name, s.kind === "agent" && !CODE.test(s.makes) ? s.makes : "") : FORM, on = !!s && l.some(w => n.on.includes(w.id) && w.steps?.filter(x => x.kind === "agent").length === 1 && projects.some(p => p.flow === w.id && !p.archived && p.brief !== undefined && !p.halt))
    return <button {...base} className={cn(box, "flex flex-col")}><span className="relative block min-h-0 w-full flex-1 overflow-hidden bg-muted">{pic && <img src={pic} alt="" className="size-full" />}<span className={cn("absolute rounded-full", pic ? "top-3 right-3 bg-black/60 p-1.5" : "top-1/2 left-1/2 -translate-1/2")}><Cat color={on ? hue : "#b9b9c0"} live={on} className={pic ? "size-7" : "size-14"} /></span></span>
      <span className="flex w-full items-center gap-2.5 px-4 py-3"><span className={name}>{nameOf(n, l)}</span>{learned > 0 && <span className="near shrink-0 text-base text-muted-foreground">{learned} learned</span>}</span></button> }
  const mine = projects.filter(p => p.flow === w.id && !p.archived), working = mine.filter(p => p.brief !== undefined && !p.halt).length, last = projects.filter(p => p.flow === w.id && p.cuts.length).sort((a, b) => b.at - a.at)[0]?.cuts.at(-1), client = spaces.find(c => c.id === w.client), cover = lookOf(w.name).pic
  return <button {...base} className={cn(box, "flex flex-col", w.paused && !dim && "opacity-60")}><span className="relative block min-h-0 w-full flex-1 overflow-hidden bg-muted">{cover ? <img src={cover} alt="" className="size-full" /> : last ? <Shot cut={last} className="size-full object-cover" /> : <span className="grid size-full place-items-center"><Cat className="size-12" /></span>}
      {(working > 0 || w.paused) && <span className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-black/60 py-1 pr-3 pl-1.5 text-sm font-medium text-white">{w.paused ? <><CirclePause className="ml-1 size-4" />On hold</> : <><Cat color={hue} live className="size-5.5" />{working} working</>}</span>}</span>
    <span className="flex w-full items-center gap-2.5 px-4 pt-3 pb-4"><span className={name}>{nameOf(n, l)}</span>{client && <Logo src={client.logo} name={client.name} className="size-6" />}</span><span aria-hidden className="absolute inset-x-0 bottom-0 h-1.5" style={{ background: hue }} /></button>
}

const Bit = ({ name, children }: { name: string; children: React.ReactNode }) => <section className="flex flex-col gap-2.5"><h3 className="text-base font-medium text-muted-foreground">{name}</h3>{children}</section>
const Row = ({ I, children, end }: { I: LucideIcon; children: React.ReactNode; end?: React.ReactNode }) => <li className="flex items-start gap-2.5"><I className="mt-1 size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 text-lg leading-6">{children}</span>{end}</li>

/** What one part is about, to read. */
function Read({ n, l, lessons, onLearned, spaces, people, act, clean, run }: { n: Node; l: Workflow[]; lessons: Lesson[]; onLearned: () => void; spaces: Space[]; people: Person[]; act: Live; clean: boolean; run: (go: () => Promise<unknown>) => Promise<boolean> }) {
  const w = l.find(w => w.id === n.on[0])!, s = n.step, ws = l.filter(w => n.on.includes(w.id)), body = "flex flex-col gap-5", known = s ? n.on.flatMap(i => learnedAt(lessons, i, s.name)) : []
  const Picture = ({ src }: { src?: string }) => src ? <img src={src} alt="" className="mt-10 aspect-[2/1] w-full rounded-xl max-[1179px]:hidden" /> : null
  const title = (says?: string) => <div className="flex flex-col gap-2"><h2 className="pr-20 text-xl leading-6 font-semibold tracking-tight text-balance">{nameOf(n, l)}</h2>{says && <p className="text-lg leading-6 text-pretty">{says}</p>}</div>
  if (n.kind === "start") return <div className={body}>{title(startSays(w) + ".")}{ws.some(w => w.url) && <Bit name={w.kind === "form" ? "Its form" : "Where to send it"}><ul className="flex flex-col gap-1">{ws.filter(w => w.url).map(w => <Address key={w.id} name={w.name} url={w.url!} />)}</ul></Bit>}</div>
  if (n.kind === "form") return <div className={body}><Picture src={FORM} />{title("raea reads what came in before any work starts. If something it needs is missing, it goes back to whoever sent it.")}{ws.map(w => <Asks key={w.id} name={ws.length > 1 ? w.name : "What it asks for"} l={w.input ?? []} />)}</div>
  if (n.kind === "end") { const g = placesOf(w); return <div className={body}>{title(g.length ? undefined : "Finished work stays in the project until somebody takes it from there.")}{g.length > 0 && <ul className="flex flex-col gap-2.5">{g.map((x, i) => <Row key={i} I={placeIcon(x)}>{placeSays(x)}</Row>)}</ul>}</div> }
  if (s?.kind === "person") { const f = whoOf(s.who, people); return <div className={body}>{title(s.decides === "fill" ? "Work waits here for answers." : "Work waits here for a yes. A no goes back with what was said.")}<p className="flex items-center gap-2.5 text-lg"><Who who={s.who} f={f} className="size-8" />{f.name}</p>{s.questions.length > 0 && <Asks name="Asked here" l={s.questions} />}</div> }
  if (s) return <div className={body}><Picture src={stepPic(s.name, s.makes)} />{title(CODE.test(s.makes) ? undefined : s.makes)}{s.checks.length > 0 && <Bit name="Has to be true"><ul className="flex flex-col gap-2.5">{s.checks.map(c => <Row key={c} I={Check}>{c}</Row>)}</ul></Bit>}{s.onFail === "stop" && <p className="text-lg leading-6">If it can’t be, work stops and somebody is asked.</p>}{known.length > 0 && <Bit name="Learned here"><ul className="flex flex-col gap-2.5">{known.map(x => { const c = spaces.find(c => c.id === x.where.client); return <li key={x.id} className="flex items-start gap-2.5 text-lg leading-6">{c ? <Logo src={c.logo} name={c.name} className="mt-0.5 size-5 rounded-md" /> : <Cat className="mt-0.5 size-5" />}<span className="min-w-0 flex-1">{x.says}</span></li> })}</ul><Button variant="ghost" className="-ml-3 self-start text-muted-foreground" onClick={onLearned}>Everything it has learned</Button></Bit>}</div>
  const client = spaces.find(c => c.id === w.client)
  return <div className={body}><Picture src={lookOf(w.name).pic} />{title()}{client && <p className="flex items-center gap-2.5 text-lg"><Logo src={client.logo} name={client.name} className="size-6" />Only for {client.name}</p>}
    {w.note && <Bit name="Told every time"><p className="text-lg leading-6 whitespace-pre-wrap">{w.note}</p></Bit>}<Asks name="Its form" l={w.input ?? []} />{clean && <Versions key={w.name + JSON.stringify(w.steps)} w={w} act={act} run={run} />}</div>
}
const Asks = ({ name, l }: { name: string; l: Ask[] }) => l.length > 0 && <Bit name={name}><ul className="flex flex-col gap-2.5">{l.map(a => <Row key={a.key} I={KINDS[a.type]?.[1] ?? Type} end={a.required ? <span className="shrink-0 text-base leading-6 text-muted-foreground">Needed</span> : undefined}>{a.label}{a.type === "choice" && !!a.options?.length && <span className="block text-base leading-4.5 text-muted-foreground">{a.options.slice(0, 6).join(", ")}{a.options.length > 6 && `, and ${a.options.length - 6} more`}</span>}</Row>)}</ul></Bit>
function Address({ name, url }: { name: string; url: string }) {
  const [done, setDone] = useState(false)
  return <li><button type="button" onClick={() => void navigator.clipboard.writeText(url).then(() => setDone(true), () => { })} className="-mx-2 flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-lg outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">{done ? <Check className="size-4" /> : <Copy className="size-4 text-muted-foreground" />}<span className="min-w-0 flex-1 truncate">{done ? "Link copied" : name}</span></button></li>
}
/** As it was, each time it was saved. Going back is a save too, so nothing is lost by it. */
function Versions({ w, act, run }: { w: Workflow; act: Live; run: (go: () => Promise<unknown>) => Promise<boolean> }) {
  const [l, setL] = useState<Version[]>([]), [all, setAll] = useState(false)
  useEffect(() => { let on = true; act.versions(w.id).then(v => { if (on) setL(v) }, () => { }); return () => { on = false } }, [w.id])
  if (l.length < 2) return null
  return <Bit name="Versions"><ul className="flex flex-col gap-1">{l.slice(0, all ? undefined : 4).map((v, i) => <li key={v.n} className="flex min-h-8 items-center gap-2.5 text-lg"><span className="min-w-0 flex-1 truncate">{v.n}<span className="ml-3 text-base text-muted-foreground">{First(since(v.at))}</span></span>{i === 0 ? <span className="text-base text-muted-foreground">Now</span> : <Button variant="ghost" size="sm" onClick={() => void run(() => act.restore(w.id, v.n))}>Go back to this</Button>}</li>)}</ul>{l.length > 4 && !all && <Button variant="ghost" className="-ml-3 self-start" onClick={() => setAll(true)}>Show all {l.length}</Button>}</Bit>
}

/** The same part, to change by hand. */
function Hands({ n, l, trees, draft, people, setDraft, onOpen }: { n: Node; l: Workflow[]; trees: Workflow[]; draft: Draft; people: Person[]; setDraft: (u: (d: Draft) => Draft) => void; onOpen: (id?: string) => void }) {
  const w = l.find(w => w.id === n.on[0])!, s = n.step, body = "flex flex-col gap-5 pt-11", big = "h-9 text-base!"
  const after = (x: Step) => { setDraft(d => addStep(trees, d, w.id, x, s)); onOpen(`${w.id}/${x.id}`) }, set = (x: Parameters<typeof setStep>[3]) => setDraft(d => setStep(trees, d, n, x)), put = (p: Partial<Workflow>) => setDraft(d => change(trees, d, w.id, p))
  const add = <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" className="-ml-3 px-2.5"><Plus />{s ? "Add after this" : "Add a first step"}</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-56"><DropdownMenuItem onSelect={() => after(newMade("", ""))}><Cat className="size-4" />Something raea does</DropdownMenuItem><DropdownMenuItem onSelect={() => after(newStop(""))}><Check />A person decides</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
  const field = (id: string, name: string, x: React.ReactNode) => <Field><FieldLabel htmlFor={id}>{name}</FieldLabel>{x}</Field>
  if (s) return <div className={body}>{field("name", "Name", <Input id="name" autoFocus={!s.name} value={s.name} maxLength={60} onChange={e => set({ name: e.target.value })} className={big} />)}
    {s.kind === "agent" ? <>{field("makes", "What it makes", <Textarea id="makes" value={s.makes} maxLength={160} onChange={e => set({ makes: e.target.value })} className="min-h-24 text-base!" />)}
      {field("check-0", "Has to be true", <ul className="flex flex-col gap-2">{[...s.checks, ...(s.checks.length < 8 ? [""] : [])].map((c, i) => <li key={i} className="flex items-start gap-1"><Textarea id={`check-${i}`} aria-label={`Check ${i + 1}`} value={c} maxLength={120} placeholder={i === s.checks.length ? "Add one" : ""} rows={1} onChange={e => set({ checks: i === s.checks.length ? [...s.checks, e.target.value] : s.checks.map((x, y) => y === i ? e.target.value : x) })} className="min-h-9 text-base!" />{i < s.checks.length && <IconButton name="Remove" side="top" onClick={() => set({ checks: s.checks.filter((_, y) => y !== i) })}><X /></IconButton>}</li>)}</ul>)}
      <label className="flex min-h-8 cursor-pointer items-center justify-between gap-3 text-base font-medium">Stop and ask if it can’t be<Switch checked={s.onFail === "stop"} onCheckedChange={v => set({ onFail: v ? "stop" : "retry" })} /></label></>
      : field("who", "Who decides", <Select value={s.who} onValueChange={who => set({ who })}><SelectTrigger id="who" className="h-9! w-full text-base"><SelectValue /></SelectTrigger><SelectContent>{[...new Set(["assignee", "link", ...people.map(p => p.email), s.who])].map(x => <SelectItem key={x} value={x}>{whoOf(x, people).name}</SelectItem>)}</SelectContent></Select>)}
    <div className="flex items-center justify-between">{add}<IconButton name="Remove this step" side="top" onClick={() => { setDraft(d => dropStep(trees, d, n)); onOpen(undefined) }}><Trash2 /></IconButton></div></div>
  const asks = w.input ?? [], ask = (i: number, a: Partial<Ask>) => put({ input: asks.map((x, y) => y === i ? { ...x, ...a } : x) })
  return <div className={body}>{field("name", "Name", <Input id="name" autoFocus value={w.name} maxLength={80} onChange={e => put({ name: e.target.value })} className={big} />)}
    <Bit name="Its form"><ul className="flex flex-col gap-2">{asks.map((a, i) => <li key={a.key} className="flex flex-col gap-2 rounded-xl bg-muted p-2"><div className="flex items-center gap-1"><Input aria-label="Question" value={a.label} onChange={e => ask(i, { label: e.target.value })} className={cn(big, "border-transparent bg-transparent! shadow-none")} /><IconButton name="Remove this question" side="top" onClick={() => put({ input: asks.filter((_, y) => y !== i) })}><X /></IconButton></div>
      <div className="flex items-center gap-2.5 pr-2 pl-1"><Select value={a.type} onValueChange={t => ask(i, { type: t as Kind, ...(t === "choice" && !a.options?.length && { options: ["Yes", "No"] }) })}><SelectTrigger aria-label="Kind of answer" className="flex-1 border-transparent bg-transparent! shadow-none"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(KINDS).map(([k, [name]]) => <SelectItem key={k} value={k}>{name}</SelectItem>)}</SelectContent></Select><label className="flex cursor-pointer items-center gap-2 text-base">Needed<Switch checked={a.required} onCheckedChange={required => ask(i, { required })} /></label></div>
      {a.type === "choice" && <Textarea aria-label={`Choices for ${a.label}, one a line`} value={(a.options ?? []).join("\n")} onChange={e => ask(i, { options: e.target.value.split("\n") })} className="bg-background text-base!" />}</li>)}</ul>
      <Button variant="ghost" className="-ml-3 self-start" onClick={() => put({ input: [...asks, { key: `q-${Math.random().toString(36).slice(2, 8)}`, label: "", type: "text", required: false, options: [] }] })}><Plus />Add a question</Button></Bit>
    <div className="flex items-center justify-between">{add}<Button variant="ghost" onClick={() => put({ paused: !w.paused })}>{w.paused ? <Play /> : <CirclePause />}{w.paused ? "Turn it on" : "Put it on hold"}</Button></div></div>
}

/** Say what should change. What comes back is tried on the drawing, or is a question first; saving it is still yours. */
function Say({ l, trees, at, side, changed, wrong, act, onDraft }: { l: Workflow[]; trees: Workflow[]; at?: Node; side: boolean; changed: boolean; wrong: string; act: Live; onDraft: (id: string, p: Partial<Workflow>) => void }) {
  const [text, setText] = useState(""), [on, setOn] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState(""), [which, setWhich] = useState(false), [asks, setAsks] = useState<Question[]>([]), [picks, setPicks] = useState<Record<string, string[]>>({}), talk = useRef<{ id: string; l: { role: "you" | "agent"; text: string }[] }>({ id: "", l: [] })
  const sure = at?.on.length === 1 ? at.on[0] : l.length === 1 ? l[0].id : ""
  /* what was said is about what is on screen: it goes with it */
  useEffect(() => { if (!asks.length) setSaid("") }, [at?.id, changed && !busy])
  const send = async (id = asks.length ? on : sure) => {
    const words = text.trim(); if (busy || (!words && !asks.length)) return; if (!id) { setWhich(true); return }
    if (talk.current.id !== id) talk.current = { id, l: [] }
    /* said with a step open, it is about that step */
    const ask = words && at?.step && !asks.length ? `“${at.step.name}”: ${words}` : words
    setBusy(true); setWhich(false); setSaid(""); setOn(id)
    try {
      const r = await act.ask(l.find(w => w.id === id)!, { ask, history: talk.current.l, ...(asks.length && { answers: Object.fromEntries(asks.map(q => [q.label, q.multi ? picks[q.id] ?? [] : picks[q.id]?.[0] ?? ""])) }) })
      if (ask) talk.current.l.push({ role: "you", text: ask }); talk.current.l.push({ role: "agent", text: r.say })
      setText(""); setSaid(r.say); setPicks({}); setAsks(r.kind === "questions" ? r.questions : []); if (r.kind === "changes") onDraft(id, r.patch)
    } catch (e) { setSaid(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  const says = wrong || said, chip = (name: string, is: boolean, act: () => void) => <button key={name} type="button" aria-pressed={is} onClick={act} className={cn("min-h-8 rounded-lg px-3 py-2 text-left text-base font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50", is ? "bg-foreground text-background" : "bg-muted hover:bg-foreground/15")}>{name}</button>
  if (!trees.length) return null
  return <form onSubmit={e => { e.preventDefault(); void send() }} className={cn("absolute bottom-6 z-10", side ? "right-[464px] left-[168px]" : "left-1/2 w-[min(560px,calc(100%-32px))] -translate-x-1/2")}>
    {(says || which) && <div role="status" className="mb-2 flex w-fit max-w-full flex-col gap-2.5 rounded-xl bg-popover px-3 py-3 text-base leading-5 shadow-lg ring-1 ring-foreground/10">{which ? <><b className="font-medium">Which one?</b><div className="flex flex-wrap gap-2">{l.map(w => chip(w.name, false, () => void send(w.id)))}</div></> : <><p className="flex items-start gap-2.5"><Cat className="size-5 shrink-0" /><span className="min-w-0 flex-1">{says}</span></p>
      {asks.map(q => <div key={q.id} className="flex flex-col gap-2"><b className="font-medium">{q.label}</b><div className="flex flex-wrap gap-2">{q.options.map(o => { const mine = picks[q.id] ?? [], is = mine.includes(o); return chip(o, is, () => setPicks(p => ({ ...p, [q.id]: q.multi ? is ? mine.filter(x => x !== o) : [...mine, o] : [o] }))) })}</div></div>)}</>}</div>}
    <div className="flex items-center gap-2 rounded-xl bg-muted py-1.5 pr-1.5 pl-4 shadow-lg ring-1 ring-foreground/10 focus-within:ring-3 focus-within:ring-ring/50">{busy && <Cat live className="size-5" />}<input name="say" aria-label="Say what should change" placeholder={busy ? "Working it out" : at?.step ? `Change “${at.step.name || "this step"}”` : "Say what should change"} value={text} disabled={busy} onChange={e => { setText(e.target.value); setWhich(false) }} className="h-8 min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none placeholder:text-muted-foreground" /><Button type="submit" size="icon" aria-label="Send" disabled={busy || (asks.length ? !text.trim() && asks.some(q => !picks[q.id]?.length) : !text.trim())}><ArrowUp /></Button></div></form>
}
