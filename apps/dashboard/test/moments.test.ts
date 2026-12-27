import { expect, test } from "bun:test"
import { admin } from "../next/src/admin"
import { momentsOf, plain, turnsOf, type EntryJson } from "../next/src/moments"
import type { Project } from "../next/src/model"
import { listed } from "../contract.js"

const face = (name: string) => ({ name, pic: "" }), entry = (x: Partial<EntryJson>): EntryJson => ({ id: "e", kind: "round", open: false, at: 5, project: "p1", client: "c1", title: "Spring", ...x })

test("a person's words come through without what was added for the agent", () => {
  expect(plain("File 1 (a_v1.mp4) at 0:29.0 (79% across, 70% down): Lose the gradient. What I marked on the frame: https://x.test/f/ag/file-1?sig=2")).toBe("0:29 Lose the gradient.")
  expect(plain("Make it (much) louder: now")).toBe("Make it (much) louder: now")
})
test("answers, comments, deliveries and starts, the newest first", () => {
  const p = { id: "p1", space: "c1", name: "Spring", began: 1, archived: false } as unknown as Project
  const l = momentsOf([entry({ id: "a", answer: "approved", by: ["Ana"], at: 5 }), entry({ id: "b", kind: "delivered", at: 9 }), entry({ id: "c", kind: "check", open: true, comments: { latest: [{ name: "Ben", body: "Nice", at: 7 }] } })], [p], face)
  expect(l.map(m => [m.did, m.who?.name])).toEqual([["delivered", undefined], ["said", "Ben"], ["approved", "Ana"], ["started", undefined]])
})
test("whose turn it is, only where somebody was named", () => {
  expect(turnsOf([entry({ kind: "check", open: true, on: { via: "email", id: "a@b.test" } }), entry({ kind: "check", open: true, project: "p2", on: null })])).toEqual({ p1: "a@b.test" })
})
test("everything Settings, the Library and a profile ask for is in the contract", async () => {
  const asked: string[] = [], a = admin(async (path: string, init?: { method?: string }) => { if (!listed(init?.method ?? "GET", path)) asked.push(`${init?.method ?? "GET"} ${path}`); return { data: [] } }), f = new File([], "x.png")
  await Promise.all([a.settings(), a.spent(), a.limit(1), a.run(true), a.run(false), a.people(), a.invite("a", "member"), a.role("x", "admin"), a.drop("x"), a.rename("n"), a.photo(f), a.mark("x", f), a.apps(), a.offers("q"), a.connect("x"), a.unplug("x"), a.models(), a.forget("x"), a.signIn("claude"), a.signed("codex", "x"), a.client("x"), a.change("x", {}), a.lessons("x"), a.unlearn("x"), a.skills(), a.skill({ name: "", instructions: "" }), a.skill({ id: "x", name: "", instructions: "" }), a.syncs(), a.unsync({ id: "x", library: "x" } as never)])
  expect(asked).toEqual([])
})
