// A client's review link, answered from its own routes (/review/<token>/…) in the shapes the app already reads, so the
// link runs the same store and the same screens as the team's. A guest has a name and nothing else of the workspace's.
import type { Api } from "./live"
import type { CutsJson } from "./shape"
import type { WholeJson } from "./wait"

export type LinkState = {
  project: { id: string; title: string; status: string; updated_at: number }
  view: Pick<WholeJson, "waiting" | "error" | "result" | "delivered"> & { reports: NonNullable<WholeJson["reports"]> }
  stops: { step: string; versions: { report: number; media: { url: string; name: string }[] }[] }[]
  rule: { who: string } | null; delivery: { approved: string | null; email: boolean } | null; rounds: { title: string; status: string; url: string }[]
  /** the team lets this link show the work as it happens */ work?: boolean; downloads: boolean; brand: { page?: { from: { name: string; logo: string | null }; for: { name: string; logo: string | null } | null; raea: boolean } } | null
}
/** the round that was started from this delivery and is still going */
export const nextRound = (s: LinkState) => s.rounds.find(r => !["done", "failed", "stopped"].includes(r.status))

/** the link's state as a project is read whole. What the team is asked before work starts isn't a client's to answer */
export function wholeOf(s: LinkState): WholeJson {
  const names = new Map(s.stops.flatMap(x => x.versions.map(v => [v.report, v.media.map(m => m.name)] as const)))
  return {
    ...s.view, id: s.project.id, title: s.project.title, status: s.project.status === "needs_info" ? "working" : s.project.status, client: null, from: null, created_at: s.project.updated_at, updated_at: s.project.updated_at, rule: s.rule,
    reports: s.view.reports.map((r, i) => ({ ...r, names: names.get(s.project.status === "done" ? -1 : i) })),
    ...(s.project.status === "done" && s.delivery && !s.delivery.approved && !nextRound(s) && { sign: { email: s.delivery.email } }),
  }
}

/** the store's requests, sent where the link has them */
export function guestApi(call: Api, name: () => string, onState: (s: LinkState) => void): Api {
  let cuts: Promise<CutsJson>, looked = false
  const send = (path: string, b: object, method = "POST") => call(path, { method, body: JSON.stringify({ ...b, name: name() }) })
  return async (path, init = {}) => {
    const at = path.replace(/^\/v1\/projects\/[^/?]+/, "").replace(/\?.*/, ""), b = typeof init.body === "string" ? JSON.parse(init.body) : {}, id = at.split("/")[2]
    if (!init.method) {
      if (at === "/work") return call("/work")
      if (at === "/cuts") return cuts = call("/cuts")
      if (at === "/comments") return { data: (await cuts).comments ?? [] }
      const s: LinkState = await call(looked ? "/state" : `/state?view=1&name=${encodeURIComponent(name())}`); looked = true; onState(s); return wholeOf(s)
    }
    if (at === "/comments") return (await send(at, b)).comment
    if (id && init.method === "DELETE") return send("/comments", { remove: id })
    if (id) return (await send("/comments", { ...b, update: id })).comment
    return send(at, b)
  }
}
