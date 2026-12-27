// A run: one piece of work, and exactly which prompts it read. A lesson's proof is made of runs, so a run says which
// lessons were in front of it, at which version and strength, and never only how many.

/** One lesson as a run read it. */
export interface Read {
  lesson: string
  version: number
  level: number
}
export interface Run {
  id: string
  project: string
  workspace: string
  client: string | null
  workflow: string | null
  read: Read[]
  at: number
}
/** One saved brief run with the lesson and without it. `null` is something nobody measured: never the same as fine. */
export interface Side {
  /** it got to where a person would look at it */
  finished: boolean
  errors: number | null
  failed: number | null
}
export interface Rerun {
  brief: string
  without: Side
  with: Side
}

/** Whether the lesson made the reruns worse. One brief run twice the same way can differ by dozens of errors (12-26: 10,
 *  32 and 42 on one brief, no lesson on any), so one worse run proves nothing: `again` asks for a second round of the same
 *  briefs, and worse is every run with it doing worse than every run without it, over two rounds. `unknown` when nothing
 *  was rerun or measured, which holds a lesson back. A brief that only finished with the lesson isn't worse with it. */
export function worse(rows: Rerun[]): { answer: "no" | "yes" | "unknown"; why: string; again?: boolean } {
  if (!rows.length) return { answer: "unknown", why: "nothing has been rerun" }
  const briefs = new Map<string, Rerun[]>(), said: string[] = [], once: string[] = []
  for (const r of rows) briefs.set(r.brief, [...(briefs.get(r.brief) ?? []), r])
  for (const [brief, rs] of briefs) {
    const on = rs.map((r) => r.with).filter((s) => s.finished), off = rs.map((r) => r.without).filter((s) => s.finished)
    if (!on.length && !off.length) return { answer: "unknown", why: `${brief} didn't finish with the lesson or without it, so there is nothing to compare` }
    if (!on.length) {
      if (rs.length > 1) return { answer: "yes", why: `${brief} didn't finish with the lesson, ${rs.length} times` }
      once.push(`${brief} didn't finish with the lesson`)
      continue
    }
    if (!off.length) { said.push(`${brief} finished only with it`); continue }
    for (const [k, name] of [["errors", "errors"], ["failed", "failed audits"]] as const) {
      const a = off.map((s) => s[k]).filter((n) => n !== null), b = on.map((s) => s[k]).filter((n) => n !== null)
      if (!a.length || !b.length) return { answer: "unknown", why: `${brief} has no ${k === "errors" ? "raea check" : "run audit"} on one side` }
      const line = `${brief} ${name} ${a.join(", ")} without it and ${b.join(", ")} with it`
      if (Math.min(...b) <= Math.max(...a)) { if (k === "errors") said.push(line) }
      else if (a.length > 1 && b.length > 1) return { answer: "yes", why: line }
      else once.push(line)
    }
  }
  if (once.length) return { answer: "unknown", again: true, why: `one round isn't enough to say: ${once.join("; ")}` }
  return { answer: "no", why: said.join("; ") }
}
