// What raea learned, as a person sees it, and the picture and colour a workflow is known by
import { expect, test } from "bun:test"
import { asked, cant, doing, learnedAt, trying, type Lesson } from "../src/lessons"
import { huesOf, lookOf, stepPic } from "../src/looks"
const one = (x: Partial<Lesson> = {}): Lesson => ({ id: "l", says: "End on the product.", status: "heard", where: { in: "space", client: "c", workflow: "w", step: "Edit" }, why: [{ quote: "end on it", by: { name: "Ana", kind: "person" } }], ...x })
test("a lesson is asked about, being tried or done, never two of them", () => {
  const yes = one({ why: [{ quote: "x", always: true, by: { name: "Ana", kind: "person" } }] })
  for (const [l, is] of [[one(), "asked"], [yes, "trying"], [one({ status: "trying" }), "trying"], [one({ status: "live" }), "doing"], [one({ status: "dropped" }), ""], [one({ where: { in: "space", client: null } }), ""], [one({ build: "a tool" }), ""]] as const)
    expect([asked(l) && "asked", trying(l) && "trying", doing(l) && "doing"].filter(Boolean).join()).toBe(is)
  expect([one({ status: "live" }), one({ status: "live", level: 4 }), one({ build: "a tool", status: "dropped" })].map(cant)).toEqual([false, true, false])
  expect(learnedAt([one(), one({ status: "live" }), one({ status: "live", where: { workflow: "w", step: "Send" } })], "w", "Edit")).toHaveLength(1)
})
test("a workflow has the picture of what it makes, and no two share a colour", () => {
  expect(lookOf("AI street interviews").pic).toContain("ai-ugc"); expect(lookOf("Street interviews").pic).toContain("street"); expect(lookOf("Monthly").pic).toBeUndefined()
  expect(stepPic("Plan, edit and review the cuts")).toContain("do-cut"); expect(stepPic("Find what works")).toContain("do-collect"); expect(stepPic("Do it")).toBeUndefined()
  const l = ["Street A", "Street B", "Anything", "Research"].map(name => ({ id: name, name })), h = huesOf(l); expect(new Set(h.values()).size).toBe(4); expect(h.get("Research")).toBe(lookOf("Research").hue!)
})
