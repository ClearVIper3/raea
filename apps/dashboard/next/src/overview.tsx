import { useEffect, useMemo, useState } from "react"
import { Target } from "lucide-react"
import { inWords } from "./kpis"
import { grid, type Source } from "./learn"
import type { Live, Space } from "./live"
import { Logo } from "./parts"

/** Every client's matrix from far away. It's for looking: nothing is ranked or added up, and nothing here goes from one to another. */
export function Overview({ spaces, act, onOpen }: { spaces: Space[]; act: Pick<Live, "learned">; onOpen: (space: string) => void }) {
  const [got, setGot] = useState<Record<string, Source | null>>({})
  useEffect(() => { let live = true; for (const s of spaces) act.learned(s.id).then(x => live && setGot(g => ({ ...g, [s.id]: x.made })), () => live && setGot(g => ({ ...g, [s.id]: null }))); return () => { live = false } }, [spaces.map(s => s.id).join()])
  const on = spaces.filter(s => got[s.id]?.things.length), busy = spaces.some(s => got[s.id] === undefined), rest = spaces.length - on.length
  return <main className="quiet min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-10 max-md:px-3">
    <ul className="grid gap-2.5 xl:grid-cols-2">{on.map(s => <li key={s.id}><Far s={s} source={got[s.id]!} onOpen={() => onOpen(s.id)} /></li>)}{busy && <li aria-busy className="starting h-32 rounded-xl bg-muted" />}</ul>
    {!busy && (on.length ? rest > 0 && <p className="mt-4 text-sm text-muted-foreground">{rest} {rest === 1 ? "client has" : "clients have"} nothing finished yet.</p> : <p className="mx-auto max-w-sm py-24 text-center text-balance text-muted-foreground">Every video that gets finished lands here, a matrix for each client.</p>)}</main>
}
function Far({ s, source, onOpen }: { s: Space; source: Source; onOpen: () => void }) {
  const g = useMemo(() => grid(source, source.view), [source]), n = source.things.length, tried = g.cells.filter(c => c.n).length
  return <button type="button" data-client={s.id} onClick={onOpen} className="flex h-full w-full items-center gap-5 rounded-xl bg-muted p-4 text-left outline-none transition-colors hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:flex-col max-sm:items-start">
    <span className="flex min-w-0 flex-1 flex-col gap-1.5"><span className="flex items-center gap-2"><Logo src={s.logo} name={s.name} className="size-6 rounded-md" /><b className="text-lg font-semibold tracking-tight">{s.name}</b></span><span>{n} video{n === 1 ? "" : "s"} from {source.from.length} project{source.from.length === 1 ? "" : "s"}</span><span className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">{g.cells.length > 1 && <span>{tried} of {g.cells.length} combinations tried</span>}{s.goal && <span className="flex items-center gap-1"><Target className="size-3.5" />{inWords(s.goal)}</span>}</span></span>
    {g.cells.length > 1 && <span aria-hidden className="grid max-h-28 max-w-full shrink-0 gap-0.5 overflow-hidden" style={{ gridTemplateColumns: `repeat(${Math.max(1, g.cols.length)},16px)` }}>{g.cells.map(c => <i key={`${c.row},${c.col}`} className="h-4 rounded-[3px]" style={{ background: `color-mix(in oklab, var(--foreground) ${c.n ? Math.round(18 + c.n / g.most * 45) : 6}%, transparent)` }} />)}</span>}</button>
}
