// What happened in a space, from raea cloud's inbox and its projects: each answer a review got, each comment, each delivery
// and each start. No network here (test/moments.test.ts).
import type { Face, Project } from "./model"

export type EntryJson = {
  id: string; kind: string; open: boolean; at: number; project: string; client: string | null; title: string
  answer?: string; /** when it was given; `at` is when the round stopped to ask */ answered_at?: number; note?: string; by?: string[]; on?: { via: string; id: string } | null; step?: string
  comments?: { latest?: { name?: string; body?: string; at?: number }[] }
}
export type Did = "started" | "approved" | "changes" | "delivered" | "said"
export type Moment = { id: string; project: string; space: string; name: string; at: number; did: Did; who?: Face; text?: string }

/** the words a person wrote, without what raea cloud adds for the agent: which file, where on the frame, a link to the drawing */
export const plain = (t: string) => t.replace(/What I marked on the frame: \S+/g, "").replace(/File \d+ \([^)]*\)(?: at (\d+:\d+)(?:\.\d+)?(?: to \d+:[\d.]+)?)?(?: \([^)]*(?:across|down)[^)]*\))?:\s*/g, (_, at) => at ? `${at} ` : "").replace(/https?:\/\/\S+\/f\/\S+/g, "").replace(/\s+/g, " ").trim()

export function momentsOf(l: EntryJson[], projects: Project[], face: (who: string) => Face): Moment[] {
  const out = l.flatMap((e): Moment[] => {
    const base = { id: e.id, project: e.project, space: e.client ?? projects.find(p => p.id === e.project)?.space ?? "", name: e.title, at: e.at }, who = e.by?.[0] ? face(e.by[0]) : undefined
    if (e.kind === "round" && e.answer) return [{ ...base, at: e.answered_at ?? e.at, did: e.answer === "approved" ? "approved" : "changes", who, ...(e.note && plain(e.note) && { text: plain(e.note) }) }]
    if (e.kind === "delivered") return [{ ...base, did: "delivered" }]
    return (e.comments?.latest ?? []).flatMap((c, i) => c.body ? [{ ...base, id: `${e.id}:${i}`, at: c.at ?? e.at, did: "said" as const, who: face(c.name ?? ""), text: c.body }] : [])
  })
  return [...out, ...projects.filter(p => !p.archived && p.began).map((p): Moment => ({ id: `started:${p.id}`, project: p.id, space: p.space, name: p.name, at: p.began!, did: "started" }))].sort((a, b) => b.at - a.at)
}
/** who a project that waits is waiting on, by email, where somebody was named */
export const turnsOf = (l: EntryJson[]): Record<string, string> => Object.fromEntries(l.filter(e => e.kind === "check" && e.open && e.on?.via === "email").map(e => [e.project, e.on!.id]))
