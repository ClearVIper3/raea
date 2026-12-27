// Addresses from before this app: in emails, Slack and Claude's answers, all to the front page with #/… after it. Each opens
// here if there is a page for it, and in today's dashboard, which keeps an address of its own, if there isn't.
/** a page only today's dashboard has */
export const today = (page: string) => `/today#/${page}`
const HERE: Record<string, string> = { inbox: "", projects: "", workflows: "workflow", triggers: "workflow", forms: "workflow", libraries: "library", settings: "settings" }
/** the parts of today's settings that are all on this app's one page */
const SETTINGS = ["integrations", "apps", "connections", "people", "invite", "client"]
/** what to say to somebody who has just come back from connecting an app: nothing when it worked, as it is there to see */
export function cameBack(search: string): string | undefined {
  const q = new URLSearchParams(search), app = q.get("connect_failed")
  if (app) return `${app[0].toUpperCase()}${app.slice(1)} wasn’t connected. Try again, or sign in with another account.`
  if (q.has("connect")) return "That link was already used. Connect it again."
}
/** where an old address goes now: a hash of this app's, or a whole address in today's. Nothing for an address of this app's own */
export function movedTo(hash: string): string | undefined {
  const m = /^#\/([a-z]+)\/?([^/?]*)/.exec(hash); if (!m) return
  const [, page, id] = m, to = HERE[page], client = /^client-(cl-[0-9a-f]+)$/.exec(id)?.[1]
  if (page === "settings" && (client || SETTINGS.includes(id))) return client ? `#about/${client}` : "#settings"
  if (page === "projects" && id) return `#projects/${id}`
  if (to === undefined || (id && page !== "triggers" && page !== "forms" && page !== "workflows")) return today(hash.slice(2))
  return `#${to}${id && id !== "agents" ? `/${id}` : ""}`
}
