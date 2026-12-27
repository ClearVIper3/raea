// What raea works with, to look after: who it works for, what it has learned, the folders it keeps in step, how it makes
// things and what it can put in them. A client's files are its own Assets.
import { useEffect, useMemo, useRef, useState } from "react"
import { Check, ChevronRight, FolderSync, Plus, RefreshCw, Search, Undo2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { Admin, Client, Skill, Sync } from "./admin"
import { Cat, Pic } from "./cat"
import { asked, cant, doing, trying, type Lesson } from "./lessons"
import type { Live, Person, Space } from "./live"
import { lookOf } from "./looks"
import { newest, type Project } from "./model"
import { IconButton, Logo, Off, Shot } from "./parts"
import { Mark } from "./settings"
import { Top } from "./space-head"
import { since } from "./when"

export const KINDS = { clients: "Identities", learned: "What raea has learned", synced: "Kept in step", skills: "Skills", effects: "Effects" } as const
export type KindId = keyof typeof KINDS
type Effect = { n: string; c: string; s: string }
type Catalog = { media: string; items: Effect[] }
const named = (n: string) => n.replace(/-/g, " ").replace(/^./, c => c.toUpperCase()), count = (n: number, w: string) => `${n.toLocaleString("en")} ${n === 1 ? w : w + "s"}`
const FEW = { clients: 7, learned: 5, synced: 6, skills: 6, effects: 4 }

type Props = { kind?: KindId; work: Space; spaces: Space[]; people: Person[]; projects: Project[]; act: Admin; live: Pick<Live, "follow">; go: (k?: KindId) => void; onClient: (id: string) => void; onFiles: (client: string) => void; onNew: () => void }
export function Library({ kind, work, spaces, people, projects, act, live, go, onClient, onFiles, onNew }: Props) {
  const [clients, setClients] = useState<Client[]>(), [skills, setSkills] = useState<Skill[]>(), [syncs, setSyncs] = useState<Sync[]>(), [lessons, setLessons] = useState<Lesson[]>(), [cat, setCat] = useState<Catalog>(), [skill, setSkill] = useState<{ id?: string; name: string; instructions: string }>(), [adding, setAdding] = useState(false), [q, setQ] = useState(""), [group, setGroup] = useState(""), [why, setWhy] = useState(""), say = (e: unknown) => setWhy(e instanceof Error ? e.message : String(e))
  const read = { skills: () => act.skills().then(setSkills), syncs: () => act.syncs().then(setSyncs), lessons: () => act.lessons().then(setLessons) }
  useEffect(() => { void read.skills().catch(say); void read.syncs().catch(say); void read.lessons().catch(say); void act.clients().then(setClients, () => { }); void import("/effectscatalog.js").then(m => setCat(m.default), () => { }) }, [])
  useEffect(() => { setQ(""); setGroup("") }, [kind])
  /* what is on its way in is looked at again until it is there */
  const coming = !!syncs?.some(s => BUSY.test(s.status)); useEffect(() => { if (!coming) return; const t = setInterval(() => void read.syncs().catch(() => { }), 6000); return () => clearInterval(t) }, [coming])
  const has = (...t: string[]) => t.join(" ").toLowerCase().includes(q.trim().toLowerCase()), groups = useMemo(() => [...new Set(cat?.items.map(e => e.c))], [cat]), pieces = cat?.items.filter(e => (!group || e.c === group) && has(e.n, e.s, e.c)) ?? []
  const kept = syncs?.filter(s => !s.once) ?? [], at = (k: KindId) => kind === k || !kind, some = <T,>(k: KindId, l: T[]) => kind ? l : l.slice(0, FEW[k]), of = (id?: string | null) => spaces.find(s => s.id === id)
  const part = (k: KindId, n: number | undefined, body: React.ReactNode, act?: React.ReactNode) => at(k) && <section key={k} aria-label={KINDS[k]} className="flex flex-col gap-4">{!kind && <header className="flex min-h-8 items-center gap-2"><h2 className="text-xl font-semibold tracking-tight">{KINDS[k]}</h2><span className="flex-1" />{act}{n !== undefined && n > FEW[k] && <Button variant="ghost" className="-mr-2 text-muted-foreground" onClick={() => go(k)}>All {n.toLocaleString("en")}<ChevronRight /></Button>}</header>}{body}</section>
  const plus = (name: string, does: () => void) => <Button variant="secondary" onClick={does}><Plus />{name}</Button>, tools: Partial<Record<KindId, React.ReactNode>> = { clients: plus("New client", onNew), synced: plus("Add a folder", () => setAdding(true)), skills: plus("New skill", () => setSkill({ name: "", instructions: "" })) }
  const find = (what: string) => <label className="flex h-8 w-56 items-center gap-2 rounded-lg bg-muted px-2.5 focus-within:ring-3 focus-within:ring-ring/50"><Search aria-hidden className="size-4 text-muted-foreground" /><input aria-label={`Search ${what}`} placeholder={`Search ${what}`} value={q} onChange={e => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
  return <div className="flex h-full flex-col">{kind && <Top title={KINDS[kind]} onBack={() => go()}>{tools[kind]}</Top>}
    <div className="quiet min-h-0 flex-1 overflow-x-hidden overflow-y-auto"><div className={cn("mx-auto flex w-full max-w-6xl flex-col gap-12 px-10 pb-20 max-lg:px-6 max-sm:px-4", kind ? "pt-3" : "pt-8 max-sm:pt-5")}>
      {!kind && <h1 className="-mb-5 text-2xl font-semibold tracking-tight">Library</h1>}{why && <p role="alert" className="sticky top-3 z-30 flex items-center gap-2 rounded-xl bg-popover py-1.5 pr-1.5 pl-4 text-sm text-(--bad-ink) shadow-lg ring-1 ring-(--bad)/40"><span className="flex-1">{why}</span><IconButton name="OK" onClick={() => setWhy("")}><X /></IconButton></p>}
      {part("clients", spaces.length, <>{kind && spaces.length > 12 && find("identities")}<ul className="grid grid-cols-[repeat(auto-fill,minmax(185px,1fr))] gap-x-5 gap-y-2 max-sm:grid-cols-2 max-sm:gap-3">{some("clients", spaces.filter(s => has(s.name))).map(s => <li key={s.id}><Pocket space={s} kit={clients?.find(c => c.id === s.id)?.kit} projects={projects} onOpen={() => onClient(s.id)} /></li>)}
        {!q && <li><Pocket space={{ ...work, id: "" }} note="Shared by every client" projects={projects} onOpen={() => onFiles("")} /></li>}</ul></>, tools.clients)}
      {part("learned", undefined, <Learned l={lessons} all={!!kind} of={of} people={people} work={work} act={act} onWhy={say} onRead={() => void read.lessons().catch(say)} set={setLessons} onAll={() => go("learned")} />)}
      {part("synced", kept.length, kept.length ? <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">{some("synced", kept).map(s => <li key={s.id}><Step s={s} into={of(s.client) ?? work} onRun={() => { setSyncs(l => l?.map(x => x.id === s.id ? { ...x, status: "syncing" } : x)); void act.resync(s).then(read.syncs).catch(e => { say(e); void read.syncs() }) }} onStop={() => void act.unsync(s).then(read.syncs).catch(say)} /></li>)}</ul> : syncs && <button type="button" onClick={() => setAdding(true)} className="panel flex items-center gap-3 rounded-2xl px-5 py-6 text-left text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring"><FolderSync className="size-5" />Keep a Drive or Air folder the same here, so new footage is ready when you are.</button>, tools.synced)}
      {part("skills", skills?.length, <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">{some("skills", skills ?? []).map(s => <li key={s.id}><Know s={s} used={spaces.filter(x => s.agents?.some(a => a.name === x.name))} onOpen={() => setSkill(s)} /></li>)}</ul>, tools.skills)}
      {part("effects", cat?.items.length, <>{kind && <div className="flex flex-wrap items-center gap-2">{find("effects")}<div className="flex flex-wrap gap-0.5">{groups.map(g => <Button key={g} size="sm" variant={group === g ? "default" : "ghost"} aria-pressed={group === g} onClick={() => setGroup(group === g ? "" : g)}>{/^(hud|ui)$/.test(g) ? g.toUpperCase() : named(g)}</Button>)}</div></div>}
        {cat && (kind ? <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-x-3 gap-y-5 max-sm:grid-cols-2">{pieces.slice(0, 120).map(e => <li key={e.n}><Piece e={e} media={cat.media} /></li>)}</ul> : <Reel cat={cat} />)}{kind && pieces.length > 120 && <p className="text-center text-sm text-muted-foreground">{pieces.length - 120} more. Search or pick a kind to find them.</p>}</>)}
    </div></div>
    <Dialog open={!!skill} onOpenChange={o => !o && setSkill(undefined)}><DialogContent className="gap-3 rounded-xl p-4 sm:max-w-xl" aria-describedby={undefined}><DialogTitle className="sr-only">{skill?.name || "New skill"}</DialogTitle>{skill && <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); void act.skill(skill).then(() => { setSkill(undefined); return read.skills() }).catch(x => { setSkill(undefined); say(x) }) }}><Input aria-label="Name" placeholder="Name" value={skill.name} maxLength={60} onChange={e => setSkill({ ...skill, name: e.target.value })} className="mr-9 w-auto border-transparent px-1 text-lg! font-semibold dark:bg-transparent" /><Textarea aria-label="What raea should know" placeholder="What raea should know, in your words" value={skill.instructions} onChange={e => setSkill({ ...skill, instructions: e.target.value })} className="max-h-[60dvh] min-h-64 border-transparent bg-muted p-3 leading-6" /><Button type="submit" className="self-end" disabled={!skill.name.trim() || !skill.instructions.trim()}>Save</Button></form>}</DialogContent></Dialog>
    <Follow open={adding} onOpen={setAdding} spaces={spaces} work={work} onAdd={(c, link) => live.follow(c, link).then(n => { void read.syncs().catch(() => { }); return n })} /></div>
}

/* the first of a brand's colours that is a colour; one that only has black and white keeps to those */
const rgb = (h: string) => { const x = h.replace("#", "").replace(/^(.)(.)(.)$/, "$1$1$2$2$3$3"), n = parseInt(x, 16); return x.length === 6 && !isNaN(n) ? [n >> 16, (n >> 8) & 255, n & 255] : undefined }
const lively = (h: string) => { const c = rgb(h); return !!c && Math.max(...c) - Math.min(...c) > 40 }, light = (h: string) => { const c = rgb(h); return !!c && (c[0] * .299 + c[1] * .587 + c[2] * .114) > 150 }
const LEAN = [["-23cqw", "-8deg"], ["23cqw", "7deg"], ["0cqw", "-1deg"]], PLAIN = ["#d9d9df", "#c4c4cc", "#ffffff"]
/** A client, as a pocket in its colour: its other colours and the last thing made for it stick out, and come up when you reach for them. */
function Pocket({ space, kit, note, projects, onOpen }: { space: Space; kit?: Client["kit"]; note?: string; projects: Project[]; onOpen: () => void }) {
  const last = useMemo(() => projects.filter(p => space.id && p.space === space.id).sort((a, b) => b.at - a.at).flatMap(p => newest(p)).find(c => c.src && c.type !== "playable"), [projects, space.id])
  const own = kit?.colors.find(lively) ?? kit?.colors.find(c => !!rgb(c)), others = kit?.colors.filter(c => c !== own && rgb(c)) ?? [], sheets = note ? PLAIN : own ? [others[0] ?? own, others[1] ?? others[0] ?? own, others[2] ?? own] : PLAIN, font = kit?.fonts.find(f => !/^-|system|sans-serif$|^serif$/i.test(f))
  return <button type="button" onClick={onOpen} className="pocket @container relative block h-50 w-full rounded-3xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring">
    <span aria-hidden className="absolute inset-x-2 top-14 bottom-2 rounded-3xl bg-foreground/10" style={own ? { background: `color-mix(in oklab, ${own} 70%, black)` } : undefined} />
    {sheets.map((c, i) => <span key={i} aria-hidden className="peek absolute top-5 left-1/2 h-36 w-[40cqw] max-w-21 overflow-hidden rounded-xl shadow-lg ring-1 ring-black/10" style={{ background: c, "--x": LEAN[i][0], "--r": LEAN[i][1] } as React.CSSProperties}>{i === 2 && last && <Shot cut={last} className="size-full" />}</span>)}
    <span className={cn("front absolute inset-x-0 bottom-0 flex h-23 flex-col justify-between rounded-3xl p-3.5 shadow-[0_-6px_18px_-8px_rgb(0_0_0/.45),inset_0_1px_0_rgb(255_255_255/.28)]", !own && "bg-secondary")} style={own ? { background: `linear-gradient(180deg, color-mix(in oklab, ${own} 92%, white), ${own})`, color: light(own) ? "#141414" : "#fff" } : undefined}>
      <span className="flex items-center gap-2.5"><Logo src={space.logo} name={space.name} className="size-9 rounded-xl" /><b className="line-clamp-2 min-w-0 flex-1 text-lg leading-5 font-semibold tracking-tight">{space.name}</b></span>
      <span className={cn("truncate text-xs", note ? "text-muted-foreground" : "opacity-80")}>{note ?? font}</span></span></button>
}

type Mood = "curious" | "happy" | "sad"
/** What people said once, asked about one card at a time, and beside it what raea does every time because somebody said so. */
function Learned({ l, all, of, people, work, act, set, onRead, onWhy, onAll }: { l?: Lesson[]; all: boolean; of: (id?: string | null) => Space | undefined; people: Person[]; work: Space; act: Admin; set: (f: (l?: Lesson[]) => Lesson[] | undefined) => void; onRead: () => void; onWhy: (e: unknown) => void; onAll: () => void }) {
  const [leaving, setLeaving] = useState<{ id: string; yes: boolean }>(), [mood, setMood] = useState<Mood>("curious"), t = useRef(0), asks = l?.filter(asked) ?? [], known = [...(l?.filter(x => doing(x) && !cant(x)) ?? []), ...(l?.filter(trying) ?? [])], cannot = l?.filter(cant) ?? [], shown = all ? known : known.slice(0, FEW.learned)
  useEffect(() => () => clearTimeout(t.current), [])
  const answer = (x: Lesson, yes: boolean) => { if (leaving) return; setLeaving({ id: x.id, yes }); setMood(yes ? "happy" : "sad"); clearTimeout(t.current); t.current = window.setTimeout(() => setMood("curious"), 2600)
    void (yes ? act.keep(x.id) : act.unlearn(x.id)).then(onRead, e => { onWhy(e); onRead() }) }
  const left = () => { const x = leaving; setLeaving(undefined); if (x) set(l => l?.map(y => y.id !== x.id ? y : x.yes ? { ...y, status: "trying" } : { ...y, status: "dropped" })) }
  const whose = (x: Lesson, size: string) => { const c = of(x.where.client); return <Logo src={(c ?? work).logo} name={(c ?? work).name} className={size} /> }, face = (by: string) => { const p = people.find(p => p.email === by || p.name === by); return { name: p?.name ?? by, pic: p?.pic ?? "" } }
  if (!l) return <span aria-busy className="starting h-52 rounded-3xl bg-muted" />
  const row = (x: Lesson) => <li key={x.id} className="panel flex min-h-14 items-center gap-3 rounded-2xl py-2.5 pr-2 pl-3.5">{whose(x, "size-7 rounded-lg")}<span className="min-w-0 flex-1 text-pretty">{x.says}{trying(x) && <span className="block text-sm text-muted-foreground">Trying it on old briefs</span>}</span>
    <IconButton name="Forget this" side="top" className="text-muted-foreground" onClick={() => void act.unlearn(x.id).then(onRead, onWhy)}><Undo2 /></IconButton></li>
  if (!asks.length && !known.length && !cannot.length) return <div className="panel flex items-center gap-5 rounded-3xl px-6 py-7"><Cat live state="curious" className="size-14" /><p className="max-w-md text-lg leading-6 text-pretty text-muted-foreground">Nothing yet. Say “always” or “never” in a comment, and raea remembers it for that client.</p></div>
  return <div className={cn("grid grid-cols-1 items-start gap-x-12 gap-y-8", asks.length > 0 && known.length + cannot.length > 0 && "lg:grid-cols-[400px_minmax(0,1fr)]")}>
    {asks.length > 0 && <div className="flex max-w-[400px] flex-col gap-4"><div className="flex items-center gap-3"><Cat live state={mood} color={mood === "sad" ? "#85858f" : "#f08a2c"} className="size-12" /><p className="text-lg leading-5 font-medium">Should I do this every time?</p></div>
      <div className="relative h-60">{asks.slice(0, 3).map((x, i) => { const by = x.why.at(-1)!, f = face(by.by.name), c = of(x.where.client); return <article key={x.id} aria-hidden={i > 0} inert={i > 0} onAnimationEnd={left} className={cn("panel absolute inset-0 flex flex-col rounded-3xl p-5 transition-transform duration-300", leaving?.id === x.id && (leaving.yes ? "kept" : "gone"))} style={{ zIndex: 3 - i, transform: `translateY(${i * 9}px) scale(${1 - i * .045}) rotate(${[0, 1.6, -1.4][i]}deg)` }}>
        <span className="flex items-center gap-2 text-sm font-medium">{whose(x, "size-5 rounded-md")}{c?.name}</span><p className={cn("mt-3 line-clamp-4 font-semibold tracking-tight text-pretty", x.says.length > 90 ? "text-lg leading-5.5" : "text-xl leading-6")}>{x.says}</p>
        <p className="mt-auto flex items-start gap-2 text-sm text-muted-foreground"><Pic f={f} className="size-5" /><span className="line-clamp-2">“{by.quote}”</span></p></article> })}</div>
      <div className="mt-3 flex items-center gap-2"><Button size="lg" className="flex-1" disabled={!!leaving} onClick={() => answer(asks[0], true)}><Check />Every time</Button><Button size="lg" variant="secondary" className="flex-1" disabled={!!leaving} onClick={() => answer(asks[0], false)}><X />Just that once</Button></div></div>}
    {known.length + cannot.length > 0 && <div className="flex min-w-0 flex-col gap-3">{known.length > 0 && <h3 className={cn("flex items-center text-lg font-medium", asks.length > 0 && "min-h-12")}>Every time, because you said so</h3>}<ul className="flex flex-col gap-2">{shown.map(row)}</ul>{!all && known.length > shown.length && <Button variant="ghost" className="-ml-2 self-start text-muted-foreground" onClick={onAll}>All {known.length}<ChevronRight /></Button>}
      {cannot.length > 0 && <><h3 className="mt-2 text-lg font-medium">raea can’t do this yet</h3><ul className="flex flex-col gap-2">{cannot.map(row)}</ul></>}</div>}</div>
}

const BUSY = /^(syncing|waiting|running|queued)$/, APP: Record<string, string> = { drive: "googledrive" }
/** A folder somewhere else and a client here, the same on both sides: files run between them, and it says when it last looked. */
function Step({ s, into, onRun, onStop }: { s: Sync; into: Space; onRun: () => void; onStop: () => void }) {
  const busy = BUSY.test(s.status), off = s.status === "not_connected", bad = !!s.error || off
  return <div className="panel flex flex-col gap-3 rounded-2xl p-4"><div className="flex items-center gap-3"><Mark src={`https://logos.composio.dev/api/${APP[s.app] ?? s.app}`} name={s.app} className="size-8 dark:bg-transparent dark:p-0" />
      <span role="img" aria-label={s.direction === "out" ? "Sent out" : s.direction === "both" ? "Both ways" : "Brought in"} className={cn("carry relative h-3 flex-1", s.direction === "out" && "out")}><span className="absolute inset-x-0 top-1/2 border-t-2 border-dotted border-foreground/20" />{!bad && [0, 1, 2].map(n => <i key={n} className="absolute top-0 h-3 w-[9px] rounded-[2px] bg-foreground/85" style={{ "--n": n } as React.CSSProperties} />)}</span>
      <Logo src={into.logo} name={into.name} className="size-8" /></div>
    <div className="flex items-center gap-1"><span className="min-w-0 flex-1"><b title={s.path} className="block truncate font-medium">{s.path}</b><span className={cn("block truncate text-sm text-muted-foreground", bad && "text-(--bad-ink)")} title={s.error ?? undefined}>{off ? "Not connected. Sign in to it in Settings." : s.error || (busy ? "Bringing files in" : `${count(s.files, "file")}${s.synced_at ? `, checked ${since(s.synced_at)}` : ""}`)}</span></span>
      <IconButton name="Check it now" side="top" disabled={busy} className="text-muted-foreground" onClick={onRun}><RefreshCw className={cn(busy && "animate-spin")} /></IconButton><Off name="Stop keeping it in step" does="Stop" onDo={onStop} /></div></div>
}
function Follow({ open, onOpen, spaces, work, onAdd }: { open: boolean; onOpen: (o: boolean) => void; spaces: Space[]; work: Space; onAdd: (client: string, link: string) => Promise<number> }) {
  const [link, setLink] = useState(""), [who, setWho] = useState("all"), [busy, setBusy] = useState(false), [why, setWhy] = useState("")
  useEffect(() => { if (open) { setLink(""); setWho(spaces.length === 1 ? spaces[0].id : "all"); setWhy("") } }, [open])
  return <Dialog open={open} onOpenChange={onOpen}><DialogContent className="gap-4 rounded-2xl p-5 sm:max-w-md" aria-describedby={undefined}><DialogTitle className="text-lg font-semibold">Add a folder</DialogTitle><form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); setBusy(true); setWhy(""); void onAdd(who === "all" ? "" : who, link).then(n => n ? onOpen(false) : setWhy("That isn’t a link to a Google Drive or Air folder raea can open."), x => setWhy(x instanceof Error ? x.message : String(x))).finally(() => setBusy(false)) }}>
    <Input autoFocus type="url" aria-label="Link to the folder" placeholder="Paste a Google Drive or Air folder link" value={link} onChange={e => setLink(e.target.value)} />
    <Select value={who} onValueChange={setWho}><SelectTrigger aria-label="Who it is for" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all"><Logo src={work.logo} name={work.name} className="size-5 rounded-md" />Every client</SelectItem>{spaces.map(s => <SelectItem key={s.id} value={s.id}><Logo src={s.logo} name={s.name} className="size-5 rounded-md" />{s.name}</SelectItem>)}</SelectContent></Select>
    {why && <p role="alert" className="text-sm text-(--bad-ink)">{why}</p>}<Button type="submit" className="self-end" disabled={busy || !link.trim()}>{busy ? "Connecting" : "Keep it in step"}</Button></form></DialogContent></Dialog>
}

const words = (t: string) => t.replace(/^#+ .*$/gm, "").replace(/[*`_]/g, "").trim().slice(0, 420)
/** A skill: its page on a desk, which comes up when you reach for it, and who works by it. */
function Know({ s, used, onOpen }: { s: Skill; used: Space[]; onOpen: () => void }) {
  const pic = lookOf(s.name).pic
  return <button type="button" title={s.description} onClick={onOpen} className="panel block w-full overflow-hidden rounded-3xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"><span className="desk relative block h-36 overflow-hidden bg-muted">{pic && <img src={pic} alt="" className="absolute inset-y-0 -left-[30%] h-full w-[130%] max-w-none" />}
      <span aria-hidden className={cn("page absolute top-7 h-44 overflow-hidden rounded-t-xl bg-white px-3.5 pt-3 text-[10.5px] leading-4 text-neutral-500 shadow-[0_8px_24px_rgb(0_0_0/.35)]", pic ? "right-4 w-[48%]" : "inset-x-7")}>{words(s.instructions)}</span></span>
    <span className="flex min-h-14 items-center gap-2 px-4 py-3"><b className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">{s.name}</b>{used.length > 0 && <span role="img" aria-label={`Used for ${used.map(u => u.name).join(", ")}`} title={`Used for ${used.map(u => u.name).join(", ")}`} className="flex">{used.slice(0, 4).map((u, i) => <Logo key={u.id} src={u.logo} name={u.name} className={cn("size-6 rounded-md ring-2 ring-card", i > 0 && "-ml-1.5")} />)}</span>}</span></button>
}

function Piece({ e, media, on: lit }: { e: Effect; media: string; on?: boolean }) {
  const [over, setOver] = useState(false), src = `${media}/${encodeURIComponent(e.n)}`, on = over || lit
  return <button type="button" title={e.s} aria-label={`Play ${named(e.n)}`} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)} onFocus={() => setOver(true)} onBlur={() => setOver(false)} className="block w-full rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"><span className="relative block aspect-video overflow-hidden rounded-2xl bg-muted ring-1 ring-foreground/10"><img src={`${src}.jpg`} alt="" loading="lazy" className="absolute inset-0 size-full" />{on && <video src={`${src}.mp4`} autoPlay muted loop playsInline className="absolute inset-0 size-full" />}</span><span className="mt-2 block truncate px-0.5 text-sm">{named(e.n)}</span></button>
}
const REEL = ["riso-print", "bubble-pack", "combo-counter", "gallery-grid"]
/** A few of the effects, playing one after another while they are in sight. */
function Reel({ cat }: { cat: Catalog }) {
  const box = useRef<HTMLUListElement>(null), [turn, setTurn] = useState(-1), l = useMemo(() => [...REEL.flatMap(n => cat.items.find(e => e.n === n) ?? []), ...cat.items].filter((e, i, a) => a.indexOf(e) === i).slice(0, FEW.effects), [cat])
  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; let t = 0; const see = new IntersectionObserver(([e]) => { clearInterval(t); if (e.isIntersecting) { setTurn(n => (n + 1) % l.length); t = window.setInterval(() => setTurn(n => (n + 1) % l.length), 3200) } else setTurn(-1) }, { threshold: .4 }); see.observe(box.current!); return () => { see.disconnect(); clearInterval(t) } }, [l])
  return <ul ref={box} className="grid grid-cols-4 gap-3 max-lg:grid-cols-2">{l.map((e, i) => <li key={e.n}><Piece e={e} media={cat.media} on={i === turn} /></li>)}</ul>
}
