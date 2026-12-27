// deploy/host/library-box.ts: a library file's container started, asked after, made again when it's lost, and ended
import assert from "node:assert/strict"
import { LIMITS, LibraryBox, type Ctx } from "../deploy/host/library-box.ts"

let now = 1_000_000
Date.now = () => now
console.log = () => {}
const big = "x".repeat(3 << 20)

function made() {
  const kept = new Map<string, unknown>()
  const box = { running: false, starts: [] as { env: Record<string, string> }[], ended: 0, answers: true, done: new Set<string>(), asked: [] as Record<string, unknown>[] }
  let alarm = 0
  const storage: Ctx["storage"] = {
    get: async (k) => structuredClone(kept.get(k)) as never,
    put: async (k, v) => { for (const [a, b] of typeof k === "string" ? [[k, v] as const] : Object.entries(k)) { assert.ok(!(b instanceof Uint8Array) || b.length <= 2 << 20); kept.set(a, structuredClone(b)) } },
    delete: async (k) => { for (const x of [k].flat()) kept.delete(x) },
    deleteAll: async () => kept.clear(),
    list: async ({ prefix }) => new Map([...kept].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1))) as never,
    setAlarm: async (at) => { alarm = at },
  }
  const container = {
    get running() { return box.running },
    start: (o: object) => { box.running = true; box.starts.push(o as never) },
    destroy: async () => { box.running = false; box.ended++ },
    monitor: async () => {},
    setInactivityTimeout: async () => {},
    getTcpPort: () => ({ fetch: async (url: string, init?: RequestInit) => {
      if (!box.answers) throw new Error("refused")
      if (init?.method !== "POST") return Response.json({ state: "done", of: url.split("/").pop(), big })
      const wants = JSON.parse(String(init.body)); box.asked.push(wants)
      return Response.json(Object.fromEntries(Object.keys(wants).map((k) => [k, box.done.has(k) ? "done" : "running"])))
    } }),
  }
  const it = new LibraryBox({ storage, container })
  const say = async (kind: string, body?: object) => (await it.fetch(new Request(`http://box/${kind}`, body ? { method: "POST", body: JSON.stringify(body) } : {}))).json() as Promise<Record<string, unknown>>
  return { box, kept, say, tick: async () => { now = Math.max(now, alarm); await it.alarm() } }
}
const ask = { url: "https://f", words: "https://door/v1/transcribe", pass: "p" }

// both of a file's jobs in one container, which ends when the last is done; a long film's index is kept whole
{
  const { box, kept, say, tick } = made()
  assert.equal((await say("index")).state, "failed")
  await say("index", ask); await say("proxy", { ...ask, put: "https://u/" })
  assert.equal((await say("index")).state, "running")
  await tick(); await tick()
  assert.deepEqual(box.starts.map((s) => s.env.RAEA_LIBRARY_WORDS_PASS), ["p"])
  assert.deepEqual(Object.keys(box.asked[0]), ["index", "proxy"])
  assert.ok(!JSON.stringify(box.asked).includes("transcribe"))
  box.done.add("index"); await tick()
  assert.deepEqual(await say("index"), { state: "done", of: "index", big })
  assert.equal((await say("proxy")).state, "running")
  assert.equal(box.ended, 0)
  box.done.add("proxy"); await tick()
  assert.equal(box.ended, 1)
  assert.equal((await say("proxy")).state, "done")
  await tick()
  assert.equal(kept.size, 0)  // a day later
}
// a machine Cloudflare stops: started again, and given up on the third time
{
  const { box, say, tick } = made()
  await say("index", ask)
  for (let n = 0; n < LIMITS.lost; n++) { await tick(); await tick(); box.running = false }
  await tick()
  assert.equal(box.starts.length, LIMITS.lost)
  assert.match(String((await say("index")).error), /lost 3 times/)
  await say("index", ask); await tick()  // asked again another day, it's new
  assert.equal((await say("index")).state, "running")
}
// one that never answers is started again; none free for long is said
{
  const { box, say, tick } = made()
  box.answers = false
  await say("index", ask); await tick()
  now += LIMITS.boot + 1; await tick(); await tick()
  assert.equal(box.starts.length, 2)
  now += LIMITS.wait; box.running = false; await tick()
  assert.equal((await say("index")).error, "no container was free")
}
// and one file can't run for ever
{
  const { say, tick, box } = made()
  await say("index", ask); await tick(); await tick()
  now += LIMITS.run + 1; await tick()
  assert.equal((await say("index")).error, "the file took too long")
  assert.equal(box.ended, 1)
}
process.stdout.write("library-box: ok\n")
