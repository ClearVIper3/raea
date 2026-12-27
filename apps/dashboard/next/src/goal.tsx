import { useState } from "react"
import { Target } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { inWords, type Aim, type Kpi } from "./kpis"

/** How good the measure on screen has to be to count as working. Only beside real results: it is saved once the box closes. */
export function Goal({ kpi, aim, sign, onSave }: { kpi: Kpi; /** the client's one goal, whichever measure it is on */ aim?: Aim; /** the money the ad account counts in */ sign: string; onSave: (a: Aim | null) => void }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<number>(), mine = aim?.kpi === kpi.id ? aim : undefined, by = kpi.unit === "%" ? 100 : 1
  const turn = (o: boolean) => { setOpen(o); if (!o && draft && draft !== mine?.at) onSave({ kpi: kpi.id, at: draft }); setDraft(undefined) }
  return <Popover open={open} onOpenChange={turn}>
    <PopoverTrigger asChild><Button variant="ghost" data-goal className="text-muted-foreground"><Target aria-hidden />{mine ? `Goal: ${kpi.low ? "under" : "over"} ${kpi.say(mine.at).replace("$", sign)}` : "Set a goal"}</Button></PopoverTrigger>
    <PopoverContent align="start" collisionPadding={12} className="flex w-80 max-w-[calc(100vw-24px)] flex-col gap-3 rounded-xl p-4"><h3 className="text-lg font-semibold">{kpi.name}</h3>
      <label className="flex items-center justify-between gap-3 text-base">{kpi.low ? "Works under" : "Works over"}<span className="flex items-center gap-1.5">{kpi.unit === "$" && sign}<Input key={kpi.id} type="number" min={0} step="any" defaultValue={mine && +(mine.at * by).toFixed(2)} onChange={e => { const n = +e.target.value; setDraft(n > 0 ? n / by : undefined) }} onKeyDown={e => { if (e.key === "Enter") turn(false) }} className="w-24" />{kpi.unit !== "$" && kpi.unit}</span></label>
      {aim && !mine && <p className="text-sm text-pretty text-muted-foreground">This takes the place of the goal you have: {inWords(aim).replace("$", sign)}.</p>}
      {mine && <Button variant="ghost" className="self-start text-muted-foreground" onClick={() => { setOpen(false); onSave(null) }}>Remove goal</Button>}</PopoverContent></Popover>
}
