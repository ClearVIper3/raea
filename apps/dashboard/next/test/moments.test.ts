import { expect, test } from "bun:test"
import { momentsOf } from "../src/moments"

test("an answer is dated when it was given, not when the round stopped to ask", () => {
  const e = { kind: "round", open: false, project: "p1", client: null, title: "Openers", answer: "changes", by: ["Sam"] }
  const l = momentsOf([{ ...e, id: "r0", at: 100, answered_at: 900 }, { ...e, id: "r1", at: 200 }], [], name => ({ name, pic: "" }))
  expect(l.map(m => [m.id, m.at])).toEqual([["r0", 900], ["r1", 200]])
})
