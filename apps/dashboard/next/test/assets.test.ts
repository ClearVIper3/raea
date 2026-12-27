import { expect, test } from "bun:test"
import { footageOf, held, inside, only, trail, type FileJson, type FolderJson } from "../src/assets"
import { live } from "../src/live"

const dir = (id: string, parent: string | null, files = 1): FolderJson => ({ id, parent, files, library: "lb", name: id, source: null })
const file = (id: string, folder: string | null): FileJson => ({ id, folder, library: "lb", name: `${id}.mp4`, type: "video", src: null, client: "a", created_at: 1 })

test("a client's files are asked for as that client's alone, on every call", async () => {
  const asked: string[] = [], l = live(async p => { asked.push(p); return { data: [] } })
  await l.assets("cl a"); await l.find("cl a", { folder: "fd", q: "take 2" }); await l.assets("")
  expect(asked.slice(0, 3).every(p => p.includes("client=cl%20a&only=true"))).toBe(true)
  expect(asked[2]).toBe("/v1/library?client=cl%20a&only=true&folder=fd&q=take%202")
  expect(asked.slice(3).every(p => p.endsWith("client=none"))).toBe(true); expect(only("")).toBe("client=none")
})
test("folders nest, count what is under them, and none is out of reach", () => {
  const l = [dir("a", null, 2), dir("b", "a", 3), dir("c", "b", 4), dir("lost", "gone")]
  expect(inside(l).map(f => f.id)).toEqual(["a", "lost"]); expect(inside(l, "a").map(f => f.id)).toEqual(["b"])
  expect(held(l, l[0])).toBe(9); expect(trail(l, "c").map(f => f.id)).toEqual(["a", "b", "c"])
})
test("picked files point a project at those files, not at their folders", () => {
  expect(footageOf([file("x", "a"), file("y", "a"), file("z", null)]).map(f => [f.folder, f.only])).toEqual([["a", ["x", "y"]], [null, ["z"]]])
  const many = footageOf(Array.from({ length: 9 }, (_, i) => file(`f${i}`, `d${i}`)))
  expect(many).toHaveLength(1); expect(many[0]).toMatchObject({ folder: null, files: 9, name: "9 files from Assets" })
})
