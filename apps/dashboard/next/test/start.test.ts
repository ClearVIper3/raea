import { expect, test } from "bun:test"
import { asksDue, flowsFor, leadOf, ready, startOf, type Ask, type Flow } from "../src/start"

const ask = (key: string, type: Ask["type"], required = false, label = key): Ask => ({ key, label, type, required })
const flow = (client: string | null, ...asks: Ask[]): Flow => ({ id: "in-1", name: "Ads", client, asks })
const file = { name: "brief.pdf", url: "https://files.test/b" }

test("a client sees its own workflows and the shared ones, never another client's", () => {
  expect(flowsFor([flow("a"), flow("b"), flow(null)], "a").map(f => f.client)).toEqual(["a", null])
  expect(() => startOf(flow("b"), "a", { said: {}, files: {} })).toThrow("another client")
})
test("its own workflow is fired; a shared one is told whose project it is", () => {
  const x = { said: { brief: " Ask people " }, files: {} }, long = ask("brief", "long")
  expect(startOf(flow("a", long), "a", x)).toEqual({ path: "fire", body: { values: { brief: "Ask people" } } })
  expect(startOf(flow(null, long), "a", x)).toEqual({ path: "project", body: { values: { brief: "Ask people" }, client: "a", workflow: "in-1", from: "dashboard" } })
  expect(startOf(flow(null, long), "", x).path).toBe("fire")
})
test("a file answers a needed question, by its name where the question is written", () => {
  const long = flow(null, ask("brief", "long", true)), doc = flow(null, ask("brief", "document", true)), x = { said: {}, files: { brief: [file] } }
  expect(ready(long, { said: { brief: " " }, files: {} })).toBe(false)
  expect(ready(long, x) && ready(doc, x)).toBe(true)
  expect(startOf(long, "", x).body).toEqual({ values: { brief: "brief.pdf" }, attachments: [file] })
  expect(startOf(doc, "", x).body).toEqual({ values: {}, attachments: [file] })
})
test("the brief leads, and the due day is asked once", () => {
  expect(leadOf(flow(null, ask("size", "choice"), ask("name", "text"), ask("doc", "document")))!.key).toBe("doc")
  expect(asksDue(flow(null, ask("d", "date", false, "Needed by")))).toBe(true)
  expect(asksDue(flow(null, ask("d", "date", false, "Shoot day")))).toBe(false)
})
