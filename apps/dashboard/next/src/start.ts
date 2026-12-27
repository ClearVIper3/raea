// Starting a project: a workflow's own questions, and what is sent for the answers. The server checks them again and
// says what's missing; nothing here decides more than what to ask first.
export type Kind = "text" | "long" | "email" | "url" | "choice" | "date" | "file" | "document"
export type Ask = { key: string; label: string; type: Kind; required: boolean; hint?: string; options?: string[]; preset?: string; logos?: Record<string, string> }
/** a workflow a person can start, and the client it belongs to when it has one */
export type Flow = { id: string; name: string; client: string | null; asks: Ask[] }
export type Sent = { name: string; url: string }
/** a folder of a client's library that footage can come from */
export type Folder = { library: string; folder: string | null; name: string; files: number }
export type Answers = { said: Record<string, string>; files: Record<string, Sent[]>; footage?: Folder; due?: number }

type FlowJson = { id: string; kind: string; name: string; paused?: boolean; client?: string | null; input?: Ask[] }
/** the forms that can be started now; a schedule or a webhook starts itself */
export const flowsOf = (l: FlowJson[]): Flow[] => l.filter(t => t.kind === "form" && !t.paused).map(t => ({ id: t.id, name: t.name, client: t.client ?? null, asks: t.input ?? [] }))
/** what a client can be given: its own workflows, and the ones that are nobody's */
export const flowsFor = (l: Flow[], client?: string) => client === undefined ? l : l.filter(f => !f.client || f.client === client)

export const takesFiles = (a: Ask) => a.type === "file" || a.type === "document"
const writes = (a: Ask) => a.type === "long" || a.type === "document" || a.type === "text"
/** the question the form opens on: the brief, wherever the workflow put it */
export const leadOf = (f: Flow) => f.asks.find(a => a.type === "document") ?? f.asks.find(a => a.type === "long") ?? f.asks.find(writes)
/** the server reads a project's date from a question like this one (cut-review.ts dueIn), so it is asked once */
export const asksDue = (f: Flow) => f.asks.some(a => a.type === "date" && /\b(due|deadline|deliver(y|ed)?|needed?( by)?|finish(ed)?)\b/i.test(a.label))

/** a question's answer as text. Files answer one that takes them; written ones are answered by the files' names */
const answer = (a: Ask, x: Answers) => x.said[a.key]?.trim() || (takesFiles(a) ? "" : (x.files[a.key] ?? []).map(f => f.name).join(", "))
export const answered = (a: Ask, x: Answers) => !!answer(a, x) || !!x.files[a.key]?.length
export const ready = (f: Flow, x: Answers) => f.asks.every(a => !a.required || answered(a, x))

/** the request that starts it. A workflow with a client of its own is fired; a shared one is told whose project it is */
export function startOf(f: Flow, client: string, x: Answers, synced: { library: string; source: string }[] = []): { path: "fire" | "project"; body: Record<string, unknown> } {
  if (f.client && client && f.client !== client) throw new Error("This workflow belongs to another client.")
  const values = Object.fromEntries(f.asks.map(a => [a.key, answer(a, x)]).filter(([, v]) => v)), attachments = Object.values(x.files).flat()
  const footage = [...(x.footage ? [{ library: x.footage.library, ...(x.footage.folder && { folder: x.footage.folder }) }] : []), ...synced]
  const body = { values, ...(attachments.length && { attachments }), ...(footage.length && { footage }) }
  return client && !f.client ? { path: "project", body: { ...body, client, workflow: f.id, from: "dashboard" } } : { path: "fire", body }
}
