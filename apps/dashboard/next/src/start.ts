// Starting a project: a workflow's own questions, and what is sent for the answers. The server checks them again and
// says what's missing; nothing here decides more than what to ask first.
export type Kind = "text" | "long" | "email" | "url" | "choice" | "date" | "file" | "document"
export type Ask = { key: string; label: string; type: Kind; required: boolean; hint?: string; options?: string[]; preset?: string; logos?: Record<string, string>; /** the answer may be none of its options */ open?: boolean }
/** a workflow a person can start, and the client it belongs to when it has one */
export type Flow = { id: string; name: string; client: string | null; asks: Ask[] }
export type Sent = { name: string; url: string }
/** a folder of a client's library that footage can come from */
export type Folder = { library: string; folder: string | null; name: string; files: number; /** these files of it, when it isn't all of them */ only?: string[] }
export type Answers = { said: Record<string, string>; files: Record<string, Sent[]>; footage?: Folder[]; due?: number }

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

/** the question a picked footage folder answers */
export const footageAsk = (f: Flow) => f.asks.find(a => a.type === "file")
/** the question that is only whose project this is, answered by its client as the server answers it (account.ts start) */
export const clientAsk = (f: Flow, name?: string) => { const a = name ? f.asks.find(a => a.key === "client" || /^(client|brand)$/i.test(a.label)) : undefined; return a && (a.type !== "choice" || a.options?.includes(name!)) ? a : undefined }

/** a question's answer: what was written, else its files. A question that takes files is given them, so the server never
 *  guesses which file was for which; a written one is answered by their names */
const answer = (a: Ask, x: Answers): string | Sent[] => { const l = x.files[a.key] ?? []; return x.said[a.key]?.trim() || (!l.length ? "" : takesFiles(a) ? l : l.map(f => f.name).join(", ")) }
export const answered = (a: Ask, x: Answers) => !!answer(a, x)
export const ready = (f: Flow, x: Answers) => f.asks.every(a => !a.required || answered(a, x) || (!!x.footage?.length && a === footageAsk(f)))

/** the request that starts it. A client's own workflow is fired; any other is
 *  told whose project it is, and the server refuses one that is another client's */
export function startOf(f: Flow, client: string, x: Answers, synced: { library: string; source: string }[] = []): { path: "fire" | "project"; body: Record<string, unknown> } {
  const values = Object.fromEntries(f.asks.map(a => [a.key, answer(a, x) || (a === footageAsk(f) && x.footage?.[0]?.name) || ""]).filter(([, v]) => v)), attachments = Object.values(x.files).flat()
  const footage = [...(x.footage ?? []).map(f => ({ library: f.library, ...(f.folder && { folder: f.folder }), ...(f.only && { only: f.only }) })), ...synced]
  const body = { values, ...(attachments.length && { attachments }), ...(footage.length && { footage }) }
  return client && f.client !== client ? { path: "project", body: { ...body, client, workflow: f.id, from: "dashboard" } } : { path: "fire", body }
}
