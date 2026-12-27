// What is known about one client's videos, as a matrix: which angle, hook or kind each was. Two sources, never added up:
// what was made for them (raea cloud's /v1/clients/:client/made) and what others in their field post (their swipe graph).
import type { Count, Kpi } from "./kpis"
import type { Cut, View } from "./model"

export type Spot = Record<string, string>
export type Factor = { id: string; name: string; values: { id: string; name: string; means?: string }[] }
export type Thing = { id: string; name: string; at: Spot; src: string; type: Cut["type"]; /** the project it is from, or the company that posted it */ from: string; when?: number; /** where to watch somebody else's */ link?: string; /** how it did against that account's usual */ did?: string; score?: number; /** what its ads counted */ counts?: Counts }
export type Counts = Partial<Record<Count, number>>
export type From = { id: string; name: string; at?: number }
export type Source = { factors: Factor[]; things: Thing[]; from: From[]; view: View; /** finished runs of a brief that is already counted */ again?: number }

export type MadeJson = { again: number; factors: { id: string; name: string; values: { id: string; name: string }[] }[]; projects: { id: string; title: string; at: number; cuts: { id: string; name: string; type: Cut["type"]; at: Spot; url: string }[] }[] }
export type ResultsJson = { connected: boolean; account: { id: string; name: string; currency: string } | null; accounts: { id: string; name: string }[]; read_at: number | null; error: string | null; ads: { project: string; cut: string; anySize?: boolean; counts: Counts }[]; others: { id: string; name: string; spend: number }[] }
export type GraphJson = { axes: { id: string; name: string; labels: { id: string; name: string; what: string }[] }[]; map?: { rows: string; cols: string }; brands: { id: string; name: string; flag?: string | null }[]; items: { id: string; url: string; brand: string; by: string; caption: string; posted_at: number | null; result?: { score?: number | null; label?: string }; cover: string | null; read?: { labels: Spot; summary: string }; added?: unknown }[] }

/** a group with the values something has, the most common first */
const factor = (id: string, name: string, values: Factor["values"], things: Thing[]): Factor => {
  const n = new Map<string, number>(); for (const t of things) if (t.at[id]) n.set(t.at[id], (n.get(t.at[id]) ?? 0) + 1)
  return { id, name, values: values.filter(v => n.has(v.id)).sort((a, b) => n.get(b.id)! - n.get(a.id)!) }
}
/** Two groups to start with, the ones that tell the most apart; a size says the least, so it waits in the filter. */
const start = (l: Factor[], first: string[] = []): View => ({ on: [...first, ...l.filter(f => f.values.length > 1 && f.id !== "size").map(f => f.id)].filter((x, i, a) => a.indexOf(x) === i && l.some(f => f.id === x)).slice(0, 2), hide: {} })
export const madeOf = (j: MadeJson): Source => {
  const things = j.projects.flatMap(p => p.cuts.map((c): Thing => ({ id: `${p.id}/${c.id}`, name: c.name, at: c.at, src: c.url, type: c.type, from: p.id, when: p.at }))), factors = j.factors.map(f => factor(f.id, f.name, f.values, things)).filter(f => f.values.length)
  return { factors, things, from: j.projects.map(p => ({ id: p.id, name: p.title, at: p.at })), view: start(factors), again: j.again }
}
/** What was made, as its ads did: only videos that ran, each with everything its ads counted. */
export const resultsOf = (made: Source, j: ResultsJson): Source => {
  const ran = new Map<string, Thing>()
  for (const a of j.ads) {
    const id = `${a.project}/${a.cut}`, was = ran.get(id), t = was ?? made.things.find(x => x.id === id); if (!t) continue
    const { size: _s, ...at } = t.at, counts: Counts = { ...was?.counts }
    for (const [k, n] of Object.entries(a.counts) as [Count, number][]) counts[k] = (counts[k] ?? 0) + n
    ran.set(id, { ...t, at: a.anySize ? at : t.at, counts })
  }
  const things = [...ran.values()], factors = made.factors.map(f => factor(f.id, f.name, f.values, things)).filter(f => f.values.length)
  return { factors, things, from: made.from.filter(p => things.some(t => t.from === p.id)), view: start(factors) }
}
const FEW = 10
/** One KPI over some videos: everything their ads counted, added up before it is divided. Nothing without both counts, and thin while so few have signed up, bought or clicked that the next one would move it. */
export function worth(l: Thing[], k: Kpi): { n: number; thin: boolean } | undefined {
  const sum = (c: Count) => l.reduce((n, t) => n + (t.counts?.[c] ?? 0), 0), under = sum(k.under), top = sum(k.top)
  if (!under || !l.some(t => t.counts?.[k.top] !== undefined)) return
  const real = ([k.top, k.under] as Count[]).filter(c => c !== "spend" && c !== "value")
  return { n: top / under, thin: Math.min(...(real.length ? real : ["sales" as const]).map(sum)) < FEW }
}
export const better = (k: Kpi) => (a: number, b: number) => (k.low ? a - b : b - a)
export const meets = (k: Kpi, goal: number, n: number) => (k.low ? n <= goal : n >= goal)
/** Only posts pulled from an account and read: one somebody added by hand was picked, so it can't be counted. */
export const foundOf = (j: GraphJson): Source => {
  const out = new Set(j.brands.filter(b => b.flag).map(b => b.id))
  const things = j.items.filter(i => i.read && !i.added && !out.has(i.brand)).map((i): Thing => ({ id: i.id, name: i.read!.summary || i.caption, at: i.read!.labels, src: i.cover ?? "", type: "image", from: i.brand, when: i.posted_at ?? undefined, link: /^https:\/\//.test(i.url) ? i.url : undefined, did: i.result?.label?.split(" · ")[0], score: i.result?.score ?? undefined }))
  const factors = j.axes.map(a => factor(a.id, a.name, a.labels.map(l => ({ id: l.id, name: l.name, means: l.what })), things)).filter(f => f.values.length)
  return { factors, things, from: j.brands.filter(b => things.some(t => t.from === b.id)).map(b => ({ id: b.id, name: b.name })), view: start(factors, j.map ? [j.map.cols, j.map.rows] : []) }
}

export const fits = (at: Spot, s: Spot) => Object.keys(s).every(k => at[k] === s[k])
export const sameSpot = (a: Spot, b: Spot) => Object.keys(a).length === Object.keys(b).length && fits(a, b)
export type Grid = { column?: Factor; levels: Factor[]; cols: Factor["values"]; rows: Spot[]; /** what the filter leaves in */ seen: Thing[]; cells: { row: number; col: number; at: Spot; n: number }[]; most: number }
/** The group that is on with the fewest values goes across, where room is short; the rest go down the side. */
export function grid({ factors, things }: Source, view: View): Grid {
  const shown = (f: Factor) => f.values.filter(v => !view.hide[f.id]?.includes(v.id)), on = factors.filter(f => view.on.includes(f.id)), column = [...on].sort((a, b) => shown(a).length - shown(b).length)[0], levels = on.filter(f => f !== column)
  const seen = things.filter(t => on.every(f => shown(f).some(v => v.id === t.at[f.id])))
  const rows = levels.reduce<Spot[]>((l, f) => l.flatMap(a => shown(f).map(v => ({ ...a, [f.id]: v.id }))), [{}]).filter(r => seen.some(t => fits(t.at, r))), cols = column ? shown(column).filter(v => seen.some(t => t.at[column.id] === v.id)) : []
  const cells = rows.flatMap((r, row) => (column ? cols : [undefined]).map((v, col) => { const at = v ? { ...r, [column!.id]: v.id } : r; return { row, col, at, n: seen.filter(t => fits(t.at, at)).length } }))
  return { column, levels, cols, rows, seen, cells, most: Math.max(1, ...cells.map(c => c.n)) }
}
/** A few to stand for a part of the matrix: one from each project or company first, so it shows how far they range. */
export const examples = (l: Thing[], n: number): Thing[] => {
  const nth = new Map<string, number>(), turn = l.filter(t => t.src).map(t => { const k = nth.get(t.from) ?? 0; nth.set(t.from, k + 1); return { t, k } })
  return turn.sort((a, b) => a.k - b.k).slice(0, n).map(x => x.t)
}
/** what has no place while these groups are on, because nobody wrote down which it was: never guessed at, and never left out without saying so */
export const unsorted = ({ things }: Source, view: View) => things.filter(t => view.on.some(k => !t.at[k])).length
/** What is open, taken apart by every group it doesn't name, the most common first. */
export const split = (factors: Factor[], l: Thing[], at: Spot) => factors.filter(f => !(f.id in at)).map(f => ({ f, l: f.values.map(v => ({ v, n: l.filter(t => t.at[f.id] === v.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n) })).filter(p => p.l.length > 1)
export const nameOf = (at: Spot, factors: Factor[]) => Object.keys(at).map(k => factors.find(f => f.id === k)?.values.find(v => v.id === at[k])?.name).filter(Boolean).join(" + ") || "Everything"
