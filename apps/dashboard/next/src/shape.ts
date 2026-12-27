// What raea cloud answers, as the screens draw it, and a place on the matrix back in its words. No network and no React
// here, so all of it is tested on made-up projects (test/shape.test.ts).
import { toldOf, waitOf, type WholeJson } from "./wait"
import { list, type Address, type Axis, type Cut, type Ink, type Note, type Project, type Status } from "./model"

/** a group of cuts in raea cloud's words: values by axis, or cuts by id; {} is all of them */
export type Place = Record<string, string[]>
export type CardJson = {
  id: string; title: string; status: string; client: string | null; workflow: string | null; created_at: number; updated_at: number; cleared: boolean
  cuts: Record<Status, number>; axes: { name: string; count: number }[]; face: { url: string; type: Cut["type"] } | null; due: number | null
}
export type CutsJson = {
  project: string; status: string; report: number; can_send: boolean
  axes: { id: string; name: string; values: { id: string; name: string }[] }[]
  cuts: { id: string; name: string; type: Cut["type"]; at: Record<string, string>; state: Status; mark: { state: "approved" | "changes"; at: number; by: string | null } | null; rounds: { report: number; media: number; also?: number[]; url: string; file: string; at: number }[] }[]
  /** the team's view */ dates?: { on: Place; due: number }[]
  /** a guest's view */ comments?: CommentJson[]
}
export type CommentJson = {
  id: string; report: number; media: number | null; parent: string | null; name: string; owner: boolean; body: string
  t: number | null; t_out: number | null; draw: Ink[] | null; created_at: number; resolved: boolean; sent_at: number | null; on?: Place; email?: string
}
export type Me = { name: string; /** the team's sign-in; a guest has only the name they gave */ email?: string }

const PLURAL: Record<string, string> = { angle: "angles", hook: "hooks", kind: "kinds", size: "sizes", group: "groups" }
/** a place on the matrix, from raea cloud's words. One value is just that value, as a heading of the matrix has it, so a
 *  comment or a date on a row is found by the row */
export const fromPlace = (on: Place): Address => !Object.keys(on).length ? { "*": "all" } : Object.fromEntries(Object.entries(on).map(([k, v]) => [k === "cut" ? "id" : k, v.length === 1 ? v[0] : v]))
/** and back. What raea cloud has no word for (a status, one version) goes as the cuts it covers now */
export const toPlace = (on: Address, covers: Cut[]): Place => {
  if (on["*"]) return {}
  const own = Object.keys(on).filter(k => k !== "id")
  if (on.id !== undefined || own.some(k => k === "status" || k === "version")) return { cut: [...new Set(covers.map(c => c.of))] }
  return Object.fromEntries(own.map(k => [k, list(on[k])]))
}

/** The matrix. An axis every cut shares says nothing, so it isn't a group. A cut has one entry for each file it has had,
 *  and stands in every version that file was the newest one of. */
export function matrixOf(j: CutsJson): Pick<Project, "axes" | "cuts"> {
  const rounds = [...new Set(j.cuts.flatMap(c => c.rounds.map(r => r.report)))].sort((a, b) => a - b), last = rounds.length - 1
  const axes: Record<string, Axis> = Object.fromEntries(j.axes.filter(a => a.values.length > 1).map(a => [a.id, { name: a.name, plural: PLURAL[a.id] ?? a.name.toLowerCase(), values: a.values }]))
  const told = Object.keys(axes)
  if (last > 0) axes.version = { name: "Version", plural: "versions", version: true, values: rounds.map((_, i) => ({ id: `v${i + 1}`, name: `V${i + 1}` })) }
  const cuts = j.cuts.flatMap((c, i) => c.rounds.map((r, k): Cut => {
    const from = rounds.indexOf(r.report), until = k === c.rounds.length - 1 ? last : rounds.indexOf(c.rounds[k + 1].report) - 1, now = k === c.rounds.length - 1
    return {
      id: now ? c.id : `${c.id}~${r.report}`, of: c.id, n: i + 1, name: c.name, type: c.type, src: r.url, file: r.file, report: r.report, media: r.media, ...(r.also && { also: r.also }),
      // an older file is one that was sent back: there is nothing left to decide on it
      status: now ? c.state : "changing",
      at: { ...Object.fromEntries(told.flatMap(a => (c.at[a] ? [[a, c.at[a]]] : []))), ...(last > 0 && { version: rounds.slice(from, until + 1).map((_, x) => `v${from + x + 1}`) }) },
    }
  }))
  return { axes, cuts }
}

/** A comment, on the file, the group or the whole it was left on. */
export function noteOf(c: CommentJson, cuts: Cut[], me: Me, face: (name: string, email?: string, guest?: boolean) => string): Note {
  const cut = c.media === null ? undefined : cuts.find(x => x.report === c.report && (x.media === c.media || x.also?.includes(c.media!)))
  return {
    id: c.id, on: c.on ? fromPlace(c.on) : cut ? { id: cut.id } : { "*": "all" }, by: { name: c.name, pic: face(c.name, c.email, !c.owner) }, guest: !c.owner,
    mine: me.email ? c.owner && c.email === me.email : !c.owner && c.name === me.name,
    text: c.body, at: c.created_at, ...(c.t !== null && { secs: c.t }), ...(c.t_out !== null && { to: c.t_out }), ...(c.draw?.length && { ink: c.draw }), ...(c.resolved && { done: true }), ...(c.sent_at !== null && { sent: true }), ...(c.parent && { re: c.parent }),
  }
}

/** how a project is held up, when it is */
const halted = (status: string): Pick<Project, "halt"> => status === "failed" ? { halt: "failed" } : status === "stopped" ? { halt: "stopped" } : {}
const making = (status: string) => status === "queued" || status === "working"

/** A project in a list: how many cuts stand where, and the one picture it goes by. */
export function fromCard(c: CardJson): Project {
  const cuts = (Object.keys(c.cuts) as Status[]).flatMap(status => Array.from({ length: c.cuts[status] }, () => status))
  return {
    id: c.id, space: c.client ?? "", name: c.title, at: c.updated_at, began: c.created_at, axes: {}, view: { on: [], hide: {} }, notes: [], report: -1, open: c.status === "needs_you" || c.status === "needs_info", marked: false, whole: false, archived: c.cleared, ...halted(c.status), ...(c.workflow && { flow: c.workflow }), ...(c.due && { due: c.due }),
    ...(!cuts.length && making(c.status) && { brief: "" }),
    // the picture is the first one still to look at, which is the one poster() takes
    cuts: cuts.map((status, i): Cut => ({ id: `~${i}`, of: `~${i}`, n: i + 1, name: "", type: c.face?.type ?? "video", at: {}, status, src: c.face?.url ?? "", file: "", report: -1, media: i })),
  }
}

/** A project that is open: its matrix, its comments and its dates. */
export function fromCuts(p: Project, j: CutsJson, comments: CommentJson[], me: Me, face: Parameters<typeof noteOf>[3], whole?: WholeJson): Project {
  const m = matrixOf(j), all = j.dates?.find(d => !Object.keys(d.on).length)?.due, phases = (j.dates ?? []).filter(d => Object.keys(d.on).length).map(d => ({ on: fromPlace(d.on), due: d.due })), { due: _d, brief: _b, halt: _h, wait: _w, told: _t, things: _g, ...rest } = p, wait = whole && waitOf(whole, !me.email), status = whole?.status ?? j.status
  const kept = p.whole ? { on: p.view.on.filter(k => m.axes[k]), hide: p.view.hide } : { on: Object.keys(m.axes).filter(k => !m.axes[k].version), hide: {} }
  return {
    ...rest, ...m, view: kept, whole: true, report: j.report, open: j.can_send, marked: j.can_send && j.cuts.some(c => c.mark), ...halted(status),
    notes: comments.map(c => noteOf(c, m.cuts, me, face)), ...(all && { due: all }), ...(phases.length && { phases }), ...(!m.cuts.length && (making(status) || halted(status).halt) && { brief: whole?.input ?? "" }), ...(wait && { wait }), ...(whole && toldOf(whole)),
  }
}
