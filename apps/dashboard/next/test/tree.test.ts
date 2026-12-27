// The workflows as one drawing, and a drawing's changes as saves
import { expect, test } from "bun:test"
import { live } from "../src/live"
import { addStep, change, draw, dropStep, newMade, newStop, now, setStep, tidy, unfinished, type Draft, type Workflow } from "../src/tree"

const made = (id: string, name = id) => ({ id, kind: "agent" as const, name, agent: null, makes: "something", checks: [], onFail: "retry" as const })
const stop = (id: string, who = "assignee") => ({ id, kind: "person" as const, name: "Sign-off", stop: "deliver", who, decides: "approve" as const, questions: [] })
const flow = (id: string, x: Partial<Workflow> = {}): Workflow => ({ id, agent: "ag", skill: null, name: id, kind: "form", client: null, paused: false, input: [], steps: [made(id + "1"), stop("s")], note: "", watch: null, schedule: null, reply: { via: "none", to: "" }, deliver: [], ...x })
const three = [flow("a"), flow("b", { steps: [made("b1"), made("b2"), stop("other")] }), flow("c", { kind: "schedule", schedule: { at: 1, repeat: "+1w" }, steps: null })]

test("neighbours share what says the same: the way in, the last stop and the way out", () => {
  const d = draw(three), on = (id: string) => d.nodes.find(n => n.id === id)?.on
  expect(on("in-a")).toEqual(["a", "b"]); expect(on("in-c")).toEqual(["c"]); expect(on("a/s")).toEqual(["a", "b"]); expect(on("out-a")).toEqual(["a", "b", "c"])
  expect(d.nodes.filter(n => n.kind === "step").length).toBe(4)
  expect(draw([flow("a"), flow("b", { steps: [stop("s", "ana@studio.test")] })]).nodes.filter(n => n.step?.kind === "person").length).toBe(2)
})
test("nothing on the drawing covers anything else, and a no goes back to what came before it", () => {
  const d = draw(three)
  for (const a of d.nodes) for (const b of d.nodes) if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
  expect(d.ways.map(w => w.to).sort()).toEqual(["a/a1", "b/b2"]); expect(draw([]).nodes).toEqual([])
  expect(d.frames).toEqual([])
})
test("what somebody fills in is read before work starts, and goes back to them when something is missing", () => {
  const input = [{ key: "q", label: "Brief", type: "long" as const, required: true, options: [] }], d = draw([flow("a", { input }), flow("b", { input }), flow("c", { input, kind: "schedule", schedule: { at: 1, repeat: "+1w" } })])
  expect(d.nodes.filter(n => n.kind === "form").map(n => n.on)).toEqual([["a", "b"]]); expect(d.ways.find(w => w.from === "form-a")?.to).toBe("in-a")
})
test("two kinds of work stand in two frames, together whatever order they were made in, and never over each other", () => {
  const d = draw([flow("a"), flow("r", { steps: [made("r1")] }), flow("b")], w => w.id === "r" ? "Research" : "Video")
  expect(d.frames.map(f => f.name)).toEqual(["Video", "Research"]); const [v, r] = d.frames; expect(v.x + v.w).toBeLessThan(r.x)
  for (const n of d.nodes) if (n.kind === "work") { const f = n.id === "r" ? r : v; expect(n.x - n.w / 2 > f.x && n.x + n.w / 2 < f.x + f.w && n.y > f.y && n.y + n.h < f.y + f.h).toBe(true) }
  expect(d.nodes.find(n => n.kind === "step" && n.step?.kind === "person" && n.on.length === 2)?.on).toEqual(["a", "b"])
})
test("workflows that finish the same way share every step from there, once, and one before that stays its own", () => {
  const x = (id: string, first: string[]) => flow(id, { steps: [...first.map(n => made(id + n, n)), made(id + "e", "Edit"), stop("r", "ana@studio.test"), stop("s")] }), d = draw([x("a", []), x("b", ["Film"])]), steps = d.nodes.filter(n => n.kind === "step").sort((p, q) => p.y - q.y)
  expect(steps.map(n => [n.step!.name, n.on.length])).toEqual([["Film", 1], ["Edit", 2], ["Sign-off", 2], ["Sign-off", 2]]); expect(new Set(d.ways.map(w => w.id)).size).toBe(d.ways.length)
  for (const a of d.nodes) for (const b of d.nodes) if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
})
test("a shared stop is changed in each workflow it is on, and put back it is no change at all", () => {
  const n = draw(three).nodes.find(n => n.id === "a/s")!, d = setStep(three, {}, n, { who: "link" })
  expect(Object.keys(d)).toEqual(["a", "b"]); expect(now(three, d).slice(0, 2).map(w => (w.steps!.at(-1) as { who: string }).who)).toEqual(["link", "link"])
  const again = draw(now(three, d)).nodes.find(n => n.id === "a/s")!; expect(setStep(three, d, again, { who: "assignee" })).toEqual({})
  expect(now(three, dropStep(three, {}, n)).map(w => w.steps?.length)).toEqual([1, 2, undefined])
  expect(three[0].steps!.length).toBe(2)
})
test("a new step goes where it was asked for, and has to be named before it is saved", () => {
  const x = newMade("", ""), d = addStep(three, {}, "a", x, three[0].steps![0]); expect(now(three, d)[0].steps!.map(s => s.id)).toEqual(["a1", x.id, "s"])
  expect(unfinished(three, d)).toBe(`a/${x.id}`); expect(addStep(three, {}, "c", newStop("Look")).c.steps!.length).toBe(1); expect(unfinished(three, change(three, {}, "a", { name: "Ads" }))).toBeUndefined()
  expect(tidy({ a: { input: [{ key: "q", label: " Size ", type: "choice", required: false, options: ["9:16", " "] }] } }).a.input).toEqual([{ key: "q", label: "Size", type: "choice", required: false, options: ["9:16"] }])
})
test("asking builds on what isn't saved, saving sends only what changed, and asking saves nothing", async () => {
  const calls: { path: string; method: string; body: any }[] = []
  const l = live(async (path, init) => { calls.push({ path, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined }); return path.endsWith("/revise") ? { kind: "changes", say: "Done", patch: {} } : { data: three } })
  const d: Draft = change(three, {}, "a", { name: "Ads" }); await l.ask(now(three, d)[0], { ask: "shorter", history: [] })
  expect(calls).toHaveLength(1); expect(calls[0].body.draft.name).toBe("Ads"); expect(Object.keys(calls[0].body.draft)).not.toContain("client")
  await l.save(d); expect(calls.filter(c => c.method === "PATCH")).toEqual([{ path: "/v1/triggers/a", method: "PATCH", body: { name: "Ads" } }]); expect(l.get().trees).toEqual(three)
})
