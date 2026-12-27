// What raea has learned from what people said, as the Library and the Workflow show it. raea cloud owns the rules
// (pretty-please/): here a lesson is only one of three things to a person: asked about, being tried, or done now.
export type Lesson = { id: string; says: string; status: string; level?: number; build?: string | null; where: { in?: string; client?: string | null; workflow?: string | null; step?: string }; why: { quote: string; always?: boolean; by: { name: string; kind?: string }; project?: string }[] }
export const doing = (l: Lesson) => l.status === "live" || l.status === "holding"
const sure = (l: Lesson) => l.why.some(w => w.always && w.by.kind !== "agent")
/** work that names no client could be any of theirs, so what was said about it is never tried on another's */
const whose = (l: Lesson) => l.where.in !== "space" || !!l.where.client
/** said once, not clearly for every time: a yes or a no settles it */
export const asked = (l: Lesson) => l.status === "heard" && !l.build && !sure(l) && whose(l)
export const trying = (l: Lesson) => l.status === "trying" || (l.status === "heard" && !l.build && sure(l) && whose(l))
/** kept for whoever builds raea: no words to an agent would do it */
export const cant = (l: Lesson) => l.status !== "dropped" && (l.level === 4 || !!l.build)
/** what one step of a workflow has learned, across its clients */
export const learnedAt = (l: Lesson[], workflow: string, step: string) => l.filter(x => doing(x) && x.where.workflow === workflow && (x.where.step ?? "") === step)
