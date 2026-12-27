import { expect, test } from "bun:test"
import { live } from "../src/live"
import { newest } from "../src/model"

/** a small raea cloud: one workspace, two projects, and every write kept */
function world() {
  const writes: [string, string, any][] = [], marks: Record<string, string | null> = {}
  const o = { lists: 0, refuse: "", slow: null as null | Promise<void> }
  const cuts = () => ({ project: "p1", status: "needs_you", report: 0, can_send: true, axes: [{ id: "hook", name: "Hook", values: [{ id: "a", name: "Ask" }, { id: "b", name: "Sign" }] }], dates: [], cuts: ["a", "b"].map((h, i) => ({ id: `c-${h}`, name: h, type: "video", at: { hook: h }, state: marks[h] ?? "review", mark: marks[h] ? { state: marks[h], at: 1, by: "Sam" } : null, rounds: [{ report: 0, media: i, url: `u${i}`, file: `${h}.mp4`, at: 1 }] })) })
  const card = (id: string) => ({ id, title: id, status: "needs_you", client: "cl", workflow: null, created_at: 1, updated_at: 1, cleared: false, cuts: { review: 2, changes: 0, changing: 0, approved: 0 }, axes: [], face: null, due: null })
  const comments: any[] = []
  const api = async (path: string, init: { method?: string; body?: string } = {}) => {
    const m = init.method ?? "GET", b = init.body ? JSON.parse(init.body) : undefined
    if (m !== "GET") { writes.push([m, path, b]); if (o.slow) { const w = o.slow; o.slow = null; await w } if (o.refuse) { const why = o.refuse; o.refuse = ""; throw new Error(why) } }
    if (path === "/v1/workspaces") return { data: [{ id: "w1", name: "One" }, { id: "w2", name: "Two" }], current: "w1" }
    if (path === "/v1/me") return { name: "Sam", email: "sam@studio.test" }
    if (path === "/v1/settings/people") return { data: [{ name: "Sam", email: "sam@studio.test", picture: "https://pics.test/sam" }] }
    if (path === "/v1/clients") return { data: [{ id: "cl", name: "Sunmelt", kit: { logo: "https://pics.test/l" }, goal: null }] }
    if (path === "/v1/triggers") return { data: [{ id: "in-1", kind: "form", name: "Ads", client: null, input: [{ key: "brief", label: "Brief", type: "long", required: true }] }, { id: "in-2", kind: "schedule", name: "Weekly" }] }
    if (path === "/v1/libraries") return { data: [{ id: "lb-2", client: "cl", sources: [] }, { id: "lb-main" }] }
    if (path === "/v1/libraries/lb-2/sources") return { id: "lb-2", sources: [{ id: "sr-1", app: b.app, ref: b.ref, direction: "in" }] }
    if (path.endsWith("/run")) return {}
    if (path === "/v1/projects" && m === "POST") return { id: "p1" }
    if (path === "/v1/projects?view=cards") { o.lists++; return { data: [card("p1"), card("p2")], has_more: false } }
    if (path === "/v1/projects/p1/cuts") { if (m === "POST") for (const h of b.on.hook ?? ["a", "b"].filter(h => !b.on.cut || b.on.cut.includes(`c-${h}`))) marks[h] = b.state; return cuts() }
    if (path === "/v1/projects/p1/due") return { ...cuts(), dates: b.due ? [{ on: b.on, due: b.due }] : [] }
    if (path === "/v1/projects/p1/comments") { if (m === "GET") return { data: [...comments] }; const c = { id: `rc${comments.length}`, report: b.report ?? 0, media: b.media ?? null, parent: b.parent ?? null, name: b.name, owner: true, email: "sam@studio.test", body: b.body, t: b.t ?? null, t_out: null, draw: null, created_at: 1, resolved: false, sent_at: null, ...(b.on && { on: b.on }) }; comments.push(c); return c }
    if (path === "/v1/projects/p1") return { id: "p1", title: "p1", status: "needs_you", client: "cl", input: "ask people" }
    if (path === "/v1/projects/p1/send") return {}
    throw new Error(`no ${m} ${path}`)
  }
  return { api, writes, marks, o }
}
const opened = async () => { const w = world(), l = live(w.api); await l.start(); await l.read("p1"); return { ...w, l, p: () => l.get().projects.find(p => p.id === "p1")! } }
const states = (p: any) => newest(p).map(c => c.status)

test("a workspace opens with its spaces, its people and all its projects, asked for once", async () => {
  const { l, o } = await opened(), s = l.get()
  expect(o.lists).toBe(1)
  expect([s.work, s.me.name, s.spaces[0].name, s.projects.map(p => p.id), s.ready]).toEqual(["w1", "Sam", "Sunmelt", ["p1", "p2"], true])
})
test("a mark on a row shows at once, goes as one write, and nothing is sent until somebody sends", async () => {
  const { l, p, writes } = await opened(), row = newest(p()).filter(c => c.at.hook === "a")
  const done = l.mark("p1", { hook: "a" }, row, "approved")
  expect(states(p())).toEqual(["approved", "review"])
  expect(await done).toBe(true); expect(p().marked).toBe(true)
  expect(writes).toEqual([["POST", "/v1/projects/p1/cuts", { on: { hook: ["a"] }, state: "approved", report: 0 }]])
})
test("a refused mark goes back, and says why in raea cloud's words", async () => {
  const { l, p, o } = await opened(); o.refuse = "A newer version came"
  expect(await l.mark("p1", { "*": "all" }, newest(p()), "approved")).toBe(false)
  expect(states(p())).toEqual(["review", "review"]); expect(l.get().trouble).toBe("A newer version came")
})
test("two quick marks: the slow answer to the first never undoes the second", async () => {
  const { l, p, o } = await opened(), [a, b] = newest(p()); let go = () => { }
  o.slow = new Promise(r => { go = r })
  const one = l.mark("p1", { id: a.id }, [a], "approved"), two = l.mark("p1", { id: b.id }, [b], "changes")
  expect(states(p())).toEqual(["approved", "changes"])
  go(); await one; expect(states(p())).toEqual(["approved", "changes"]); await two; expect(states(p())).toEqual(["approved", "changes"])
})
test("a comment goes to its file and moment, a group, or as an answer", async () => {
  const { l, p, writes } = await opened(), cuts = newest(p())
  await l.say("p1", { on: { id: "c-b" }, cuts, text: "tighter", secs: 2 }); await l.say("p1", { on: { hook: "a" }, cuts, text: "all of these" }); await l.say("p1", { on: { id: "c-b" }, cuts, text: "on it", re: "rc0" })
  expect(writes.map(w => w[2])).toEqual([{ body: "tighter", name: "Sam", report: 0, media: 1, t: 2 }, { body: "all of these", name: "Sam", on: { hook: ["a"] } }, { body: "on it", name: "Sam", parent: "rc0" }])
  expect(p().notes.map(n => [n.text, n.mine, n.by.pic])).toEqual([["tighter", true, "https://pics.test/sam"], ["all of these", true, "https://pics.test/sam"], ["on it", true, "https://pics.test/sam"]])
})
test("a date is put on and taken off", async () => {
  const { l, p } = await opened()
  await l.due("p1", { "*": "all" }, 500); expect(p().due).toBe(500)
  await l.due("p1", { "*": "all" }); expect(p().due).toBeUndefined()
})
test("another workspace never shows this one's work, even while it loads", async () => {
  const { l, api } = await opened(); const late = l.read("p1"); void l.enter("w2").catch(() => { }); await late
  expect(l.get().work).toBe("w2"); expect(l.get().projects.some(p => p.whole)).toBe(false); expect(api).toBeDefined()
})

test("a project starts for its client, pointed at the folder its brief links to", async () => {
  const { l, writes } = await opened(), url = "https://drive.google.com/drive/folders/abcdefghij12345", brief = `Cut these: ${url}`
  expect(l.get().flows.map(f => f.id)).toEqual(["in-1"])
  expect(await l.begin(l.get().flows[0], "cl", { said: { brief }, files: {}, due: 5 })).toBe("p1")
  expect(writes.map(w => w[1])).toEqual(["/v1/libraries/lb-2/sources", "/v1/libraries/lb-2/syncs/sr-1/run", "/v1/projects", "/v1/projects/p1/due"])
  expect(writes[2][2]).toEqual({ values: { brief }, footage: [{ library: "lb-2", source: "sr-1" }], client: "cl", workflow: "in-1", from: "dashboard" })
})

test("a folder that can't be synced doesn't stop the project, and is said", async () => {
  const { l, writes, o } = await opened(); o.refuse = "Drive isn't connected"
  expect(await l.begin(l.get().flows[0], "cl", { said: { brief: "https://drive.google.com/drive/folders/abcdefghij12345" }, files: {} })).toBe("p1")
  expect(writes.at(-1)![2].footage).toBeUndefined(); expect(l.get().trouble).toContain("Drive isn't connected")
})
