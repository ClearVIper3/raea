// What a project waits on, besides marks on its videos: a plan to approve, questions, a pick, something only to look at,
// or a brief with something missing. raea cloud says which; here it is one shape, and one answer back. No network here.
import { briefQuestion, replyToBrief } from "../../brief-questions.js"
import type { Ask } from "./start"

export type Thing = { name: string; url: string }
export type Wait = {
  /** what it needs from a person */ does: "approve" | "seen" | "choose" | "answer" | "fewer" | "missing"
  asks: Ask[]
  /** a pick between these, one of them maybe the agent's own */ picks?: { name: string; best?: boolean }[]
  /** fewer videos were planned than were asked for */ fewer?: { count: number; asks: number }
  /** the form that has what is missing */ url?: string
  /** the questions it is missing an answer to */ open?: string[]
  /** a yes on this link is given with an address */ email?: boolean
  /** finished work, signed off or sent round again */ done?: boolean
}
/** what a person says to it */
export type Reply = { yes: boolean; note?: string; said?: Record<string, string>; pick?: number; email?: string }

type Question = { key: string; text: string; options?: { label: string; value?: string }[] }
export type WholeJson = {
  id: string; title: string; status: string; client?: string | null; from?: string | null; created_at: number; updated_at: number; cleared?: boolean; error?: string | null; input?: string; result?: string | null; fill_url?: string | null; unanswered?: string[]
  /** what its files are called, by the id in their address */ names?: Record<string, string>
  waiting?: { step: string; summary?: string; links?: string[]; decides?: string; delivery_state?: string; questions?: Ask[] } | null
  reports?: { step?: string; summary?: string; links?: string[]; names?: string[]; at?: number; answer?: string | null; intent?: string; options?: { label: string; recommended?: boolean }[] }[]
  /** on a client's link: finished work nobody has signed off, and whether that takes an address */ sign?: { email: boolean }
  rule?: { who: string } | null; delivered?: string[]
}
type Planned = { title: string; short: boolean; count: number; asks: number; fields: Question[]; report: number }

export function waitOf(w: WholeJson, guest = false): Wait | undefined {
  if (w.sign) return { does: "approve", asks: [], email: w.sign.email, done: true }
  if (w.status === "needs_info") return guest ? undefined : { does: "missing", asks: [], ...(w.fill_url && { url: w.fill_url }), ...(w.unanswered?.length && { open: w.unanswered }) }
  if (w.status !== "needs_you" || !w.waiting) return
  const last = w.reports?.at(-1), q = briefQuestion(w) as Planned | null
  if (q) return { does: q.short ? "fewer" : "answer", asks: q.fields.map(f => ({ key: f.key, label: f.text, required: false, ...(f.options?.length ? { type: "choice" as const, options: f.options.map(o => o.value ?? o.label), open: true } : { type: "text" as const }) })), ...(q.short && { fewer: { count: q.count, asks: q.asks } }) }
  if (w.waiting.decides === "ack") return { does: "seen", asks: [] }
  // a client's link is told nothing of the options, so there it is a yes or a no
  if (last?.intent === "choose" && last.options?.length) return { does: "choose", asks: [], picks: last.options.map(o => ({ name: o.label, ...(o.recommended && { best: true }) })) }
  return { does: "approve", asks: w.waiting.questions ?? [], ...(guest && w.rule && w.rule.who !== "assignee" && { email: true }) }
}
/** whether it can go: a yes needs its questions answered, a no needs to say what should change */
export const sayable = (w: Wait, r: Reply) => w.does === "choose" ? r.pick !== undefined : w.does === "answer" ? !!r.note?.trim() || Object.values(r.said ?? {}).some(v => v.trim())
  : w.does === "fewer" || w.does === "seen" ? true : r.yes ? w.asks.every(a => !a.required || !!r.said?.[a.key]?.trim()) && (!w.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email?.trim() ?? "")) : !!r.note?.trim()

/** the answer in raea cloud's words. The round goes with it, so a newer one is never answered by mistake */
export function answerOf(w: WholeJson, wait: Wait, r: Reply): Record<string, unknown> {
  const report = wait.done ? -1 : (w.reports?.length ?? 0) - 1, note = r.note?.trim() ?? ""
  if (wait.does === "seen") return { ack: true, approve: true, note, report }
  if (wait.does === "choose") return { choice: r.pick, note, report }
  if (wait.does === "answer" || wait.does === "fewer") return replyToBrief(briefQuestion(w), wait.does === "answer" || r.yes, note, r.said ?? {})
  return { approve: r.yes, note, report, ...(r.said && Object.keys(r.said).length && { answers: r.said }), ...(r.email && { email: r.email.trim() }) }
}

/** some of its files go by an id, so what they are called has to be asked for */
export const nameless = (w: WholeJson) => (w.reports?.at(-1)?.links ?? []).concat(w.delivered ?? []).some(u => ID.test(nameIn(u)))
const ID = /^file-[0-9a-f]+$/, DECK = ".deck.json"
const nameIn = (u: string) => { try { return decodeURIComponent(new URL(u, "https://x").pathname.split("/").at(-1)!) } catch { return "" } }
/** what raea said last, and the files that came with it: shown where there is no video to watch */
export function toldOf(w: WholeJson): { told?: string; things: Thing[] } {
  const last = w.reports?.at(-1), done = w.status === "done", links = (done ? w.delivered : undefined) ?? last?.links ?? [], told = (done ? w.result || last?.summary : w.waiting?.summary) || undefined
  return { ...(told && { told }), things: links.map((url, i) => { const own = nameIn(url), name = last?.names?.[i] || w.names?.[own] || (!own || ID.test(own) ? `File ${i + 1}` : own)
    // a deck is a file of words: raea cloud draws it at an address of its own, with the same signature
    return name.endsWith(DECK) ? { url: url.replace(/\/f\/(?=[\w-]+\/file-)/, "/deck/"), name: name.slice(0, -DECK.length) } : { url, name } }) }
}

/** What was asked, as the questions it answered. raea cloud writes a form's answers out as lines, "Question: answer  (who
 *  said it)", or the question and then a longer answer under it; anything else is somebody's own words. */
export function askedOf(input: string): { q?: string; a: string }[] {
  const l: { q?: string; a: string }[] = []; let under = false
  for (const line of input.split("\n")) {
    const one = /^(\S.*?[^\s:]): (.*?) {2}\(.*\)$/.exec(line), long = /^(\S.*?) {2}\(.*\):$/.exec(line), last = l.at(-1)
    if (/^\{"product":/.test(line)) continue
    if (one) { l.push({ q: one[1], a: one[2] }); under = false }
    else if (long) { l.push({ q: long[1], a: "" }); under = true }
    else if (last && (under || last.q === undefined)) last.a += (last.a ? "\n" : "") + line
    else if (line.trim()) l.push({ a: line })
  }
  return l.map(x => ({ ...x, a: x.a.trim() })).filter(x => x.a)
}
