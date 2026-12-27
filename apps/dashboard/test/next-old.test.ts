import { expect, test } from "bun:test"
import { cameBack, movedTo } from "../next/src/old"
import { commentsOf } from "../next/src/export"
import type { Project } from "../next/src/model"

test("an old address opens the page that took its place", () => {
  expect(["#/projects/t-1?from=inbox", "#/projects", "#/inbox", "#/workflows/in-1", "#/triggers/in-1", "#/workflows/agents", "#/libraries", "#/settings"].map(movedTo)).toEqual(["#projects/t-1", "#", "#", "#workflow/in-1", "#workflow/in-1", "#workflow", "#library", "#settings"])
})
test("a page only today's dashboard has opens there, whole", () => {
  expect(["#/swipe/sg-1", "#/chats/a~b", "#/admin", "#/share", "#/libraries/lb-1"].map(movedTo)).toEqual(["/today#/swipe/sg-1", "/today#/chats/a~b", "/today#/admin", "/today#/share", "/today#/libraries/lb-1"])
})
test("settings are one page here, and a client's old settings are their own page", () => {
  expect(["#/settings/integrations", "#/settings/client", "#/settings/client-cl-0a1b", "#/settings/billing", "#/settings/ai"].map(movedTo)).toEqual(["#settings", "#settings", "#about/cl-0a1b", "/today#/settings/billing", "/today#/settings/ai"])
  expect([cameBack("?connected=metaads"), cameBack(""), cameBack("?welcome=1")]).toEqual([undefined, undefined, undefined]); expect(cameBack("?connect_failed=slack")).toStartWith("Slack wasn’t"); expect(cameBack("?connect=gone")).toStartWith("That link")
})
test("this app's own addresses are left alone", () => { expect(["", "#", "#projects/t-1", "#library/files", "#c/cl-1"].map(movedTo)).toEqual([undefined, undefined, undefined, undefined, undefined]) })
test("comments as a sheet: what each is on, its answers under it, and nothing that runs", () => {
  const p = { cuts: [{ id: "a", name: "One", at: {} }, { id: "b", name: "Two", at: {} }], notes: [{ id: "1", on: { id: "a" }, by: { name: "Ana" }, text: "=1+1", secs: 5, at: 0 }, { id: "3", on: { "*": "all" }, by: { name: "Ana" }, text: 'Say "hi"', at: 0 }, { id: "2", re: "1", on: { id: "a" }, by: { name: "Ben" }, text: "Yes", at: 0, done: true }] } as unknown as Project
  expect(commentsOf(p).split("\n").slice(1).map(l => l.replace(/,"1970.*/, ""))).toEqual([`"Ana","One","0:05","'=1+1","",""`, `"Ben","One","","Yes","=1+1","yes"`.replace('"=1+1"', `"'=1+1"`), `"Ana","Everything","","Say ""hi""","",""`])
})
