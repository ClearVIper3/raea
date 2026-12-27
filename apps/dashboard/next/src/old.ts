// Addresses from before this app: in emails, Slack and Claude's answers, all to the front page with #/… after it. Each opens
// here if there is a page for it, and in today's dashboard, which keeps an address of its own, if there isn't.
/** a page only today's dashboard has */
export const today = (page: string) => `/today#/${page}`
const HERE: Record<string, string> = { inbox: "", projects: "", workflows: "workflow", triggers: "workflow", forms: "workflow", libraries: "library", settings: "settings" }
/** where an old address goes now: a hash of this app's, or a whole address in today's. Nothing for an address of this app's own */
export function movedTo(hash: string): string | undefined {
  const m = /^#\/([a-z]+)\/?([^/?]*)/.exec(hash); if (!m) return
  const [, page, id] = m, to = HERE[page]
  if (page === "projects" && id) return `#projects/${id}`
  if (to === undefined || (id && page !== "triggers" && page !== "forms" && page !== "workflows")) return today(hash.slice(2))
  return `#${to}${id && id !== "agents" ? `/${id}` : ""}`
}
