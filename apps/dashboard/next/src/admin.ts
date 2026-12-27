// What Settings, the Library and a client's profile read and change: one function for each thing raea cloud can do there.
import type { Api } from "./live"
import type { Aim } from "./kpis"
import type { Lesson } from "./lessons"

export type Role = "owner" | "admin" | "member"
export type Member = { id: string; email: string; name: string | null; picture: string | null; role: Role; status: string }
export type App = { id: string; toolkit: string; name: string; logo: string; status: string }
export type Offer = { slug: string; name: string; logo: string; description?: string }
export type Model = { id: string; provider: string; label: string; ok: boolean; note?: string | null }
export type Kit = { colors: string[]; fonts: string[]; voice: string; rules: string; site: string; logo: string; about: string; contacts: { name: string; email: string }[] }
export type Client = { id: string; name: string; logo: string; email: string | null; kit: Kit; goal: Aim | null }
export type Skill = { id: string; name: string; description: string; instructions: string; /** the agents that work by it, a client's own under the client's name */ agents?: { name: string }[] }
export type Sync = { id: string; app: string; path: string; direction: string; status: string; files: number; synced_at?: number | null; error?: string | null; /** brought in once, so there is nothing to keep the same */ once?: boolean; library: string; client: string | null; name: string }
export type Signing = { id: string; url: string; /** OpenAI's page asks for this */ code?: string }

export const admin = (api: Api) => {
  const sent = (method: string) => (path: string, body: unknown = {}) => api(path, { method, body: JSON.stringify(body) }), post = sent("POST"), patch = sent("PATCH"), off = (path: string) => api(path, { method: "DELETE" })
  return {
    settings: async (): Promise<{ paused: boolean; limit: number | null }> => { const r = await api("/v1/settings"); return { paused: !!r.paused, limit: r.limit_usd ?? null } },
    spent: async (): Promise<number> => (await api("/v1/settings/usage")).total_usd ?? 0,
    limit: (n: number | null) => patch("/v1/settings", { limit_usd: n }),
    run: (on: boolean) => on ? post("/v1/settings/resume") : post("/v1/settings/pause"),
    people: async (): Promise<Member[]> => (await api("/v1/settings/people")).data,
    invite: (email: string, role: Role) => post("/v1/settings/people", { email, role }), role: (id: string, role: Role) => patch(`/v1/settings/people/${id}`, { role }), again: (id: string) => post(`/v1/settings/people/${id}/resend`), drop: (id: string) => off(`/v1/settings/people/${id}`),
    rename: (name: string) => patch("/v1/me", { name }), photo: (f: File) => api("/v1/me/picture", { method: "PUT", body: f, headers: { "content-type": f.type } }),
    mark: (ws: string, f: File) => api(`/v1/workspaces/${ws}/logo`, { method: "PUT", body: f, headers: { "content-type": f.type } }),
    apps: async (): Promise<App[]> => (await api("/v1/composio/accounts")).data, offers: async (q: string): Promise<Offer[]> => (await api(`/v1/composio/toolkits${q ? `?q=${encodeURIComponent(q)}` : ""}`)).data,
    connect: async (toolkit: string): Promise<string | undefined> => (await post("/v1/composio/connect", { toolkit })).redirect_url, unplug: (id: string) => off(`/v1/composio/accounts/${encodeURIComponent(id)}`),
    models: async (): Promise<Model[]> => (await api("/v1/settings/models")).data, forget: (id: string) => off(`/v1/settings/models/${id}`),
    signIn: (vendor: "claude" | "codex"): Promise<Signing> => post(`/v1/settings/models/${vendor}/sign-in`), signed: (vendor: "claude" | "codex", id: string, code?: string): Promise<{ pending?: boolean }> => post(`/v1/settings/models/${vendor}/sign-in/${id}`, code ? { code } : {}),
    clients: async (): Promise<Client[]> => (await api("/v1/clients")).data, client: (id: string): Promise<Client> => api(`/v1/clients/${id}`), change: (id: string, x: { name?: string; email?: string | null; kit?: Partial<Kit> }): Promise<Client> => patch(`/v1/clients/${id}`, x),
    /** one client's, or everything the workspace has learned */ lessons: async (client?: string): Promise<Lesson[]> => (await api(`/v1/lessons${client ? `?client=${encodeURIComponent(client)}` : ""}`)).data, keep: (id: string): Promise<Lesson> => post(`/v1/lessons/${id}/keep`), unlearn: (id: string) => post(`/v1/lessons/${id}/undo`),
    skills: async (): Promise<Skill[]> => (await api("/v1/skills")).data, skill: (s: { id?: string; name: string; instructions: string }): Promise<unknown> => s.id ? patch(`/v1/skills/${s.id}`, { name: s.name, instructions: s.instructions }) : post("/v1/skills", { name: s.name, instructions: s.instructions }),
    syncs: async (): Promise<Sync[]> => ((await api("/v1/libraries")).data as { id: string; name: string; client: string | null; sources?: Omit<Sync, "library" | "client" | "name">[] }[]).flatMap(l => (l.sources ?? []).map(s => ({ ...s, library: l.id, client: l.client, name: l.name }))),
    resync: (s: Sync) => post(`/v1/libraries/${s.library}/syncs/${s.id}/run`), unsync: (s: Sync) => off(`/v1/libraries/${s.library}/sources/${s.id}`),
  }
}
export type Admin = ReturnType<typeof admin>
