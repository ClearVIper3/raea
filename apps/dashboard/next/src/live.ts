// The open workspace as the screens read it, and everything a person can do in it. It is raea cloud's: a change shows at
// once and goes there; the answer is what stays, and a refusal puts the screen back as it was and says why. The network
// is handed in (main.tsx: the dashboard's transport.js), so the tests run it on a stand-in.
import { newest, within, type Address, type Cut, type Face, type Ink, type Note, type Project, type Status } from "./model"
import { fromCard, fromCuts, toPlace, type CardJson, type CommentJson, type CutsJson, type Me } from "./shape"
import { MOST, only, type FileJson, type Listing } from "./assets"
import { nameless, answerOf, type Reply, type WholeJson } from "./wait"
import { folderLink, sourceDraft } from "../../source-draft.js"
import { ASKED, type Draft, type Version, type Workflow } from "./tree"
import type { Aim } from "./kpis"
import { momentsOf, turnsOf, type EntryJson, type Moment } from "./moments"
import { foundOf, madeOf, type Source, type ResultsJson } from "./learn"
import { flowsOf, startOf, type Answers, type Flow, type Folder } from "./start"

export type Api = (path: string, init?: { method?: string; body?: string | FormData | File; headers?: Record<string, string> }) => Promise<any>
export type Space = { id: string; name: string; logo: string; about?: string; goal?: Aim }
export type Work = { id: string; name: string; logo: string }
export type Person = { email: string; name: string; pic: string }
export type State = {
  works: Work[]; work: string; me: Me; people: Person[]; spaces: Space[]; projects: Project[]; /** what happened, newest first */ moments: Moment[]; /** whose turn it is, by project */ turns: Record<string, string>; flows: Flow[]; /** every workflow whole, as raea cloud keeps it */ trees: Workflow[]
  /** read once, so an empty list means there is nothing */ ready: boolean
  /** what went wrong last, in raea cloud's words, until it is read */ trouble?: string
}
const EMPTY: State = { works: [], work: "", me: { name: "" }, people: [], spaces: [], projects: [], moments: [], turns: {}, flows: [], trees: [], ready: false }
export type LinkJson = { url: string; has_password: boolean; expires_at: number | null; show_work: boolean }
/** what an agent is doing, told in plain words: the parts so far, and the steps of the one it is on */
export type WorkJson = { status: string; chapters: { n: number; title: string; line: string }[]; steps: { id: string; title: string | null }[] }
export type Question = { id: string; label: string; options: string[]; multi: boolean }
export type Revision = { kind: "questions"; say: string; questions: Question[] } | { kind: "changes"; say: string; patch: Partial<Workflow> }
/** the work that is for no client */
export const OURS = ""

export function live(api: Api, onWork: (id: string) => void = () => { }, /** a client on their review link, who marks and comments by name */ guest = false, /** a picture only a signed-in read gives: a workspace’s logo, an uploaded photo */ pic: (path: string, ws?: string) => Promise<string> = async () => "") {
  let s = EMPTY
  const subs = new Set<() => void>(), set = (x: Partial<State>) => { s = { ...s, ...x }; for (const f of subs) f() }
  const sent = (method: string) => (path: string, body: unknown) => api(path, { method, body: JSON.stringify(body) }), post = sent("POST"), patch = sent("PATCH")
  const at = (id: string) => s.projects.find(p => p.id === id)
  const put = (p: Project) => set({ projects: s.projects.map(x => (x.id === p.id ? p : x)) })
  const face = (name: string, email?: string, guest?: boolean) => guest ? "" : s.people.find(p => (email ? p.email === email : p.name === name))?.pic ?? ""
  const words = (e: unknown) => e instanceof Error ? e.message : String(e)

  /* one project's changes go one after another, so a slow answer never undoes a newer mark */
  const line = new Map<string, Promise<unknown>>(), kept = new Map<string, { cuts: CutsJson; comments: CommentJson[]; whole: WholeJson }>()
  const draw = (id: string) => { const p = at(id), k = kept.get(id); if (p && k) put(fromCuts(p, k.cuts, k.comments, s.me, face, k.whole)) }
  const queue = (id: string, now: (p: Project) => Project, go: () => Promise<void>): Promise<boolean> => {
    const was = at(id); if (was) put(now(was))
    const mine: Promise<boolean> = (line.get(id) ?? Promise.resolve()).then(go).then(() => { if (line.get(id) === mine) draw(id); return true }, async e => {
      set({ trouble: words(e) })
      // what is there now is raea cloud's to say; without an answer, it is what it was before
      await read(id).catch(() => { if (was) put(was) }); return false
    })
    line.set(id, mine); return mine
  }
  async function read(id: string) {
    const ws = s.work, [cuts, comments, whole] = await Promise.all([api(`/v1/projects/${id}/cuts`), api(`/v1/projects/${id}/comments`), api(`/v1/projects/${id}`)])
    if (nameless(whole)) whole.names = await api(`/v1/projects/${id}/names`).then(r => r.names, () => undefined)
    if (ws !== s.work) return
    kept.set(id, { cuts, comments: comments.data, whole })
    // opened from a link before the list was read, or older than what the list holds
    if (!at(id)) set({ projects: [...s.projects, { ...fromCard({ id, title: whole.title, status: whole.status, client: whole.client ?? null, workflow: whole.from ?? null, created_at: whole.created_at, updated_at: whole.updated_at, cleared: !!whole.cleared, cuts: { review: 0, changes: 0, changing: 0, approved: 0 }, axes: [], face: null, due: null }) }] })
    const p = at(id)!; put({ ...p, ...(whole.error && { trouble: String(whole.error) }) }); draw(id)
  }
  /** the list again, all of it: raea cloud has no next page to ask for, and a card is small. A project that is open keeps
   *  what was read of it */
  async function list() {
    const ws = s.work, r: { data: CardJson[] } = await api("/v1/projects?view=cards"); if (ws !== s.work) return
    const cards = r.data.map(fromCard).sort((a, b) => b.at - a.at)
    set({ projects: [...cards.map(c => { const p = at(c.id); return p?.whole ? { ...p, name: c.name, at: c.at, archived: c.archived } : c }), ...s.projects.filter(p => p.whole && !cards.some(c => c.id === p.id))], ready: true })
    if (!guest) void api("/v1/inbox").then(({ data }: { data: EntryJson[] }) => { if (ws === s.work) set({ moments: momentsOf(data, s.projects, who), turns: turnsOf(data) }) }).catch(() => { })
  }
  /** the Drive and Air folders whose links are in the answers, synced into the client's library so the project is pointed
   *  at them. One that can't be is still in the answers, where the agent reads it */
  async function synced(client: string, x: Answers) {
    const links = (sourceDraft(Object.values(x.said).join("\n")).links as { url: string }[]).map(l => folderLink(l.url)).filter(l => !!l), out: { library: string; source: string }[] = []
    if (!links.length) return out
    const all: { id: string; client?: string | null; sources?: any[] }[] = (await api("/v1/libraries")).data, library = all.find(l => client ? l.client === client : l.id === "lb-main")
    if (!library) return out
    for (const l of links) {
      const held = (r: typeof library) => r.sources?.find(s => s.app === l.app && s.ref === l.ref && s.direction !== "out")
      try { const s = held(library) ?? held(await post(`/v1/libraries/${library.id}/sources`, { ...l, direction: "in" })); if (s) { out.push({ library: library.id, source: s.id }); void post(`/v1/libraries/${library.id}/syncs/${s.id}/run`, {}).catch(() => { }) } }
      catch (e) { set({ trouble: `The linked folder couldn’t be synced: ${words(e)}` }) }
    }
    return out
  }
  const worked = (l: any[]) => ({ flows: flowsOf(l), trees: l as Workflow[] })
  async function enter(id: string) {
    kept.clear(); line.clear(); onWork(id); set({ work: id, spaces: [], projects: [], moments: [], turns: {}, flows: [], trees: [], people: [], ready: false })
    const [me, people, clients, flows] = await Promise.all([api("/v1/me"), api("/v1/settings/people"), api("/v1/clients"), api("/v1/triggers")]); if (id !== s.work) return
    const l: Person[] = people.data.map((p: any) => ({ email: p.email, name: p.name || p.email, pic: /^https?:/.test(p.picture ?? "") ? p.picture : "" }))
    set({ me: { name: me.name || me.email, email: me.email }, people: l, spaces: clients.data.map(spaceOf), ...worked(flows.data) })
    if (me.picture === "uploaded") void pic("/v1/me/picture").then(p => p && id === s.work && set({ people: s.people.map(x => (x.email === me.email ? { ...x, pic: p } : x)) })).catch(() => { })
    await list()
  }
  const who = (x: string): Face => { const p = s.people.find(p => p.email === x || p.name === x); return p ? { name: p.name, pic: p.pic } : { name: x.replace(/^your team$/, "The team"), pic: "" } }

  return {
    get: () => s, on: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }, heard: () => set({ trouble: undefined }), trouble: (trouble: string) => set({ trouble }),
    async start(want?: string) { const r = await api("/v1/workspaces"), works: Work[] = r.data.map((w: any) => ({ id: w.id, name: w.name, logo: w.logo ?? "" })); set({ works }); for (const w of works) if (!w.logo) void pic(`/v1/workspaces/${w.id}/logo`, w.id).then(logo => logo && set({ works: s.works.map(x => (x.id === w.id ? { ...x, logo } : x)) })).catch(() => { }); await enter(works.find(w => w.id === want)?.id ?? r.current ?? works[0]?.id) },
    enter, list, read, /** the name a guest goes by */ am: (name: string) => set({ me: { name } }),

    /** the clients, read again after one was changed */
    async clients() { const ws = s.work, r = await api("/v1/clients"); if (ws === s.work) set({ spaces: r.data.map(spaceOf) }) },
    /** a new client, by name and site: raea cloud finds their logo and colours from the site */
    async add(name: string, site: string, goal?: Aim): Promise<string> { const c = await post("/v1/clients", { name, ...(site && { kit: { site } }) }); if (goal) await patch(`/v1/clients/${c.id}`, { goal }); set({ spaces: [...s.spaces, { ...spaceOf(c), ...(goal && { goal }) }] }); if (site) void post(`/v1/clients/${c.id}/fill`, {}).then(async () => set({ spaces: (await api("/v1/clients")).data.map(spaceOf) })).catch(() => { }); return c.id },
    /** a file for a form, and where it is then */
    async upload(file: File): Promise<string | undefined> { const b = new FormData(); b.set("file", file); const r = await api("/v1/files", { method: "POST", body: b }); return r.url },
    /** where a client's footage can come from, for a workflow */
    async folders(client: string, flow: string): Promise<Folder[]> { const r = await api(`/v1/libraries/footage?client=${encodeURIComponent(client || "none")}&workflow=${encodeURIComponent(flow)}`); return r.data.filter((f: Folder) => f.files > 0) },
    /** the newest files of the whole workspace */
    /** a folder kept in step with a client's library, or with what every client shares: how many of the links in it could be */
    follow: async (client: string, link: string): Promise<number> => (await synced(client, { said: { link }, files: {} })).length,
    /** a client's folders and its newest files; without a client, what every client shares */
    async assets(client: string): Promise<Listing> { const [folders, files] = await Promise.all([api(`/v1/folders?${only(client)}`), api(`/v1/library?${only(client)}`)]); return { folders: folders.data, files: files.data, cut: files.data.length >= MOST } },
    /** what one folder holds, or what a search finds in it and under it */
    async find(client: string, x: { folder?: string; q?: string }): Promise<{ files: FileJson[]; cut: boolean }> { const r = await api(`/v1/library?${only(client)}${x.folder ? `&folder=${encodeURIComponent(x.folder)}` : ""}${x.q ? `&q=${encodeURIComponent(x.q)}` : ""}`); return { files: r.data, cut: r.data.length >= MOST } },
    file: (id: string): Promise<FileJson> => api(`/v1/library/${id}`),
    async play(id: string): Promise<string> { return (await api(`/v1/library/${id}/play`)).url },
    /** a file kept in a client's library, in the folder it was dropped in */
    async store(file: File, client: string, folder?: string): Promise<void> {
      const b = new FormData(); b.set("file", file); if (client) b.set("client", client)
      if (folder) b.set("folder", folder); else if (client) { const l = (await api("/v1/libraries")).data.find((l: { client?: string }) => l.client === client); if (l) b.set("library", l.id) }
      await api("/v1/library/upload", { method: "POST", body: b })
    },
    /** what was changed about the workflows, saved: each is its own next version */
    async save(d: Draft): Promise<void> { try { for (const [id, p] of Object.entries(d)) await patch(`/v1/triggers/${id}`, p) } finally { const r = await api("/v1/triggers"); set(worked(r.data)) } },
    versions: async (id: string): Promise<Version[]> => (await api(`/v1/triggers/${id}/versions`)).data,
    async restore(id: string, n: number): Promise<void> { await post(`/v1/triggers/${id}/versions/${n}/restore`, {}); set(worked((await api("/v1/triggers")).data)) },
    /** a change asked for in words: what would change, or what has to be settled first. Nothing is saved by asking */
    ask: (w: Workflow, x: { ask: string; history: { role: "you" | "agent"; text: string }[]; answers?: Record<string, string | string[]> }): Promise<Revision> => post(`/v1/triggers/${w.id}/revise`, { ...x, draft: Object.fromEntries(ASKED.map(k => [k, w[k]])) }),
    /** a workflow made new, on hold until somebody turns it on */
    async make(name: string, like: Workflow): Promise<string> { const r = await post(`/v1/agents/${like.agent}/triggers`, { kind: "form", name, paused: true, skill: like.skill, input: like.input, steps: like.steps }); set(worked((await api("/v1/triggers")).data)); return r.id },
    async search(q: string): Promise<{ kind: string; id: string; title: string; sub: string; said?: string }[]> { return (await api(`/v1/search?q=${encodeURIComponent(q)}&limit=30`)).data },
    /** a project, started. A date the workflow has no question for goes on it afterwards, and a refusal there is said without losing the project */
    async begin(f: Flow, client: string, x: Answers): Promise<string> {
      const { path, body } = startOf(f, client, x, await synced(client, x)), p = await (path === "fire" ? post(`/v1/triggers/${f.id}/fire`, body) : post("/v1/projects", body))
      if (x.due) await patch(`/v1/projects/${p.id}/due`, { on: {}, due: x.due }).catch(e => set({ trouble: `It started without its due date: ${words(e)}` }))
      await list().catch(() => { }); return p.id
    },

    /** a mark on every cut given that isn't being changed. Off again with undefined */
    mark: (id: string, on: Address, cuts: Cut[], to?: "approved" | "changes") => queue(id, p => ({ ...p, marked: true, cuts: p.cuts.map(c => cuts.some(x => x.id === c.id) && c.status !== "changing" ? { ...c, status: (to ?? "review") as Status } : c) }), async () => { kept.get(id)!.cuts = await post(`/v1/projects/${id}/cuts`, { on: toPlace(on, cuts), state: to ?? null, report: at(id)!.report }) }),
    /** the review, sent: what is marked goes on, and nothing else does */
    send: (id: string, x: Reply) => queue(id, p => p, async () => { await post(`/v1/projects/${id}/send`, { report: at(id)!.report, note: x.note ?? "", ...(x.said && { answers: x.said }), ...(x.email && { email: x.email }) }); await read(id) }),
    /** what it waits on that isn't a mark: a yes, a no, a pick or an answer */
    decide: (id: string, x: Reply) => queue(id, p => p, async () => { await post(`/v1/projects/${id}/decide`, answerOf(kept.get(id)!.whole, at(id)!.wait!, x)); await read(id) }),
    /** started with what its brief has */
    accept: (id: string) => queue(id, p => p, async () => { await post(`/v1/projects/${id}/accept`, {}); await read(id) }),
    /** a comment on one file, at a moment of it, or on a group */
    say: (id: string, x: { on: Address; cuts: Cut[]; text: string; secs?: number; to?: number; ink?: Ink[]; re?: string }) => {
      const one = typeof x.on.id === "string" ? x.cuts.find(c => c.id === x.on.id) : undefined, name = s.me.name
      const note: Note = { id: `new-${Date.now()}`, on: x.on, by: { name, pic: face(name, s.me.email) }, guest, mine: false, text: x.text, at: Date.now(), secs: x.secs, to: x.to, ink: x.ink, re: x.re }
      return queue(id, p => ({ ...p, notes: [...p.notes, note] }), async () => {
        const c = await post(`/v1/projects/${id}/comments`, { body: x.text, name, ...(x.re ? { parent: x.re } : one ? { report: one.report, media: one.media, ...(x.secs !== undefined && { t: x.secs }), ...(x.to !== undefined && { t_out: x.to }), ...(x.ink?.length && { draw: x.ink }) } : { on: toPlace(x.on, x.cuts) }) })
        kept.get(id)!.comments.push(c)
      })
    },
    reword: (id: string, note: string, text: string) => edit(id, note, n => ({ ...n, text }), { body: text }),
    settle: (id: string, note: string, done: boolean) => edit(id, note, n => ({ ...n, done }), { resolved: done }),
    move: (id: string, note: string, on: Address) => edit(id, note, n => ({ ...n, on, secs: undefined, to: undefined, ink: undefined }), { on: toPlace(on, newest(at(id)!).filter(c => within(c, on))) }),
    unsay: (id: string, note: string) => queue(id, p => ({ ...p, notes: p.notes.filter(n => n.id !== note) }), async () => { await api(`/v1/projects/${id}/comments/${note}?name=${encodeURIComponent(s.me.name)}`, { method: "DELETE" }); const k = kept.get(id)!; k.comments = k.comments.filter(c => c.id !== note) }),
    /** a date on a group, moved, or taken off */
    due: (id: string, on: Address, due?: number) => queue(id, p => p, async () => { const p = at(id)!; kept.get(id)!.cuts = await patch(`/v1/projects/${id}/due`, { on: toPlace(on, newest(p).filter(c => within(c, on))), due: due ?? null }) }),
    /** the client's link, what it asks for, and a new one in its place */
    link: (id: string): Promise<LinkJson> => api(`/v1/projects/${id}/review`),
    relink: (id: string, x?: { password?: string | null; expires_at?: number | null; show_work?: boolean }): Promise<LinkJson> => x ? patch(`/v1/projects/${id}/review`, x) : post(`/v1/projects/${id}/review`, {}),
    doing: (id: string): Promise<WorkJson> => api(`/v1/projects/${id}/work`),
    /** said to the agent while it works */
    tell: (id: string, text: string) => queue(id, p => p, async () => { await post(`/v1/projects/${id}/note`, { text }) }),
    rename: (id: string, name: string) => queue(id, p => ({ ...p, name }), async () => { await patch(`/v1/projects/${id}`, { title: name }) }),
    stop: (id: string) => queue(id, p => ({ ...p, halt: "stopped" }), async () => { await post(`/v1/projects/${id}/stop`, {}); await read(id) }),
    again: (id: string) => queue(id, p => ({ ...p, halt: undefined, trouble: undefined }), async () => { await post(`/v1/projects/${id}/again`, {}); await read(id) }),
    archive: (id: string, archived: boolean) => queue(id, p => ({ ...p, archived }), async () => { await post("/v1/projects/clear", { ids: [id], cleared: archived }) }),
    /** what is known of a client's videos: what was made for them, and what others in their field post, from the newest graph of theirs that has any */
    async learned(client: string): Promise<{ made: Source; found?: Source }> {
      const [made, graphs] = await Promise.all([api(`/v1/clients/${client}/made`), api(`/v1/swipe?client=${encodeURIComponent(client)}`)]), best = (graphs.data as { id: string; client: string | null; posts: number; updated: number }[]).filter(g => g.client === client && g.posts > 0).sort((a, b) => b.updated - a.updated)[0]
      return { made: madeOf(made), found: best && foundOf(await api(`/v1/swipe/${best.id}`)) }
    },
    /** how those videos did as ads, and which ad account that is read from */
    results: (client: string): Promise<ResultsJson> => api(`/v1/clients/${client}/results`),
    ads: (client: string, account: string | null): Promise<ResultsJson> => patch(`/v1/clients/${client}/results`, { account }),
    async goal(space: string, goal: Aim) { const was = s.spaces; set({ spaces: was.map(x => (x.id === space ? { ...x, goal } : x)) }); try { await patch(`/v1/clients/${space}`, { goal }) } catch (e) { set({ spaces: was, trouble: words(e) }) } },
  }
  function edit(id: string, note: string, now: (n: Note) => Note, body: object) {
    return queue(id, p => ({ ...p, notes: p.notes.map(n => (n.id === note ? now(n) : n)) }), async () => { const c = await patch(`/v1/projects/${id}/comments/${note}`, { ...body, name: s.me.name }), k = kept.get(id)!; k.comments = k.comments.map(x => (x.id === note ? c : x)) })
  }
}
export type Live = ReturnType<typeof live>
const spaceOf = (c: any): Space => ({ id: c.id, name: c.name, logo: served(c.kit?.logo || c.logo), ...(c.kit?.about && { about: c.kit.about }), ...(c.goal && { goal: c.goal }) })
/** a picture raea cloud names by its own path, at its whole address */
const served = (u?: string | null) => u?.startsWith("/") ? `${(globalThis as { RAEA_API?: string }).RAEA_API ?? ""}${u}` : u ?? ""
