import { expect, test } from "bun:test"
import { inWords, kpiOf, own } from "../src/kpis"
import { examples, foundOf, grid, madeOf, meets, nameOf, resultsOf, split, unsorted, worth, type GraphJson, type ResultsJson, type MadeJson } from "../src/learn"

const cut = (angle: string, hook: string | undefined, size = "9:16") => ({ id: `${angle}_${hook}@${size}`, name: `${angle}, ${hook}`, type: "video" as const, at: { angle, size, ...(hook && { hook }) }, url: "https://x.test/a.mp4" })
const made: MadeJson = { again: 2, factors: ["angle", "hook", "size"].map((id, i) => ({ id, name: id, values: [["price", "story", "never"], ["host", "sign", "text"], ["9:16"]][i].map(v => ({ id: v, name: v })) })),
  projects: [{ id: "p1", title: "One", at: 1, cuts: [cut("price", "host"), cut("price", "sign"), cut("story", "host")] }, { id: "p2", title: "Two", at: 2, cuts: [cut("price", "host"), cut("price", "text"), cut("story", undefined)] }] }

test("what was made is counted where it sits, and a value nothing has isn't shown", () => {
  const s = madeOf(made), g = grid(s, s.view)
  expect(s.factors[0].values.map(v => v.id)).toEqual(["price", "story"]); expect(s.view.on).toEqual(["angle", "hook"])
  expect(g.column?.id).toBe("angle"); expect(g.rows).toEqual([{ hook: "host" }, { hook: "sign" }, { hook: "text" }])
  expect(g.cells.find(c => c.at.angle === "price" && c.at.hook === "host")?.n).toBe(2); expect(g.cells.find(c => c.at.angle === "story" && c.at.hook === "sign")?.n).toBe(0)
  expect([unsorted(s, s.view), unsorted(s, { on: ["angle"], hide: {} })]).toEqual([1, 0]); expect(g.seen).toHaveLength(5) // one has no hook, so it has no place while hooks are on
})
test("turning groups off and hiding values leaves the rest in, down to one spot for everything", () => {
  const s = madeOf(made)
  expect(grid(s, { on: ["hook"], hide: { hook: ["host"] } }).cells.map(c => c.n)).toEqual([1, 1])
  expect(grid(s, { on: [], hide: {} })).toMatchObject({ rows: [{}], cols: [], cells: [{ n: 6 }] })
  expect(split(s.factors, s.things, { angle: "price" }).map(p => p.f.id)).toEqual(["hook"])
  expect([nameOf({ angle: "price", hook: "sign" }, s.factors), nameOf({}, s.factors)]).toEqual(["price + sign", "Everything"])
  const none = madeOf({ again: 0, factors: [], projects: [] }); expect(grid(none, none.view).cells).toEqual([])
})
test("only posts pulled from an account and read count as what others did", () => {
  const item = (id: string, x: object = {}) => ({ id, url: "https://x.test/p", brand: "b1", by: "B", caption: "", posted_at: 1, result: { score: 2, label: "2.0× their usual views · 1× engagement" }, cover: null, read: { summary: "A dog", labels: { format: "list", style: "scene" } }, ...x })
  const s = foundOf({ axes: ["format", "style"].map(id => ({ id, name: id, labels: [{ id: id === "format" ? "list" : "scene", name: "L", what: "w" }] })), map: { rows: "format", cols: "style" }, brands: [{ id: "b1", name: "B" }, { id: "b2", name: "Quiet", flag: "gone quiet" }],
    items: [item("a"), item("b", { added: { source: "ours" } }), item("c", { read: undefined }), item("d", { brand: "b2" }), item("e", { url: "javascript:alert(1)" })] } as GraphJson)
  expect(s.things.map(t => [t.id, t.did, t.link])).toEqual([["a", "2.0× their usual views", "https://x.test/p"], ["e", "2.0× their usual views", undefined]]); expect(s.from.map(f => f.id)).toEqual(["b1"])
})
test("a goal is said the way people say it, whatever two counts make it", () => {
  expect(inWords({ kpi: "cost", at: 30 })).toBe("Cost per signup under $30"); expect(inWords({ kpi: "hold", at: .3 })).toBe("Watched past 3 seconds over 30%")
  expect(inWords({ kpi: "tap", at: 1 })).toBe("Cost per click under $1"); expect(own("spend", "signups").id).toBe("cost"); expect(kpiOf("spend/shares").name).toBe("Cost per share"); expect(kpiOf("no/such").id).toBe("cost")
})
test("a video's ads are added up before anything is divided, and too few to tell is said", () => {
  const ad = (project: string, cut: string, counts: object, anySize = false) => ({ project, cut, counts, anySize }), id = "price_host@9:16"
  const s = resultsOf(madeOf(made), { connected: true, account: { id: "act_1", name: "A", currency: "USD" }, accounts: [], read_at: 1, error: null, others: [], ads: [ad("p1", id, { spend: 300, signups: 20 }), ad("p1", id, { spend: 100 }), ad("p2", id, { spend: 100, signups: 2 }, true), ad("gone", id, { spend: 5 })] } as ResultsJson)
  expect(s.things.map(t => [t.id, t.counts])).toEqual([[`p1/${id}`, { spend: 400, signups: 20 }], [`p2/${id}`, { spend: 100, signups: 2 }]])
  expect(s.things[1].at).toEqual({ angle: "price", hook: "host" }) // the ad doesn't say which size it ran
  const cost = kpiOf("cost"), all = worth(s.things, cost)!
  expect(all.n).toBeCloseTo(500 / 22); expect(all.thin).toBe(false); expect(worth([s.things[1]], cost)).toEqual({ n: 50, thin: true })
  expect(worth(s.things, kpiOf("buy"))).toBeUndefined(); expect(worth([], cost)).toBeUndefined()
  expect([meets(cost, 30, all.n), meets(cost, 20, all.n), meets(kpiOf("back"), 2, 3)]).toEqual([true, false, true])
})

test("a cell shows one from each project before a second from any, and nothing without a picture", () => {
  const v = (id: string, from: string, src = "x") => ({ id, from, src, name: id, at: {}, type: "video" as const })
  expect(examples([v("a1", "a"), v("a2", "a"), v("a3", "a"), v("b1", "b"), v("c1", "c", ""), v("c2", "c")], 4).map(t => t.id)).toEqual(["a1", "b1", "c2", "a2"])
})
