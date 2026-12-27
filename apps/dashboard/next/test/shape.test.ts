import { expect, test } from "bun:test"
import { arrange, dueOf, elsewhere, grouped, newest, openOn, poster, saidOf, standing, versionName, within } from "../src/model"
import { fromCard, fromCuts, fromPlace, toPlace, type CardJson, type CommentJson, type CutsJson } from "../src/shape"

const me = { name: "Sam", email: "sam@studio.test" }, face = (n: string) => n
const round = (report: number, media: number) => ({ report, media, url: `https://files.test/${report}-${media}`, file: `f${report}-${media}.mp4`, at: 1 })
const cut = (id: string, hook: string, size: string, state: any, rounds: any[], mark: any = null) => ({ id, name: id, type: "video" as const, at: { hook, size, kind: "talk" }, state, mark, rounds })
// two hooks in two sizes; a-1 was sent back once and has a second file, the rest carried over
const j = (o: Partial<CutsJson> = {}): CutsJson => ({
  project: "p", status: "needs_you", report: 1, can_send: true,
  axes: [{ id: "hook", name: "Hook", values: [{ id: "a", name: "Ask" }, { id: "b", name: "Sign" }] }, { id: "kind", name: "Kind", values: [{ id: "talk", name: "Talk" }] }, { id: "size", name: "Size", values: [{ id: "1", name: "9:16" }, { id: "2", name: "4:5" }] }],
  cuts: [cut("a-1", "a", "1", "review", [round(0, 0), round(1, 0)]), cut("a-2", "a", "2", "approved", [round(0, 1)]), cut("b-1", "b", "1", "approved", [round(0, 2)]), cut("b-2", "b", "2", "review", [round(0, 3)])],
  dates: [], ...o,
})
const card = (o: Partial<CardJson> = {}): CardJson => ({ id: "p", title: "Park talks", status: "needs_you", client: "cl", workflow: "in", created_at: 1, updated_at: 2, cleared: false, cuts: { review: 2, changes: 0, changing: 0, approved: 2 }, axes: [], face: { url: "https://files.test/face", type: "video" }, due: null, ...o })
const said = (o: Partial<CommentJson> = {}): CommentJson => ({ id: "rc", report: 1, media: null, parent: null, name: "Sam", owner: true, body: "tighter", t: null, t_out: null, draw: null, created_at: 1, resolved: false, sent_at: null, email: me.email, ...o })
const whole = (o: Partial<CutsJson> = {}, notes: CommentJson[] = []) => fromCuts(fromCard(card()), j(o), notes, me, face)

test("the matrix has the groups that tell cuts apart, and each cut once in its newest version", () => {
  const p = whole()
  expect(Object.keys(p.axes)).toEqual(["hook", "size", "version"])
  expect(p.view.on).toEqual(["hook", "size"])
  expect(newest(p).map(c => c.id)).toEqual(["a-1", "a-2", "b-1", "b-2"])
  expect(arrange(p).blocks.map(b => b.cuts.length)).toEqual([1, 1, 1, 1])
  // the file before it is still there, under the version it was
  const old = p.cuts.find(c => c.id === "a-1~0")!
  expect(old.at.version).toEqual(["v1"]); expect(old.of).toBe("a-1"); expect(old.src).toEndWith("0-0")
  expect(p.cuts.find(c => c.id === "b-1")!.at.version).toEqual(["v1", "v2"])
})
test("one round has no versions to choose from", () => {
  expect(Object.keys(whole({ cuts: [cut("a-1", "a", "1", "review", [round(0, 0)]), cut("b-1", "b", "1", "review", [round(0, 1)])] }).axes)).toEqual(["hook", "size"])
})
test("a place goes to raea cloud and back; a status goes as the cuts it covers", () => {
  const p = whole()
  for (const on of [{}, { hook: ["a"] }, { hook: ["a"], size: ["1", "2"] }, { cut: ["a-1"] }, { cut: ["a-1", "b-2"] }]) { const a = fromPlace(on); expect(toPlace(a, p.cuts.filter(c => within(c, a)))).toEqual(on) }
  expect(toPlace({ status: "approved" }, newest(p).filter(c => c.status === "approved"))).toEqual({ cut: ["a-2", "b-1"] })
  // an older version is the same cut to raea cloud
  expect(toPlace({ id: "a-1~0" }, p.cuts.filter(c => c.id === "a-1~0"))).toEqual({ cut: ["a-1"] })
})
test("a comment sits on its file, its group or everything, and is yours only by your sign-in", () => {
  const [file, old, group, all, theirs, client] = whole({}, [said({ media: 0, t: 2, t_out: 4, draw: [{ k: "rect", c: "#fff000", p: [0, 0, 1, 1] }] }), said({ report: 0, media: 0 }), said({ on: { hook: ["b"] } }), said(), said({ email: "lee@studio.test" }), said({ owner: false, email: undefined })]).notes
  expect(file).toMatchObject({ on: { id: "a-1" }, secs: 2, to: 4, mine: true, guest: false, ink: [{ k: "rect" }] })
  expect(old.on).toEqual({ id: "a-1~0" })
  expect(group.on).toEqual({ hook: "b" }) // as the row's own heading has it, so its face shows there
  expect(all.on).toEqual({ "*": "all" })
  expect(theirs.mine).toBe(false)
  expect(client).toMatchObject({ mine: false, guest: true })
})
test("a guest owns what they wrote under their own name", () => {
  const p = fromCuts(fromCard(card()), j({ dates: undefined }), [said({ owner: false, name: "Ana", email: undefined }), said({ owner: false, name: "Bo", email: undefined })], { name: "Ana" }, face)
  expect(p.notes.map(n => n.mine)).toEqual([true, false]); expect(p.due).toBeUndefined()
})
test("the closest date counts for a cut, and the project's own for the rest", () => {
  const p = whole({ dates: [{ on: {}, due: 900 }, { on: { size: ["1"] }, due: 500 }] })
  expect(newest(p).map(c => dueOf(p, c))).toEqual([500, 900, 500, 900])
})
test("how a project stands, from its card and once it is open", () => {
  expect(standing(fromCard(card())).text).toBe("2 to review")
  expect(poster(fromCard(card())).src).toBe("https://files.test/face")
  expect(standing(fromCard(card({ status: "working", cuts: { review: 0, changes: 0, changing: 0, approved: 0 }, face: null }))).status).toBe("started")
  expect(standing(fromCard(card({ status: "failed" }))).status).toBe("failed")
  // finished with nothing to watch (a document) is finished, not just started
  expect(standing(fromCard(card({ status: "done", cuts: { review: 0, changes: 0, changing: 0, approved: 0 }, face: null }))).status).toBe("approved")
  expect(openOn(whole()).map(o => [o.kind, o.cuts.length])).toEqual([["review", 2]])
})
test("a failure that was fixed isn't kept, and a refresh keeps the groups you turned off", () => {
  const p = whole(), again = fromCuts({ ...p, halt: "failed", view: { on: ["size"], hide: { size: ["2"] } } }, j(), [], me, face)
  expect(again.halt).toBeUndefined(); expect(again.view).toEqual({ on: ["size"], hide: { size: ["2"] } })
})
test("a second version keeps the pictures, and what was said about the first is still listed on it", () => {
  const plain = { axes: [], cuts: [cut("a-1", "a", "1", "review", [round(0, 0), round(1, 0)]), cut("b-1", "b", "1", "approved", [round(0, 1)])] }
  const p = whole(plain, [said({ report: 0, media: 0, body: "bigger logo" }), said({ report: 0, media: 1, body: "good" }), said({ media: 0, body: "better" })])
  expect(Object.keys(p.axes)).toEqual(["version"]); expect(grouped(p.axes)).toBe(false); expect(grouped(whole().axes)).toBe(true)
  const now = p.cuts.find(c => c.id === "a-1")!, old = p.cuts.find(c => c.id === "a-1~0")!
  expect(saidOf(p, now).map(n => n.text)).toEqual(["bigger logo", "better"]); expect(saidOf(p, old).map(n => n.text)).toEqual(["bigger logo", "better"])
  expect(elsewhere(p, now, p.notes[0])).toBe(old); expect(elsewhere(p, now, p.notes[2])).toBeUndefined()
  expect([versionName(p, old), versionName(p, now)]).toEqual(["V1", undefined])
})
