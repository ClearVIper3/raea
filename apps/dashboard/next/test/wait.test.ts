import { expect, test } from "bun:test"
import { WAITS, card } from "../../mock-cuts"
import { guestApi, wholeOf } from "../src/link"
import { live } from "../src/live"
import { needsYou, standing } from "../src/model"
import { fromCard } from "../src/shape"
import { answerOf, askedOf, nameless, sayable, toldOf, waitOf, type WholeJson } from "../src/wait"

const at = (id: string, x: object = {}): WholeJson => ({ status: "needs_you", created_at: 1, updated_at: 1, ...(WAITS.find(w => w.id === id)), ...x })

test("each stop asks for its own thing, and nothing is asked once it is over", () => {
  expect(["w-plan", "w-look", "w-pick", "w-fewer", "w-brief"].map(id => waitOf(at(id))?.does)).toEqual(["approve", "seen", "choose", "fewer", "missing"])
  expect(waitOf(at("w-fewer"))).toMatchObject({ fewer: { count: 3, asks: 10 }, asks: [{ key: "open:0", type: "choice", open: true }] })
  expect(waitOf(at("w-done", { status: "done" }))).toBeUndefined(); expect(waitOf(at("w-plan", { status: "working", waiting: null }))).toBeUndefined()
})
test("a yes needs its questions, a no needs a reason, and the round goes with both", () => {
  const w = at("w-plan"), x = waitOf(w)!
  expect([sayable(x, { yes: true }), sayable(x, { yes: true, said: { size: "9:16" } }), sayable(x, { yes: false }), sayable(x, { yes: false, note: "Shorter" })]).toEqual([false, true, false, true])
  expect(answerOf(w, x, { yes: true, said: { size: "9:16" } })).toEqual({ approve: true, note: "", report: 0, answers: { size: "9:16" } })
  const p = at("w-pick"); expect(answerOf(p, waitOf(p)!, { yes: true, pick: 1 })).toMatchObject({ choice: 1, report: 0 })
  const l = at("w-look"); expect(answerOf(l, waitOf(l)!, { yes: true })).toMatchObject({ ack: true })
  const f = at("w-fewer"); expect(answerOf(f, waitOf(f)!, { yes: true, said: { "open:0": "The plain one" } })).toEqual({ report: 0, approve: true, note: "", answers: { "brief:open:0": "The plain one" } })
  expect(answerOf(f, waitOf(f)!, { yes: false })).toMatchObject({ approve: false, note: expect.stringContaining("10") })
})
test("a project that waits with nothing to watch stands with what is yours, not with what is finished", () => {
  const p = fromCard(card("waits", { ...at("w-plan"), created_at: "2026-01-01", updated_at: "2026-01-01" }))
  expect([needsYou(p), standing(p).text]).toEqual([true, "Waiting for you"])
  expect(needsYou(fromCard(card("waits", { ...at("w-brief"), created_at: "2026-01-01", updated_at: "2026-01-01" })))).toBe(true)
  expect(toldOf(at("w-plan")).things).toEqual([{ url: "https://files.test/spring-script.pdf", name: "spring-script.pdf" }])
})
test("it says which questions are open, and a file that goes by an id is called what it is called", () => {
  expect(waitOf(at("w-brief"))).toMatchObject({ does: "missing", open: ["What should they do after watching?", "Footage"], url: "https://files.test/form" })
  const w = at("w-plan", { reports: [{ links: ["https://files.test/f/ag_1/file-a8681a45?exp=1&sig=2"] }] })
  expect([nameless(w), nameless(at("w-plan"))]).toEqual([true, false])
  expect(toldOf(w).things[0].name).toBe("File 1"); expect(toldOf({ ...w, names: { "file-a8681a45": "Plan.pdf" } }).things[0].name).toBe("Plan.pdf")
  // a deck opens where it is drawn
  expect(toldOf({ ...w, names: { "file-a8681a45": "Pitch.deck.json" } }).things).toEqual([{ url: "https://files.test/deck/ag_1/file-a8681a45?exp=1&sig=2", name: "Pitch" }])
})

test("a brief from a form reads as its questions, and one written by hand as it was written", () => {
  expect(askedOf('What do you want to know?: Three openers: short ones  (the studio)\n{"product":{"id":"p"}}\nWhat is it for?  (the form):\nLine one\n\nLine two: more\nWhere?: Everywhere  (Ana)\n\nAttached:\n- a.pdf: https://files.test/a.pdf')).toEqual([
    { q: "What do you want to know?", a: "Three openers: short ones" }, { q: "What is it for?", a: "Line one\n\nLine two: more" }, { q: "Where?", a: "Everywhere" }, { a: "Attached:\n- a.pdf: https://files.test/a.pdf" }])
  expect(askedOf("Captions for the interview.\n\nKeep it short: ten words.")).toEqual([{ a: "Captions for the interview.\n\nKeep it short: ten words." }])
})

/** a link over one project with a comment thread on it */
function link(o: object = {}) {
  const sent: [string, any][] = [], state: any = { project: { id: "p1", title: "Spring", status: "needs_you", updated_at: 1 }, view: { waiting: { step: "Cuts", summary: "" }, reports: [{ links: ["a"] }], delivered: [] }, stops: [], rule: { who: "link" }, delivery: null, rounds: [], downloads: true, brand: null, ...o }
  const cuts = { project: "p1", status: state.project.status, report: 0, can_send: true, axes: [], cuts: [{ id: "c", name: "One", type: "video", at: {}, state: "review", mark: null, rounds: [{ report: 0, media: 0, url: "u", file: "f", at: 1 }] }], comments: [{ id: "rc1", report: 0, media: 0, parent: null, name: "Dana", owner: false, body: "Sooner", t: null, t_out: null, draw: null, created_at: 1, resolved: false, sent_at: null }] }
  const l = live(guestApi(async (path, init) => { sent.push([path, init?.body ? JSON.parse(init.body as string) : null]); return path.startsWith("/state") ? state : path === "/comments" ? { comment: { ...cuts.comments[0], id: "rc2", body: "New" } } : cuts }, () => "Dana", () => { }), undefined, true)
  l.am("Dana"); return { l, sent, state }
}
test("a client's link runs the same store on its own routes, by name, and never asks for the workspace's", async () => {
  const { l, sent } = link(), p = () => l.get().projects[0]
  await l.read("p1"); expect(p()).toMatchObject({ name: "Spring", whole: true, open: true, wait: { does: "approve", email: true } }); expect(p().notes[0]).toMatchObject({ guest: true, mine: true })
  await l.mark("p1", { id: "c" }, p().cuts, "approved"); await l.say("p1", { on: { id: "c" }, cuts: p().cuts, text: "New" }); await l.reword("p1", "rc1", "Later"); await l.send("p1", { yes: true, email: "dana@client.test" })
  const w = sent.filter(x => x[1])
  expect(w.map(x => x[0])).toEqual(["/cuts", "/comments", "/comments", "/send"]); expect(w.every(x => x[1].name === "Dana")).toBe(true)
  expect(w[2][1]).toMatchObject({ update: "rc1", body: "Later" }); expect(w[3][1]).toMatchObject({ email: "dana@client.test", report: 0 })
  expect(sent.some(x => x[0].startsWith("/v1"))).toBe(false); expect(sent.filter(x => x[0].includes("view=1"))).toHaveLength(1)
})
test("while the team is asked something, a link says it is being worked on", async () => {
  const { l } = link({ project: { id: "p1", title: "x", status: "needs_info", updated_at: 1 } }); await l.read("p1"); const p = l.get().projects[0]
  expect(p.wait).toBeUndefined(); expect(standing({ ...p, cuts: [], brief: p.brief ?? "" }).text).toBe("Just started")
})
test("on a link, finished work is signed off once, and what the team is asked isn't shown", () => {
  const done = (delivery: any, rounds: any[] = []) => waitOf(wholeOf(link({ project: { id: "p1", title: "x", status: "done", updated_at: 1 }, view: { waiting: null, reports: [], delivered: [], result: "Here" }, delivery, rounds }).state), true)
  expect(done({ approved: null, email: true })).toMatchObject({ done: true, email: true }); expect(done({ approved: "Dana", email: true })).toBeUndefined()
  expect(done({ approved: null, email: true }, [{ status: "working" }])).toBeUndefined()
  expect(waitOf(wholeOf(link({ project: { id: "p1", title: "x", status: "needs_info", updated_at: 1 } }).state), true)).toBeUndefined()
})
