import { useState } from "react"
import { Target } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { COUNTS, GROUPS, inWords, KPIS, kpiOf, own, type Aim, type Count, type Kpi } from "./kpis"

const Half = ({ name, value, not, onPick }: { name: string; value: Count; not: Count; onPick: (c: Count) => void }) => <Select value={value} onValueChange={v => onPick(v as Count)}><SelectTrigger aria-label={name} className="h-10! min-w-0 flex-1 text-[15px]"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(COUNTS) as Count[]).filter(c => c !== not).map(c => <SelectItem key={c} value={c} className="h-9 text-[15px]">{COUNTS[c].name}</SelectItem>)}</SelectContent></Select>
/** Pick what counts, then how much. */
function Fields({ aim, onChange }: { aim?: Aim; onChange: (a: Aim) => void }) {
  const kpi = kpiOf(aim?.kpi), [making, setMaking] = useState(!!aim && !KPIS.includes(kpi)), by = kpi.unit === "%" ? 100 : 1, turn = (k: Kpi) => onChange({ kpi: k.id, at: k.goal })
  return <>
    <Select value={making ? "own" : aim ? kpi.id : ""} onValueChange={v => { setMaking(v === "own"); if (v === "own") { if (!aim) turn(kpi) } else if (v !== aim?.kpi) turn(kpiOf(v)) }}><SelectTrigger aria-label="What counts as working" className="h-11! w-full text-[15px] font-medium"><SelectValue placeholder="Pick one">{making ? "Your own" : aim ? kpi.name : undefined}</SelectValue></SelectTrigger>
      <SelectContent className="max-h-96">{GROUPS.map(([name, l]) => <SelectGroup key={name}><SelectLabel className="text-[13px]">{name}</SelectLabel>{l.map(k => <SelectItem key={k.id} value={k.id} textValue={`${k.name} ${k.aka ?? ""}`} className="h-10 text-[15px]"><span className="flex items-baseline gap-2">{k.name}<span className="text-[13px] text-muted-foreground">{k.aka}</span></span></SelectItem>)}</SelectGroup>)}<SelectSeparator /><SelectItem value="own" className="h-10 text-[15px]">Make your own</SelectItem></SelectContent></Select>
    {making && aim && <div className="flex items-center gap-2"><Half name="This" value={kpi.top} not={kpi.under} onPick={c => turn(own(c, kpi.under))} /><span className="shrink-0 text-[15px] text-muted-foreground">for each</span><Half name="For each of these" value={kpi.under} not={kpi.top} onPick={c => turn(own(kpi.top, c))} /></div>}
    {aim && <label className="flex items-center justify-between gap-3 text-[15px]">{kpi.low ? "Under" : "Over"}<span className="flex items-center gap-1.5">{kpi.unit === "$" && "$"}<Input key={kpi.id} type="number" min={0} step="any" defaultValue={+(aim.at * by).toFixed(2)} onChange={e => { const n = +e.target.value; if (n > 0) onChange({ ...aim, at: n / by }) }} className="w-24" />{kpi.unit !== "$" && kpi.unit}</span></label>}</>
}
/** What a client counts as working, in one line under their name. It is saved once the box closes. */
export function Goal({ name, aim, onSave }: { name: string; aim?: Aim; onSave: (a: Aim) => void }) {
  const [draft, setDraft] = useState<Aim>()
  return <Popover onOpenChange={open => { if (!open && draft) { if (draft.kpi !== aim?.kpi || draft.at !== aim.at) onSave(draft); setDraft(undefined) } }}><PopoverTrigger asChild><button type="button" data-goal aria-label={aim ? `Goal: ${inWords(aim)}` : `Set a goal for ${name}`} className="flex max-w-full min-w-0 items-center gap-1.5 rounded-md text-left text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"><Target aria-hidden className="size-4 shrink-0" /><span className="truncate">{aim ? inWords(aim) : "Set a goal"}</span></button></PopoverTrigger>
    <PopoverContent align="start" collisionPadding={12} className="flex w-96 max-w-[calc(100vw-24px)] flex-col gap-3 rounded-2xl p-4"><h3 className="font-semibold">What counts as working for {name}?</h3><Fields aim={draft ?? aim} onChange={setDraft} /></PopoverContent></Popover>
}
