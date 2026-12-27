import type { Thing, Wait } from "./wait"

/** Who wrote or did something, as a page shows them. */
export type Face = { name: string; pic: string }
/** A mark drawn on a frame, as raea cloud keeps it: its points across and down the picture, 0 to 1. */
export type Ink = { k: "pen" | "arrow" | "rect"; c: string; p: number[] }
/** Where something sits: one value, or several, on each group. A group left out means all of it. `*` is everything, `id` one cut. */
export type Address = Record<string, string | string[]>
export type Value = { id: string; name: string; pic?: string }
export type Axis = { name: string; plural: string; version?: boolean; values: Value[] }
/** "changes" is a mark somebody left; "changing" is raea at work, once it was sent back. */
export type Status = "review" | "changes" | "changing" | "approved"
export type Cut = { id: string; /** the cut it is a version of, which is what raea cloud knows it by */ of: string; n: number; name: string; type: "video" | "image" | "playable"; at: Address; status: Status; src: string; /** where its file is: the round, and its place in it */ report: number; media: number; also?: number[]; file: string }
export type Note = { id: string; on: Address; by: Face; /** left on the review link, by somebody at the client */ guest: boolean; /** yours, so yours to change */ mine: boolean; text: string; secs?: number; /** where the stretch ends, when it covers more than a moment */ to?: number; ink?: Ink[]; done?: boolean; /** it went to the agent, so its words stay */ sent?: boolean; /** the comment it answers */ re?: string; at: number }
/** The only thing a person changes about a matrix: which groups are on, and which values are hidden. */
export type View = { on: string[]; hide: Record<string, string[]> }
/** A date on a group, put there the same way a comment is */
export type Phase = { on: Address; due: number }
export type Project = {
  id: string; space: string; name: string; at: number; /** when it was started */ began?: number; axes: Record<string, Axis>; cuts: Cut[]; view: View; notes: Note[]
  /** what was asked, while there is nothing to watch yet */ brief?: string
  /** the workflow it was started from */ flow?: string
  /** the round a mark and a send answer, so a newer one is never answered by mistake */ report: number
  /** it is stopped for a review that can be sent */ open: boolean
  /** something is marked and not sent yet */ marked: boolean
  /** when the client needs it, or the last of it */ due?: number
  /** groups of it that are due on a day of their own */ phases?: Phase[]
  halt?: "stopped" | "cancelled" | "failed"; /** why it could not be finished, in plain words */ trouble?: string; archived?: boolean
  /** what it needs from you besides marks on its videos */ wait?: Wait
  /** what was said last, and its files, for when there is no video */ told?: string; things?: Thing[]
  /** on a client's link: who makes it, and whether its files stay here */ maker?: string; locked?: boolean
  /** a list only knows how many cuts stand where; the rest is read when it is opened */ whole: boolean
}

export const STATUS: Axis = { name: "Status", plural: "", values: [{ id: "review", name: "To review" }, { id: "changes", name: "Needs changes" }, { id: "changing", name: "Being changed" }, { id: "approved", name: "Approved" }] }
export const list = (v?: string | string[]) => (v === undefined ? [] : Array.isArray(v) ? v : [v])
/** Does a cut belong to a place? A group either side leaves out is a match. */
export const inside = (at: Address, a: Address) => Object.keys(a).every(k => at[k] === undefined || list(a[k]).some(v => list(at[k]).includes(v)))
export const same = (a: Address, b: Address) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())
export const place = (c: Cut): Address => ({ ...c.at, id: c.id, status: c.status, "*": "all" })
export const within = (c: Cut, a: Address) => inside(place(c), a)
export const tone = (axes: Record<string, unknown>, k: string) => (axes[k] ? "t" + (Object.keys(axes).indexOf(k) % 4) : "")
const versionOf = (axes: Record<string, Axis>) => Object.keys(axes).find(k => axes[k].version)

/** Are there groups to lay out, besides which version a file is? Without any, a project is just its pictures. */
export const grouped = (axes: Record<string, Axis>) => Object.keys(axes).some(k => !axes[k].version)
/** "V1", for a file that has a newer one. */
export const versionName = (p: Pick<Project, "axes">, c: Cut) => { const k = versionOf(p.axes); return k && c.id !== c.of ? p.axes[k].values.find(v => v.id === list(c.at[k]).at(-1))?.name : undefined }
/** The file a comment was left on, when it is an earlier or later version of this one. */
export const elsewhere = (p: Pick<Project, "cuts">, c: Cut, n: Pick<Note, "on">) => typeof n.on.id === "string" && n.on.id !== c.id ? p.cuts.find(x => x.id === n.on.id && x.of === c.of) : undefined
/** What was said about a cut, in every version of it: the newest is where you see whether it was done. */
export const saidOf = (p: Pick<Project, "cuts" | "notes">, c: Cut) => p.notes.filter(n => !n.re && (within(c, n.on) || !!elsewhere(p, c, n)))

/** The cuts that count: the newest version of each. */
export const newest = (p: Project) => { const k = versionOf(p.axes), v = k && p.axes[k].values.at(-1)!.id; return p.cuts.filter(c => !k || list(c.at[k]).includes(v!)) }

/** When a video is due: by the closest date on it, so one cell can differ from its row. Two dates just as close means the earlier one. */
export const dueOf = (p: Project, c: Cut) => (p.phases ?? []).filter(x => within(c, x.on)).sort((a, b) => Object.keys(b.on).length - Object.keys(a.on).length || a.due - b.due)[0]?.due ?? p.due
export type Stage = { due: number; cuts: Cut[]; /** the groups it was put on */ ons: Address[]; /** everything nobody gave a date of its own */ rest: boolean }
/** Every date of a project in order, with the videos that go by it. */
export const plan = (p: Project): Stage[] => {
  const l = newest(p), all = [...new Set(l.map(c => dueOf(p, c)))].filter((d): d is number => d !== undefined).sort((a, b) => a - b)
  return all.map(due => ({ due, cuts: l.filter(c => dueOf(p, c) === due), ons: (p.phases ?? []).filter(x => x.due === due).map(x => x.on), rest: l.some(c => dueOf(p, c) === due && !(p.phases ?? []).some(x => within(c, x.on))) }))
}
/** The date that matters now: the first with something left to approve. */
export const nextDue = (p: Project) => newest(p).length ? plan(p).find(s => s.cuts.some(c => c.status !== "approved"))?.due ?? p.due : [...(p.phases ?? []).map(x => x.due), ...(p.due ? [p.due] : [])].sort((a, b) => a - b)[0]
/** Turn a group of the matrix on or off. What was hidden in it comes back with it. */
export const turn = (v: View, k: string): View => { const { [k]: _, ...hide } = v.hide; return { hide, on: v.on.includes(k) ? v.on.filter(x => x !== k) : [...v.on, k] } }
export type Block = { row: number; col: number; at: Address; cuts: Cut[] }
/** The first group that is on makes the columns, the rest nest down the side. With one or none left, status fills in. */
export const arrange = ({ axes, cuts, view }: Pick<Project, "axes" | "cuts" | "view">) => {
  const on = Object.keys(axes).filter(k => view.on.includes(k)), ver = versionOf(axes), column = on.find(k => k !== ver), rest = on.filter(k => k !== column && axes[k].values.length > 1)
  const levels = rest.length ? rest : ["status"], all: Record<string, Axis> = { ...axes, status: STATUS }
  const values = (k: string) => all[k].values.filter(v => !view.hide[k]?.includes(v.id)), last = ver && values(ver).at(-1)?.id
  const cols: Value[] = column ? values(column) : [{ id: "", name: "" }]
  const seen = cuts.filter(c => Object.keys(axes).every(k => values(k).some(v => list(c.at[k]).includes(v.id))) && (!ver || levels.includes(ver) || list(c.at[ver]).includes(last!)))
  const rows = levels.reduce<Address[]>((l, k) => l.flatMap(a => values(k).map(v => ({ ...a, [k]: v.id }))), [{}]).filter(r => seen.some(c => within(c, r)))
  const blocks = rows.flatMap((r, row) => cols.map((v, col): Block => { const at = column ? { ...r, [column]: v.id } : r; return { row, col, at, cuts: seen.filter(c => within(c, at)) } })).filter(b => b.cuts.length)
  return { all, column, cols, levels, rows, blocks, seen: [...new Set(blocks.flatMap(b => b.cuts))] }
}

export const and = (l: string[]) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l.at(-1))
const CALLED: Record<Cut["type"], string> = { video: "video", image: "picture", playable: "playable" }
export const things = (p: Project, n: number) => { const l = new Set(p.cuts.map(c => c.type)); return `${n} ${l.size > 1 ? "file" : CALLED[[...l][0] ?? "video"]}${n === 1 ? "" : "s"}` }
/** "48 cuts from 6 hooks, 4 bodies and 2 endings" */
export const contents = (p: Project) => {
  if (p.brief !== undefined) return p.brief
  const n = newest(p).length, groups = Object.values(p.axes).filter(a => !a.version).map(a => `${a.values.length} ${a.plural}`)
  return `${n} ${n === 1 ? "video" : groups.length ? "cuts" : "videos"}${groups.length ? " from " + and(groups) : ""}`
}
/** A project's status is only ever worked out from its cuts, so the two can't disagree. */
export const standing = (p: Project): { status: Status | "started" | "stopped" | "cancelled" | "failed"; text: string } => {
  if (p.halt) return { status: p.halt, text: { stopped: "Stopped", cancelled: "Cancelled", failed: "Couldn’t finish" }[p.halt] }
  if (p.brief !== undefined) return { status: "started", text: "Just started" }
  if (!p.cuts.length && needsYou(p)) return { status: "review", text: "Waiting for you" }
  if (!p.cuts.length) return { status: "approved", text: "Finished" }
  const l = newest(p), n = (s: Status) => l.filter(c => c.status === s).length
  return n("review") ? { status: "review", text: `${n("review")} to review` } : n("changes") || p.marked ? { status: "review", text: "Ready to send on" } : n("changing") ? { status: "changing", text: `${n("changing")} being changed` } : { status: "approved", text: "Approved" }
}
export const span = (n: Pick<Note, "secs" | "to">) => (n.secs === undefined ? "" : n.to ? `${clock(n.secs)} to ${clock(n.to)}` : clock(n.secs))
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`

/** The one picture a project goes by, everywhere: the first cut still to review, or else its first. */
export const poster = (p: Project) => { const l = newest(p); return l.find(c => c.status === "review") ?? l[0] }

/** What is still open on a project. Never stored: it is worked out from the cuts, so it can't be out of date.
 *  Each cut waits on exactly one side: raea while it is being changed, otherwise whoever reviews it. */
export type Open = { kind: "review" | "changing" | "making"; cuts: Cut[] }
export const openOn = (p: Project): Open[] => {
  if (p.archived || p.halt) return []
  if (p.brief !== undefined) return [{ kind: "making", cuts: [] }]
  const cuts = newest(p), changing = cuts.filter(c => c.status === "changing"), ours = cuts.filter(c => c.status === "review" || c.status === "changes" || (p.marked && c.status === "approved"))
  return ([{ kind: "review", cuts: ours }, { kind: "changing", cuts: changing }] as Open[]).filter(o => o.cuts.length)
}
/** What a comment is about, when its frame can't say it: the parts of the matrix it covers, or which cut of many. */
export const tagsOf = (p: Project, n: Note): { k: string; name: string }[] => {
  const { id, ...at } = n.on, all: Record<string, Axis> = { ...p.axes, status: STATUS }
  if (n.on["*"]) return [{ k: "", name: "Everything" }]
  if (typeof id === "string") return Object.keys(p.axes).length ? p.cuts.filter(c => c.id === id).map(c => ({ k: "", name: c.name })) : []
  if (Array.isArray(id)) return [{ k: "", name: `${id.length} videos` }]
  return Object.keys(at).flatMap(k => list(at[k]).flatMap(v => all[k]?.values.find(x => x.id === v)?.name ?? []).map(name => ({ k, name })))
}

/** It waits on somebody here: a review to finish, or a failure to look at. */
export const needsYou = (p: Project) => !p.archived && (p.open || !!p.wait || p.halt === "failed")
