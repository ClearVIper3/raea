// Every workflow of the workspace as one drawing: how work comes in at the top, one column a workflow, where it goes at the
// bottom. raea cloud keeps each workflow on its own (a trigger, with versions), so a column is one of them, and a part that
// says the same in several neighbours is drawn once across them: changed there, it is changed in each. Nothing here is kept
// anywhere else; what isn't saved yet is a patch a workflow.
import type { Ask } from "./start"

export type Made = { id: string; kind: "agent"; name: string; agent: string | null; makes: string; checks: string[]; onFail: "retry" | "stop" }
export type Stop = { id: string; kind: "person"; name: string; stop: string | null; who: string; decides: "approve" | "fill"; questions: Ask[] }
export type Step = Made | Stop
export type Goes = { via: string; to: string; accounts?: string[]; auto?: boolean }
export type Workflow = {
  id: string; agent: string; skill: string | null; name: string; kind: string; client: string | null; paused: boolean; url?: string | null
  input: Ask[] | null; steps: Step[] | null; note: string; watch: { app: string; where: string; signal: string; value: string; field?: string } | null
  schedule: { at: number; repeat: string | null } | null; reply: Goes; deliver: Goes[]
}
export type Patch = Partial<Workflow>
/** what isn't saved yet, by workflow */
export type Draft = Record<string, Patch>
export type Version = { n: number; at: number; by: string; note?: string }

export const now = (l: Workflow[], d: Draft): Workflow[] => l.map(w => (d[w.id] ? { ...w, ...d[w.id] } : w))
/** the draft with a change in it, less whatever is as it was saved */
export const change = (l: Workflow[], d: Draft, id: string, p: Patch): Draft => {
  const was = l.find(w => w.id === id)!, next = Object.fromEntries(Object.entries({ ...d[id], ...p }).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k as keyof Workflow])))
  const { [id]: _, ...rest } = d; return Object.keys(next).length ? { ...rest, [id]: next } : rest
}

export type Node = { id: string; kind: "start" | "form" | "work" | "step" | "end"; /** the workflows it is part of */ on: string[]; step?: Step; x: number; y: number; w: number; h: number; row: number }
export type Drawing = { nodes: Node[]; lines: { id: string; d: string }[]; /** where a "no" goes: from a person back to what made it */ ways: { id: string; from: string; to: string; /** shown before anything is pressed: the first stop after what it goes back to */ calm: boolean; d: string }[]; /** the workflows that make one kind of thing, framed together once there are two kinds */ frames: { name: string; x: number; y: number; w: number; h: number }[]; w: number; h: number }
/** the row the workflows themselves stand on */
const WORK = 2
const W = 296, COL = 372, GAP = 46, SPLIT = 44, H = { start: 80, form: 168, work: 168, agent: 172, person: 84, end: 80 }

/** what makes two parts the same one: everything they say, but not their ids */
const says = ({ id: _, ...x }: Step) => JSON.stringify(x)
const inOf = (w: Workflow) => JSON.stringify([w.kind, w.watch, w.schedule?.repeat, w.kind === "schedule" && w.schedule?.at])
const outOf = (w: Workflow) => JSON.stringify([w.reply, w.deliver])
/** neighbours that say the same, together */
const runs = (l: Workflow[], key: (w: Workflow) => string | undefined): Workflow[][] => l.reduce<Workflow[][]>((o, w) => { const last = o.at(-1), k = key(w); if (last && k !== undefined && key(last[0]) === k) last.push(w); else o.push([w]); return o }, [])

export function draw(all: Workflow[], family: (w: Workflow) => string = () => ""): Drawing {
  const kinds = [...new Set(all.map(family))], framed = kinds.length > 1, l = kinds.flatMap(k => all.filter(w => family(w) === k)), xs = new Map(l.map((w, i) => [w.id, COL / 2 + i * COL + (framed ? kinds.indexOf(family(w)) * SPLIT : 0)])), wide = l.length ? xs.get(l.at(-1)!.id)! + COL / 2 : 0, mid = (on: string[]) => on.reduce((a, i) => a + xs.get(i)!, 0) / (on.length || 1)
  const nodes: Omit<Node, "y">[] = [], add = (id: string, kind: Node["kind"], ws: Workflow[], row: number, h: number, step?: Step) => { const on = ws.map(w => w.id); nodes.push({ id, kind, on, step, row, h, w: W, x: mid(on) }) }
  for (const r of runs(l, inOf)) add("in-" + r[0].id, "start", r, 0, H.start)
  /* where a form is filled in, raea reads it first and asks for what is missing */
  for (const r of runs(l, w => w.kind !== "schedule" && w.input?.length ? inOf(w) : undefined)) if (r[0].kind !== "schedule" && r[0].input?.length) add("form-" + r[0].id, "form", r, 1, H.form)
  for (const w of l) add(w.id, "work", [w], WORK, H.work)
  /* neighbours that finish the same way do it together: every step from there on is one part across them. A last word from
     a person stands at the foot too, beside the others'. Everything else follows its own workflow down */
  const steps = (w: Workflow) => w.steps ?? [], tail = (w: Workflow, j: number) => steps(w).length > j ? JSON.stringify(steps(w).slice(-1 - j).map(says)) : undefined, most = Math.max(0, ...l.map(w => steps(w).length))
  const foot = Array.from({ length: most }, (_, j) => runs(l, w => { const t = tail(w, j); return t && family(w) + t }).filter(r => tail(r[0], j) && (r.length > 1 || (j === 0 && steps(r[0]).at(-1)!.kind === "person")))), deep = foot.filter(r => r.length).length, stood = (w: Workflow) => foot.filter(rs => rs.some(r => r.includes(w))).length
  const low = Math.max(WORK, ...l.map(w => WORK + steps(w).length - stood(w))), put = (r: Workflow[], s: Step, row: number) => add(`${r[0].id}/${s.id}`, "step", r, row, s.kind === "agent" ? H.agent : H.person, s)
  for (const w of l) steps(w).slice(0, steps(w).length - stood(w)).forEach((s, i) => put([w], s, WORK + 1 + i))
  foot.forEach((rs, j) => { for (const r of rs) put(r, steps(r[0]).at(-1 - j)!, low + deep - j) })
  for (const r of runs(l, outOf)) add("out-" + r[0].id, "end", r, low + deep + 1, H.end)

  const tall: number[] = [], top: number[] = []; for (const n of nodes) tall[n.row] = Math.max(tall[n.row] ?? 0, n.h)
  let y = 0; for (let i = 0; i < low + deep + 2; i++) { top[i] = y; if (tall[i]) y += tall[i] + (i === WORK - 1 ? framed ? GAP * 2.6 : GAP * 1.6 : GAP); else if (i === WORK - 1 && framed) y += GAP * 1.6 }
  const placed: Node[] = nodes.map(n => ({ ...n, y: top[n.row] + ((tall[n.row] ?? n.h) - n.h) / 2 })), port = (n: Node, id: string) => n.x + (n.on.indexOf(id) - (n.on.length - 1) / 2) * 9
  const bend = (x0: number, y0: number, x1: number, y1: number) => x0 === x1 ? `L${x1} ${y1}` : `C${x0} ${(y0 + y1) / 2} ${x1} ${(y0 + y1) / 2} ${x1} ${y1}`
  const lines = l.map(({ id }) => { const c = xs.get(id)!, way = placed.filter(n => n.on.includes(id)).sort((a, b) => a.row - b.row)
    return { id, d: way.slice(1).map((b, i) => { const a = way[i], x0 = port(a, id), x1 = port(b, id), y0 = a.y + a.h - 2, y1 = b.y + 2, turn = top[b.row] - (b.kind === "work" && framed ? 62 : GAP)
      /* down its own column first, across only where it has to be */
      return `M${x0} ${y0}` + ((b.row - a.row > 1 && x1 !== c) || (b.kind === "work" && framed) ? bend(x0, y0, c, turn) + bend(c, turn, x1, y1) : bend(x0, y0, x1, y1)) }).join("") } })
  const back = placed.flatMap(s => s.step?.kind !== "person" ? [] : s.on.flatMap(id => { const t = placed.filter(n => n.step?.kind === "agent" && n.on.includes(id) && n.row < s.row).at(-1); if (!t) return []
    const x = t.x + t.w / 2 + 36, x0 = Math.min(x, s.x + s.w / 2), y0 = s.y + s.h / 2, y1 = t.y + t.h / 2, r = 24, straight = x > s.x + s.w / 2
    return [{ id: `${s.id}-${t.id}`, from: s.id, to: t.id, calm: !placed.some(n => n.step?.kind === "person" && n.on.includes(id) && n.row > t.row && n.row < s.row), d: straight ? `M${x0} ${y0}H${x - r}Q${x} ${y0} ${x} ${y0 - r}V${y1 + r}Q${x} ${y1} ${x - r} ${y1}H${t.x + t.w / 2 + 5}` : `M${x} ${s.y}V${y1 + r}Q${x} ${y1} ${x - r} ${y1}H${t.x + t.w / 2 + 5}` }] }))
  const ways: Drawing["ways"] = back.filter((w, i) => back.findIndex(x => x.id === w.id) === i)
  /* and from what is missing to whoever sent it */
  for (const f of placed) if (f.kind === "form") { const a = placed.find(n => n.kind === "start" && n.on.includes(f.on[0]))!, x = f.x + f.w / 2 + 48, y0 = f.y + f.h / 2, y1 = a.y + a.h / 2, r = 24; ways.push({ id: `${f.id}-${a.id}`, from: f.id, to: a.id, calm: true, d: `M${f.x + f.w / 2} ${y0}H${x - r}Q${x} ${y0} ${x} ${y0 - r}V${y1 + r}Q${x} ${y1} ${x - r} ${y1}H${a.x + a.w / 2 + 5}` }) }
  /* a frame ends where its workflows meet another family's */
  const frames = !framed ? [] : kinds.map(name => { const ids = l.filter(w => family(w) === name).map(w => w.id), own = placed.filter(n => n.row >= WORK && n.on.every(i => ids.includes(i))), met = Math.min(...placed.filter(n => n.row > WORK && n.on.some(i => ids.includes(i)) && !n.on.every(i => ids.includes(i))).map(n => n.row), Infinity), x = xs.get(ids[0])! - COL / 2, y = top[WORK] - 54
    return { name, x, y, w: xs.get(ids.at(-1)!)! + COL / 2 - x, h: Math.max(...own.filter(n => n.row < met).map(n => n.y + n.h)) + 20 - y } })
  return { nodes: placed, lines, ways, frames, w: wide, h: Math.max(...placed.map(n => n.y + n.h), 0) }
}

/** the part a node draws, in one workflow of those it is on */
export const partIn = (w: Workflow, step: Step) => w.steps?.find(s => says(s) === says(step))
/** a step changed wherever it is drawn: the same in every workflow it is on */
export const setStep = (l: Workflow[], d: Draft, n: Node, x: Partial<Made> | Partial<Stop>): Draft => n.on.reduce((o, id) => { const w = now(l, o).find(w => w.id === id)!, was = partIn(w, n.step!); return change(l, o, id, { steps: w.steps!.map(s => (s === was ? ({ ...s, ...x } as Step) : s)) }) }, d)
export const dropStep = (l: Workflow[], d: Draft, n: Node): Draft => n.on.reduce((o, id) => { const w = now(l, o).find(w => w.id === id)!, was = partIn(w, n.step!); return change(l, o, id, { steps: w.steps!.filter(s => s !== was) }) }, d)
const key = () => "s-" + Math.random().toString(36).slice(2, 8)
export const newMade = (name: string, makes: string): Made => ({ id: key(), kind: "agent", name, agent: null, makes, checks: [], onFail: "retry" })
/** a person's say. It names no stop of raea's own: a workflow has each of those once */
export const newStop = (name: string): Stop => ({ id: key(), kind: "person", name, stop: null, who: "assignee", decides: "approve", questions: [] })
/** a new step after a part, or first when it is the workflow's own card */
export const addStep = (l: Workflow[], d: Draft, id: string, step: Step, after?: Step): Draft => { const w = now(l, d).find(w => w.id === id)!, steps = w.steps ?? [], at = after ? steps.indexOf(partIn(w, after)!) + 1 : 0; return change(l, d, id, { steps: steps.toSpliced(at, 0, step) }) }

/** a draft as it is sent: without the lines nobody filled in */
export const tidy = (d: Draft): Draft => Object.fromEntries(Object.entries(d).map(([id, p]) => [id, { ...p,
  ...(p.input && { input: p.input.map(a => ({ ...a, label: a.label.trim(), options: (a.options ?? []).map(o => o.trim()).filter(Boolean) })) }),
  ...(p.steps && { steps: p.steps.map(s => (s.kind === "agent" ? { ...s, checks: s.checks.map(c => c.trim()).filter(Boolean) } : s)) }) }]))

/** why a change can't be saved as it is: the names raea cloud would refuse */
export const unfinished = (l: Workflow[], d: Draft): string | undefined => now(l, d).filter(w => d[w.id]).flatMap(w => [w.name.trim() ? [] : [w.id], (w.input ?? []).some(a => !a.label.trim() || (a.type === "choice" && !a.options?.some(o => o.trim()))) ? [w.id] : [], (w.steps ?? []).filter(s => !s.name.trim() || (s.kind === "agent" && !s.makes.trim())).map(s => `${w.id}/${s.id}`)].flat())[0]
/** what raea cloud may be told changed while it answers: its own fields, not where a workflow belongs */
export const ASKED = ["name", "note", "input", "steps", "deliver"] as const
