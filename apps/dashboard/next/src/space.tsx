import { useMemo, useState } from "react"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu"
import { cn } from "@/lib/utils"
import type { Space as S } from "./live"
import { MenuBody } from "./menu"
import { newest, nextDue, poster, standing, type Project } from "./model"
import { Logo, Shot } from "./parts"
import { projectItems, type Acts } from "./project"
import { Badge, signOf } from "./signs"
import { short } from "./when"

type Act = Pick<Acts, "stop" | "again" | "archive">
type Props = { space?: S; spaces: S[]; projects: Project[]; ready: boolean; act: Act; onOpen: (id: string) => void }
const PAGE = 60
/** Everything made in a space: what waits on you, what raea is on, then what is finished. */
export function Space({ space, spaces, projects, ready, act, onOpen }: Props) {
  const [q, setQ] = useState(""), [put, setPut] = useState(false), [many, setMany] = useState(PAGE)
  const groups = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), l = projects.filter(p => !!p.archived === put && words.every(w => `${p.name} ${spaces.find(s => s.id === p.space)?.name ?? ""}`.toLowerCase().includes(w)))
    const of = (p: Project) => p.open || p.wait || p.halt === "failed" ? 0 : p.halt ? 2 : standing(p).status === "approved" ? 2 : 1
    const soon = (a: Project, b: Project) => (nextDue(a) ?? Infinity) - (nextDue(b) ?? Infinity) || b.at - a.at
    return put ? [["", l]] as const : (["For you", "raea is on it", "Finished"].map((name, i) => [name, l.filter(p => of(p) === i).sort(i === 2 ? (a, b) => b.at - a.at : soon)] as const)).filter(([, x]) => x.length)
  }, [projects, spaces, q, put]), away = projects.filter(p => p.archived).length
  if (!ready) return <div aria-busy className="flex flex-wrap gap-3 px-6 pt-10 max-md:px-4">{Array.from({ length: 6 }, (_, i) => <span key={i} className={cn(tile, "starting bg-muted")} />)}</div>
  return <div className="quiet flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-6 pt-1 pb-10 max-md:px-4">
    {projects.length > 0 && <div className="flex items-center gap-2"><label className="flex h-10 w-full max-w-sm items-center gap-2 rounded-lg bg-muted px-3 focus-within:ring-3 focus-within:ring-ring/50"><Search aria-hidden className="size-4 text-muted-foreground" /><input name="q" type="search" autoComplete="off" aria-label="Search projects" placeholder="Search projects" value={q} onChange={e => { setQ(e.target.value); setMany(PAGE) }} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />{q && <button type="button" aria-label="Clear" onClick={() => setQ("")}><X className="size-4" /></button>}</label>
      {(away > 0 || put) && <Button variant={put ? "secondary" : "ghost"} aria-pressed={put} onClick={() => { setPut(!put); setMany(PAGE) }}>Archive{!put && <span className="font-normal text-muted-foreground tabular-nums">{away}</span>}</Button>}</div>}
    {groups.map(([name, l]) => { const last = name === "Finished" || put, shown = last ? l.slice(0, many) : l
      return <section key={name} aria-label={name || "Archive"} className="flex flex-col gap-3">{name && <h2 className="text-base font-semibold">{name}</h2>}<div className="grid grid-cols-[repeat(auto-fill,minmax(144px,1fr))] gap-3 md:grid-cols-[repeat(auto-fill,minmax(176px,1fr))]">{shown.map(p => <Story key={p.id} p={p} home={space ? undefined : spaces.find(s => s.id === p.space)} act={act} onOpen={() => onOpen(p.id)} />)}</div>
        {l.length > shown.length && <Button variant="ghost" className="self-start text-muted-foreground" onClick={() => setMany(n => n + PAGE)}>Show more</Button>}</section> })}
    {!groups.some(([, l]) => l.length) && <p className="grid flex-1 place-items-center pb-24 text-center text-muted-foreground">{q ? "Nothing matches." : put ? "Nothing is archived." : "Nothing has been made here yet."}</p>}
  </div>
}

const tile = "relative block h-[272px] w-full overflow-hidden rounded-2xl outline-none max-md:h-56"
/* done first, so green grows from the left */
const FILL = [["approved", "bg-(--ok)"], ["changes", "bg-white/50"], ["review", "bg-white"], ["changing", "moving"]] as const
/** One project: its picture, its name, and where it stands. Right-click has the rest. */
function Story({ p, home, act, onOpen }: { p: Project; home?: S; act: Act; onOpen: () => void }) {
  const cuts = newest(p), face = poster(p), sign = signOf(p), due = standing(p).status === "approved" ? undefined : nextDue(p)
  return <ContextMenu><ContextMenuTrigger asChild><button type="button" data-project={p.id} onClick={onOpen} className={cn(tile, "group bg-neutral-800 text-left text-white focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background")}>
    {face && <Shot cut={face} className="absolute inset-0 size-full transition-transform duration-300 group-hover:scale-[1.03]" />}
    <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/85 via-black/20 to-black/10" />
    {home && <Logo src={home.logo} name={home.name} className="absolute top-3 left-3 size-8" />}{sign && <Badge s={sign} className="absolute top-3 right-3 size-7 [&_svg]:size-4" />}
    <span className="absolute inset-x-3 bottom-3 flex flex-col gap-2"><span className="line-clamp-3 text-[15px] leading-5 font-semibold text-balance">{p.name}</span>{due && <span className="text-[13px] leading-4 text-white/85">Due {short(due).replace(/^T/, "t")}</span>}
      {cuts.length > 1 && <span role="img" aria-label={standing(p).text} title={standing(p).text} className="flex h-1.5 overflow-hidden rounded-full bg-white/25">{FILL.map(([s, c]) => { const n = cuts.filter(x => x.status === s).length; return n > 0 && <i key={s} className={c} style={{ flexGrow: n }} /> })}</span>}</span>
  </button></ContextMenuTrigger><MenuBody m={{ name: p.name, groups: [projectItems(p, act)] }} /></ContextMenu>
}
