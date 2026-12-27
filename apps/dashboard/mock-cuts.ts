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
  return !f ? null : m![2] ? Response.json({}, { status: 409 }) : Response.json({ ...f, client: "cl-0" })
}
/** how those videos did as ads: the first client's account is picked, the second has none connected */
const ADS = new Map<string, string | null>()
export async function mockResults(path: string, m: string, body: J): Promise<Response | null> {
  const c = /^\/v1\/clients\/([\w-]+)\/results$/.exec(path)?.[1]; if (!c) return null
  if (m === "PATCH") ADS.set(c, body.account)
  const LIST = [{ id: "act_10", name: "Main account", currency: "USD" }, { id: "act_11", name: "Europe", currency: "EUR" }], connected = c !== "cl-1", account = connected ? LIST.find((a) => a.id === (ADS.has(c) ? ADS.get(c) : "act_10")) ?? null : null
  const { projects } = await mockLearned(`/v1/clients/${c}/made`, new URLSearchParams())!.json() as J
  const ads = account ? projects.flatMap((p: J, i: number) => p.cuts.filter((_: J, j: number) => (i + j) % 3 !== 1).map((x: J, j: number) => { const seen = 9000 + ((i * 7 + j * 13) % 11) * 2400, spend = Math.round(seen / 70), clicks = Math.round(seen * (0.008 + ((j * 5) % 7) / 700)), signups = Math.round(clicks * (0.02 + ((i + j * 3) % 5) / 90)); return { id: `${p.id}-${j}`, name: x.id, project: p.id, cut: x.id, counts: { spend, seen, clicks, signups, held: Math.round(seen * (0.2 + (j % 4) / 20)), ended: Math.round(seen * 0.06), shares: Math.round(seen / 900) } } })) : []
  return Response.json({ object: "client.results", client: c, connected, account, accounts: connected && !account ? LIST : [], read_at: account && Date.now() - 36e5, error: null, ads, others: account ? [{ id: "o1", name: "Spring sale, still picture", spend: 412 }, { id: "o2", name: "Untitled ad (3)", spend: 88 }] : [] })
}
/** what was made for a client over a season, and what others in its field post: the second client has neither yet */
export function mockLearned(path: string, q: URLSearchParams): Response | null {
  const made = /^\/v1\/clients\/([\w-]+)\/made$/.exec(path), empty = (c?: string | null) => c === "cl-1", val = (l: string[]) => l.map((name) => ({ id: slug(name), name })), DAY = 864e5
  const ANGLES = ["The price", "Her story", "The vet"], OPENS = ["Cold open", "Reaction", "The sign", "Host asks"], KINDS = ["Interview", "Screen recording"]
  if (made) return Response.json(empty(made[1]) ? { object: "client.made", again: 0, factors: [], projects: [] } : { object: "client.made", again: 5, factors: [{ id: "angle", name: "Angle", values: val(ANGLES) }, { id: "hook", name: "Hook", values: val(OPENS) }, { id: "kind", name: "Kind", values: val(KINDS) }, { id: "size", name: "Size", values: val(["9:16", "1:1"]) }],
    projects: ["Spring drop", "Vet bill, round two", "Summer hooks", "The long wait", "Autumn"].map((title, p) => ({ id: `p${p + 1}`, title, at: Date.now() - (80 - p * 17) * DAY, cuts: ANGLES.flatMap((a, i) => OPENS.filter((_, j) => (i + j * 2 + p) % 3 !== 0).map((h, j) => ({ id: `${slug(a)}_${slug(h)}@9:16`, name: `${a}, ${h}`, type: "image", at: { angle: slug(a), hook: slug(h), kind: slug(KINDS[(j + p) % 2]), size: (i + j) % 4 ? "9-16" : "1-1" }, url: `/mock-pic/${i + 3 * j + p}.svg` }))) })) })
  const FORMATS = ["List", "Moment", "Skit", "Explainer", "Before and after"], STYLES = ["Talking to camera", "Scene", "Text on screen"], brands = ["Pawline", "Vetsy", "Petal & Co"].map((name, i) => ({ id: `tiktok:b${i}`, name, flag: null }))
  if (path === "/v1/swipe") return Response.json({ object: "list", data: empty(q.get("client")) ? [] : [{ id: "sg-1", client: q.get("client"), posts: 40, updated: 1 }] })
  if (path === "/v1/swipe/sg-1") return Response.json({ object: "swipe_graph", id: "sg-1", brands, map: { rows: "format", cols: "style" }, axes: [{ id: "format", name: "Format", labels: val(FORMATS).map((l) => ({ ...l, what: "how the post is put together" })) }, { id: "style", name: "Style", labels: val(STYLES).map((l) => ({ ...l, what: "what it looks like" })) }],
    items: Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, url: "https://posts.test/x", brand: brands[i % 3].id, by: brands[i % 3].name, caption: "", posted_at: Date.now() - i * DAY, result: { score: 3 - i / 15, label: `${(3 - i / 15).toFixed(1)}× their usual views · 1× their usual engagement` }, cover: `/mock-pic/${i}.svg`, read: { summary: `A dog waits at the door, take ${i + 1}`, labels: { format: slug(FORMATS[(i * i) % 5]), style: slug(STYLES[(i * 7) % 3]) } } })) })
  return null
}
interface Cuts { rounds: number; type: "video" | "image" | "playable"; hooks: string[]; sizes: string[]; marks: Map<string, J>; comments: J[]; dates: J[]; sent: Set<string> }
const HOOKS = ["Cold open", "Price first", "Founder story", "The sign"], SIZES = ["9:16", "4:5", "1:1"]
const slug = (s: string) => s.toLowerCase().replace(/\W+/g, "-")
const kept = new Map<string, Cuts>()
export const resetCuts = () => kept.clear()
const key = (v: J) => JSON.stringify(Object.entries(v).sort())

function of(ws: string, p: J): Cuts {
  const k = `${ws} ${p.id}`, n = [...p.id].reduce((s, c) => s + c.charCodeAt(0), 0), making = p.status === "working" || p.status === "failed" || p.bare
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
  const list = c.rounds ? planned(c) : [], last = c.rounds - 1, waits = p.status === "needs_you" && !["scope", "questions"].includes(p.waiting?.delivery_state)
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

const said = (step: string, summary: string, x: J = {}): J => ({ step, summary, links: [], at: 1, ...x })
const scope = (count: number, asks: number) => ({ delivery: { state: "scope", scope: JSON.stringify({ cuts: Array.from({ length: count }, (_, i) => ({ id: `c${i}` })), asks }), files: [] }, brief: { cuts: [], rows: [{ key: "open:0", group: "Questions", state: "open", text: "Which end card should these use?", options: [{ label: "The spring one" }, { label: "The plain one" }] }] } })
/** a project at each kind of stop: words to approve, a question with it, something only to look at, a pick, fewer videos than asked for, a brief with something missing, and finished words */
export const WAITS: J[] = [
  { id: "w-plan", title: "The plan for spring", bare: true, waiting: { step: "Plan", decides: "approve", summary: "## Four hooks\n\nEach opens on the sign, then the **price**.\n\n- Cold open\n- Price first\n- Founder story\n- The sign", questions: [{ key: "size", label: "First size", type: "choice", options: ["9:16", "1:1"], required: true, hint: "" }] }, reports: [said("Plan", "", { links: ["https://files.test/spring-script.pdf"] })] },
  { id: "w-look", title: "Six cuts, for your eyes", waiting: { step: "Look", decides: "ack", summary: "Six cuts from the shoot." }, reports: [said("Look", "", { intent: "fyi" })] },
  { id: "w-cuts", title: "Six cuts to approve", waiting: { step: "Cuts", decides: "approve", summary: "Six cuts." }, reports: [said("Cuts", ""), said("Cuts", "")] },
  { id: "w-pick", title: "Pick an opening", bare: true, waiting: { step: "Pick", decides: "approve", summary: "Three ways in. The first tested best." }, reports: [said("Pick", "", { intent: "choose", options: [{ label: "Cold open", files: [], recommended: true }, { label: "Price first", files: [] }] })] },
  { id: "w-fewer", title: "Ten from one shoot", bare: true, waiting: { step: "Question", decides: "fill", delivery_state: "scope", summary: "Only three takes have usable sound." }, reports: [said("Question", "", scope(3, 10))] },
  { id: "w-brief", title: "Autumn hooks", bare: true, status: "needs_info", waiting: null, fill_url: "https://files.test/form", unanswered: ["What should they do after watching?", "Footage"] },
  { id: "w-done", title: "Names for the range", bare: true, done: true, waiting: null, result: "Three names:\n\n1. Kindling\n2. Ember\n3. Hearth" },
]
/** a client's link: its state and its routes over the same stand-in project, with nothing the team said among themselves */
export function mockLink(ws: string, p: J, sub: string, method: string, b: J, page: string): Response {
  const last = (p.reports ?? []).length - 1, planning = p.status === "needs_info" || ["scope", "questions"].includes(p.waiting?.delivery_state)
  const state = { project: { id: p.id, title: p.title, status: planning ? "needs_info" : p.status, updated_at: 1 }, view: { waiting: planning ? null : p.waiting, error: null, result: p.result ?? null, delivered: [], reports: p.reports ?? [] }, stops: [], rule: { who: "link" }, delivery: p.status === "done" ? { approved: p.signed ?? null, email: true } : null, rounds: [], downloads: true, brand: { page: { from: { name: "Northlight Studio", logo: null }, for: null, raea: true } } }
  if (!sub) return new Response(page.replace("</head>", `<script type="importmap">${JSON.stringify({ imports: { "/transport.js": "/transport.js" } })}</script></head>`).replace("app.js", "guest.js").replace('<div id="root"></div>', `<div id="root"></div><script id="state" type="application/json">${JSON.stringify(state).replace(/</g, "\\u003c")}</script>`), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })
  if (sub === "state") return Response.json(state)
  if (sub === "decide") { if (p.status === "done") p.signed = b.name; else Object.assign(p, { status: "working", waiting: null, reports: p.reports.map((r: J, i: number) => i === last ? { ...r, answer: b.approve ? "approved" : "changes" } : r) }); return Response.json(state) }
  const c = of(ws, p), mine = b.update ?? b.remove, path = mine ? `comments/${mine}` : sub, r = mockCuts(ws, p, path, b.remove ? "DELETE" : b.update ? "PATCH" : method, b, { name: b.name })
  if (sub === "comments" && method === "POST") { const x = b.remove ? null : c.comments.at(-1)!; if (x && !mine) Object.assign(x, { owner: false, email: undefined }); return Response.json({ comment: mine ? c.comments.find((y) => y.id === mine) ?? null : x, comments: [] }) }
  if (!r) return Response.json({}, { status: 404 })
  const { dates: _d, ...v } = view(p, c), root = (x: J) => x.parent ? c.comments.find((y) => y.id === x.parent) ?? x : x
  return Response.json(r.ok ? { ...v, comments: c.comments.filter((x) => !root(x).owner) } : {}, { status: r.status })
}
