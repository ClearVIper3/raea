import { expect, test } from "bun:test"
import { asksDue, clientAsk, flowsFor, leadOf, ready, startOf, type Ask, type Flow } from "../src/start"

const ask = (key: string, type: Ask["type"], required = false, label = key): Ask => ({ key, label, type, required })
const flow = (client: string | null, ...asks: Ask[]): Flow => ({ id: "in-1", name: "Ads", client, asks })
const file = { name: "brief.pdf", url: "https://files.test/b" }

test("a client sees its own workflows and the shared ones, never another client's", () => {
  expect(flowsFor([flow("a"), flow("b"), flow(null)], "a").map(f => f.client)).toEqual(["a", null])
  // one that got through anyway names the client, so the server refuses it rather than starting it for the other one
  expect(startOf(flow("b"), "a", { said: {}, files: {} })).toMatchObject({ path: "project", body: { client: "a" } })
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
  expect(startOf(doc, "", x).body).toEqual({ values: { brief: [file] }, attachments: [file] })
})
test("the brief leads, and the due day is asked once", () => {
  expect(leadOf(flow(null, ask("size", "choice"), ask("name", "text"), ask("doc", "document")))!.key).toBe("doc")
  expect(asksDue(flow(null, ask("d", "date", false, "Needed by")))).toBe(true)
  expect(asksDue(flow(null, ask("d", "date", false, "Shoot day")))).toBe(false)
})
test("a picked folder answers the footage question, and a file or a link there still wins", () => {
  const f = flow(null, ask("raw", "file", true, "Raw footage")), footage = [{ library: "lb", folder: "fd", name: "Footage › Day 1", files: 3 }]
  expect(ready(f, { said: {}, files: {} })).toBe(false); expect(ready(f, { said: {}, files: {}, footage })).toBe(true)
  expect(startOf(f, "", { said: {}, files: {}, footage }).body).toEqual({ values: { raw: "Footage › Day 1" }, footage: [{ library: "lb", folder: "fd" }] })
  expect(startOf(f, "", { said: { raw: "https://x.test/v" }, files: {}, footage }).body.values).toEqual({ raw: "https://x.test/v" })
})
test("whose project it is isn't asked again, unless the client isn't one of the answers", () => {
  const c = { ...ask("client", "choice", true), options: ["Sunmelt"] }, b = ask("b", "text", true, "Brand")
  expect(clientAsk(flow(null, c), "Sunmelt")).toBe(c); expect(clientAsk(flow(null, c), "Other")).toBeUndefined(); expect(clientAsk(flow(null, c))).toBeUndefined()
  expect(clientAsk(flow(null, b), "Other")).toBe(b)
})
