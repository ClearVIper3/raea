// The stand-in API's cuts (mock.ts): a project as a matrix of hooks and sizes, with marks, comments, dates and one send,
// answering as the Worker does (raea-platform's cut-routes.ts), so raea cloud's app (next/) runs with no account.
type J = Record<string, any>
/** a client's files, and the ones everyone shares: two folders, one inside the other, and a file of each kind */
export function mockFiles(path: string, q: URLSearchParams): Response | null {
  const c = q.get("client") === "none" ? "" : q.get("client") ?? "", own = c ? `-${c}` : "", list = (data: unknown[]) => Response.json({ object: "list", data })
  const file = (n: number, name: string, type: string, folder: string | null, x: J = {}): J => ({ id: `it-${String(n).padStart(16, "0")}`, object: "item", library: "lb-1", folder: folder && folder + own, name, type, src: type === "image" ? `/mock-pic/${n}.svg` : null, client: c || null, created_at: Date.now() - n, ...x })
  const all = [file(1, "Opening frame.png", "image", null), file(2, "The sign.png", "image", "fd-1"), file(3, "Street, take 2.mov", "video", "fd-2", { source: "sr-1", ref: "x", src: "https://drive.test/x", thumb_src: "/mock-pic/5.svg" }), file(4, "Brief.pdf", "doc", null), file(5, "Voice.wav", "audio", "fd-1")]
  if (path === "/v1/folders") return list([{ id: `fd-1${own}`, library: "lb-1", parent: null, name: "Spring shoot", source: "sr-1", files: 2 }, { id: `fd-2${own}`, library: "lb-1", parent: `fd-1${own}`, name: "Day 2", source: null, files: 1 }])
  if (path === "/v1/library") return list(all.filter((f) => (!q.get("folder") || f.folder === q.get("folder") || (q.get("q") && f.folder)) && f.name.toLowerCase().includes((q.get("q") ?? "").toLowerCase())))
  if (path === "/v1/search") return list([{ kind: "item", id: all[2].id, title: all[2].name, sub: "video", said: "would you ask him that" }])
  const m = /^\/v1\/library\/(it-\d{16})(\/play)?$/.exec(path), f = m && all.find((x) => x.id === m[1])
  return !f ? null : m![2] ? Response.json({ error: { message: "This file can't be played here." } }, { status: 409 }) : Response.json({ ...f, client: "cl-0" })
}
interface Cuts { rounds: number; type: "video" | "image" | "playable"; hooks: string[]; sizes: string[]; marks: Map<string, J>; comments: J[]; dates: J[]; sent: Set<string> }
const HOOKS = ["Cold open", "Price first", "Founder story", "The sign"], SIZES = ["9:16", "4:5", "1:1"]
const slug = (s: string) => s.toLowerCase().replace(/\W+/g, "-")
const kept = new Map<string, Cuts>()
export const resetCuts = () => kept.clear()
const key = (v: J) => JSON.stringify(Object.entries(v).sort())

function of(ws: string, p: J): Cuts {
  const k = `${ws} ${p.id}`, n = [...p.id].reduce((s, c) => s + c.charCodeAt(0), 0), making = p.status === "working" || p.status === "failed"
  if (!kept.has(k)) kept.set(k, {
    rounds: making ? 0 : 1 + (n % 2), type: n % 5 === 0 ? "playable" : "image", hooks: n % 5 === 0 ? ["Play"] : HOOKS.slice(0, 2 + (n % 3)), sizes: n % 5 === 0 ? ["9:16"] : SIZES.slice(0, 1 + (n % 3)), marks: new Map(), dates: n % 3 === 0 ? [{ on: {}, due: Date.now() + 864e5 }] : [], sent: new Set(),
    comments: making ? [] : [
      { id: "rc_00000000000000a1", report: n % 2, media: 0, name: "Ben Okafor", email: "ben@studio.test", owner: true, body: "Hold on this a beat longer.", draw: [{ k: "rect", c: "#ffd60a", p: [0.2, 0.3, 0.8, 0.5] }] },
      { id: "rc_00000000000000a2", report: n % 2, media: null, name: "Dana", owner: false, body: "Can the price come sooner in all of these?", on: { hook: ["cold-open"] } },
    ].map((c) => ({ parent: null, t: null, t_out: null, draw: null, created_at: Date.now() - 36e5, resolved: false, sent_at: null, ...c })),
  })
  return kept.get(k)!
}
const planned = (c: Cuts) => c.hooks.flatMap((h) => c.sizes.map((s) => ({ id: `${slug(h)}@${slug(s)}`, name: `${h} ${s}`, at: { hook: slug(h), size: slug(s) } as J })))
const inside = (x: J, on: J) => Object.entries(on ?? {}).every(([k, v]) => [v].flat().includes(k === "cut" ? x.id : x.at[k]))

function view(p: J, c: Cuts): J {
  const list = c.rounds ? planned(c) : [], last = c.rounds - 1, waits = p.status === "needs_you"
  const state = (id: string, i: number) => p.status === "done" ? "approved" : p.status === "working" && c.sent.has(id) ? "changing" : c.marks.get(id)?.state ?? (last && i % 4 === 3 ? "approved" : "review")
  return {
    object: "project.cuts", project: p.id, status: p.status, report: last, can_send: waits, dates: c.dates,
    axes: c.rounds ? [{ id: "hook", name: "Hook", values: c.hooks.map((name) => ({ id: slug(name), name })) }, { id: "size", name: "Size", values: c.sizes.map((name) => ({ id: slug(name), name })) }] : [],
    cuts: list.map((x, i) => ({ ...x, type: c.type, state: state(x.id, i), mark: c.marks.get(x.id) ?? null, rounds: Array.from({ length: last && i % 2 ? 1 : c.rounds }, (_, r) => ({ report: r, media: i, url: `/mock-pic/${i + 3 * r}.svg`, file: `${x.id}-v${r + 1}.png`, at: Date.now() })) })),
  }
}
export function card(ws: string, p: J): J {
  const v = view(p, of(ws, p)), counts: J = { review: 0, changes: 0, changing: 0, approved: 0 }; for (const x of v.cuts) counts[x.state]++
  const face = v.cuts.find((x: J) => x.state === "review") ?? v.cuts[0]
  return { id: p.id, object: "project.card", title: p.title, status: p.status, client: p.client, workflow: p.from, created_at: Date.parse(p.created_at), updated_at: Date.parse(p.updated_at), cleared: !!p.cleared, cuts: counts, axes: [], face: face ? { url: face.rounds.at(-1).url, type: face.type } : null, due: v.dates.find((d: J) => !Object.keys(d.on).length)?.due ?? null }
}

/** a project's cuts, comments, dates and send; null for a path that isn't one of theirs */
export function mockCuts(ws: string, p: J, rest: string, method: string, b: J, you: J): Response | null {
  const c = of(ws, p), ok = (x: unknown) => Response.json(x), no = (status: number, message: string) => Response.json({ error: { message } }, { status })
  if (rest === "cuts" && method === "GET") return ok(view(p, c))
  if (rest === "cuts" && method === "POST") { for (const x of planned(c).filter((x) => inside(x, b.on))) if (b.state) c.marks.set(x.id, { state: b.state, at: Date.now(), by: you.name }); else c.marks.delete(x.id); return ok(view(p, c)) }
  if (rest === "due" && method === "PATCH") { c.dates = c.dates.filter((d) => key(d.on) !== key(b.on ?? {})); if (b.due) c.dates.push({ on: b.on ?? {}, due: b.due }); return ok(view(p, c)) }
  if (rest === "send" && method === "POST") {
    const v = view(p, c).cuts as J[], back = v.filter((x) => x.state === "changes")
    if (!back.length && v.some((x) => x.state === "review")) return no(400, "Mark every cut, or say what needs changes.")
    c.sent = new Set(back.map((x) => x.id)); p.status = back.length ? "working" : "done"; for (const x of c.comments) x.sent_at ??= Date.now()
    return ok(view(p, c))
  }
  if (rest === "comments" && method === "GET") return ok({ object: "list", data: c.comments })
  if (rest === "comments" && method === "POST") {
    const up = c.comments.find((x) => x.id === b.parent), x = { id: `rc_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`, report: b.report ?? up?.report ?? c.rounds - 1, media: b.media ?? up?.media ?? null, parent: b.parent ?? null, name: b.name, email: you.email, owner: true, body: b.body, t: b.t ?? null, t_out: b.t_out ?? null, draw: b.draw ?? null, created_at: Date.now(), resolved: false, sent_at: null, ...(b.on ?? up?.on ? { on: b.on ?? up?.on } : {}) }
    c.comments.push(x); return ok(x)
  }
  const m = /^comments\/(rc_[0-9a-f]{16})$/.exec(rest), x = m && c.comments.find((y) => y.id === m[1])
  if (!x) return null
  if (method === "DELETE") { c.comments = c.comments.filter((y) => y !== x); return ok({ id: x.id, deleted: true }) }
  if (b.resolved !== undefined) x.resolved = b.resolved
  if (b.body !== undefined) x.body = b.body
  if (b.on !== undefined) Object.assign(x, { on: b.on, media: null, t: null, t_out: null, draw: null })
  return ok(x)
}
