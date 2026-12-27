import { Check, Clock, Eye, Pause, TriangleAlert, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { needsYou, nextDue, openOn, standing, type Project } from "./model"
import { days } from "./when"

/** What a colour means, everywhere: red went wrong, amber is due, blue is ready for you, green is done. Grey is only news. */
export type Tone = "bad" | "soon" | "you" | "good" | "calm"
export type Sign = { Icon: LucideIcon; tone: Tone; says: string }
const FILL: Record<Tone, string> = { bad: "bg-(--bad) text-white", soon: "bg-(--soon) text-black", you: "bg-(--you) text-white", good: "bg-(--good) text-white", calm: "bg-neutral-500 text-white" }
export const Badge = ({ s, className }: { s: Sign; className?: string }) => <span role="img" aria-label={s.says} title={s.says} className={cn("grid size-4 shrink-0 place-items-center rounded-full", FILL[s.tone], className)}><s.Icon className="size-3" strokeWidth={2.8} /></span>

export const late = (p: Project) => { const due = nextDue(p); return due && !p.archived && standing(p).status !== "approved" ? Math.max(0, -days(due)) : 0 }
/** How a project stands now, the most pressing thing first. */
export const signOf = (p: Project): Sign | undefined => {
  const n = late(p)
  if (p.halt === "failed") return { Icon: TriangleAlert, tone: "bad", says: "Couldn’t finish" }
  if (p.halt) return { Icon: Pause, tone: "calm", says: standing(p).text }
  if (n) return { Icon: Clock, tone: "bad", says: `${n} day${n > 1 ? "s" : ""} late` }
  if (needsYou(p)) return { Icon: Eye, tone: "you", says: "Ready for you" }
  return standing(p).status === "approved" && !openOn(p).length ? { Icon: Check, tone: "good", says: "Approved" } : undefined
}
