// A library file's own container (indexer/box.py): its proxy and its index, made on Cloudflare and not on the workspace's
// server. A Durable Object a file, named by the workspace and the file's version, starts it, asks after it, keeps its
// answers a day and ends it, so nothing scales by hand: more files are more containers, to wrangler.jsonc's max_instances.
//
//   POST /proxy | /index   what's asked of it (box.py)     GET /proxy | /index   its answer, as raea cloud reads it
//
// On the same two 4K takes it was as fast as the server (57 to 63 s against 58, 53 against 46), and ten at once took
// 45 to 107 s each, where a server does two at a time (26 December 2026).

/** a container's own parts used here (ctx.container) */
interface Box { running: boolean; start(o: object): void; destroy(): Promise<void>; monitor(): Promise<void>; setInactivityTimeout(ms: number): Promise<void>; getTcpPort(n: number): { fetch(url: string, init?: RequestInit): Promise<Response> } }
interface Store { get<T>(k: string): Promise<T | undefined>; put(k: string | Record<string, unknown>, v?: unknown): Promise<void>; delete(k: string | string[]): Promise<unknown>; deleteAll(): Promise<void>; list<T>(o: { prefix: string }): Promise<Map<string, T>>; setAlarm(at: number): Promise<void> }
export interface Ctx { storage: Store; container?: Box }
/** `up`: it has answered; `lost`: how often it went after that */
interface Life { since: number; began: number; up: boolean; lost: number }
type Ask = Record<string, string>

const MIN = 60_000
export const LIMITS = {
  tick: 2_000,
  /** it answers within this or is started again: the first on a machine brings its image there */
  boot: 4 * MIN,
  /** none free for this long: refused, while the file's link still opens */
  wait: 40 * MIN,
  /** Cloudflare may stop a container's machine: made again this often */
  lost: 3,
  /** one file, once its container is up */
  run: 60 * MIN,
  keep: 24 * 60 * MIN,
}
/** a value in a Durable Object is under 2 MB, and a long film's index isn't */
const PIECE = 1 << 20

export class LibraryBox {
  private ctx: Ctx
  constructor(ctx: Ctx) { this.ctx = ctx }

  async fetch(req: Request): Promise<Response> {
    const kind = new URL(req.url).pathname.slice(1), s = this.ctx.storage
    if (req.method === "POST") {
      const now = Date.now()
      await this.forget(kind)
      await s.put({ [`ask:${kind}`]: { ...((await req.json()) as Ask), id: crypto.randomUUID() }, life: { ...(this.ctx.container?.running ? await s.get<Life>("life") : { began: now, up: false }), since: now, lost: 0 } })
      await s.setAlarm(now)
      return Response.json({})
    }
    if (await s.get(`ask:${kind}`)) return Response.json({ state: "running" })
    const pieces = [...(await s.list<Uint8Array>({ prefix: `out:${kind}:` })).values()]
    return pieces.length ? new Response(new Blob(pieces as BlobPart[]), { headers: { "content-type": "application/json" } }) : Response.json({ state: "failed", error: "job" })
  }

  private async forget(kind: string) {
    const had = [...(await this.ctx.storage.list({ prefix: `out:${kind}:` })).keys()]
    if (had.length) await this.ctx.storage.delete(had)
  }

  private async keep(kind: string, out: Uint8Array) {
    const rows: Record<string, Uint8Array> = {}
    for (let n = 0; n * PIECE < out.length; n++) rows[`out:${kind}:${String(n).padStart(4, "0")}`] = out.slice(n * PIECE, (n + 1) * PIECE)
    await this.ctx.storage.put(rows)
    await this.ctx.storage.delete(`ask:${kind}`)
  }

  async alarm(): Promise<void> {
    const s = this.ctx.storage, c = this.ctx.container!
    const asks = new Map([...(await s.list<Ask>({ prefix: "ask:" }))].map(([k, v]) => [k.slice(4), v]))
    const life = await s.get<Life>("life")
    if (!asks.size || !life) return s.deleteAll()  // its answers' day is over
    await s.setAlarm(Date.now() + 30_000)  // whatever happens below, it's looked at again
    const why = await this.look(c, asks, life).catch((e) => (console.log(`library box: ${e}`), null))
    if (why) for (const kind of asks.keys()) await this.keep(kind, new TextEncoder().encode(JSON.stringify({ state: "failed", error: why })))
    const left = (await s.list({ prefix: "ask:" })).size
    if (!left && c.running) await c.destroy()
    await s.setAlarm(Date.now() + (left ? LIMITS.tick : LIMITS.keep))
  }

  /** its container started, asked after, and its answers kept; or why there will be none */
  private async look(c: Box, asks: Map<string, Ask>, life: Life): Promise<string | null> {
    const now = Date.now(), s = this.ctx.storage
    if (!c.running) {
      if (life.up && ++life.lost >= LIMITS.lost) return `its container was lost ${life.lost} times`
      if (!life.up && now - life.since > LIMITS.wait) return "no container was free"
      Object.assign(life, { began: now, up: false })
      await s.put("life", life)
      const { words, pass } = [...asks.values()][0]
      c.start({ enableInternet: true, env: { RAEA_LIBRARY_WORDS_URL: words, RAEA_LIBRARY_WORDS_PASS: pass, RAEA_LIBRARY_THREADS: "8" } })
      void c.monitor().catch((e) => console.log(`library box: its container ended: ${e}`))
      await c.setInactivityTimeout(5 * MIN)
      return null
    }
    const port = c.getTcpPort(8080)
    const wants = Object.fromEntries([...asks].map(([k, { words: _w, pass: _p, ...ask }]) => [k, ask]))
    const got = await port.fetch("http://box/jobs", { method: "POST", body: JSON.stringify(wants), signal: AbortSignal.timeout(10_000) }).then((r) => r.json() as Promise<Record<string, string>>).catch((e) => (life.up && console.log(`library box: no answer: ${e}`), null))
    if (!got) {
      if (!life.up && now - life.began > LIMITS.boot) await c.destroy()
      return null
    }
    if (!life.up) await s.put("life", Object.assign(life, { up: true, began: now }))
    for (const [kind, state] of Object.entries(got)) if (state === "done") await this.keep(kind, new Uint8Array(await (await port.fetch(`http://box/jobs/${kind}`)).arrayBuffer()))
    return now - life.began > LIMITS.run ? "the file took too long" : null
  }
}
