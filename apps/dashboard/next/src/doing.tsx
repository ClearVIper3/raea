import { useEffect, useState } from "react"
import { ArrowUp, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Live, WorkJson } from "./live"

/** What is being done right now, in the words raea cloud gives it, read again while somebody looks. The team can say something, which stops the step it is on and goes in with the next. */
export function Doing({ id, act, team, few, className }: { id: string; act: Pick<Live, "doing" | "tell">; team?: boolean; /** only the one it is on */ few?: boolean; className?: string }) {
  const [w, setW] = useState<WorkJson>(), [say, setSay] = useState(""), [told, setTold] = useState(false)
  useEffect(() => { let live = true; const read = () => { if (!document.hidden) act.doing(id).then(x => live && setW(x), () => { }) }, t = setInterval(read, 8000); read(); return () => { live = false; clearInterval(t) } }, [id])
  const l = w?.chapters ?? [], shown = few ? l.slice(-1) : l, step = w?.steps.at(-1)
  return <section aria-label="What it is doing" className={cn("flex flex-col gap-3", className)}>
    {shown.length > 0 && <ol aria-live="polite" className="flex flex-col gap-2.5">{shown.map(c => { const on = c === l.at(-1); return <li key={c.n} className="flex gap-2.5"><span aria-hidden className="mt-0.5 grid size-4 shrink-0 place-items-center">{on ? <i className="size-2 animate-pulse rounded-full bg-(--go) motion-reduce:animate-none" /> : <Check className="size-4 text-muted-foreground" />}</span><span className="min-w-0"><b className={cn("block leading-5 font-medium", !on && "font-normal text-muted-foreground")}>{c.title}</b>{on && (c.line || step?.title) && <span className="block text-sm text-pretty text-muted-foreground">{c.line || step!.title}</span>}</span></li> })}</ol>}
    {team && !few && <form className="flex h-9 items-center gap-1 rounded-lg bg-muted pr-1 pl-3 focus-within:ring-3 focus-within:ring-ring/50" onSubmit={e => { e.preventDefault(); const t = say.trim(); if (!t) return; setSay(""); setTold(true); void act.tell(id, t).then(ok => { if (!ok) { setSay(t); setTold(false) } }) }}><input aria-label="Tell it something" placeholder={told ? "Sent. Anything else?" : "Tell it something while it works"} value={say} onChange={e => setSay(e.target.value)} className="min-w-0 flex-1 bg-transparent outline-none pointer-coarse:text-base" /><Button size="icon-sm" type="submit" aria-label="Send" disabled={!say.trim()}><ArrowUp /></Button></form>}</section>
}
