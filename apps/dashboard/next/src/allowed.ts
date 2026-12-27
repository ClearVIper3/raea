import { list, type Address, type Cut, type Note, type Project } from "./model"

/** Something that is never yours to do is left out. Something that is only waiting stays, grayed, and says what for. */
export type Gate = true | false | { waits: string }
/** Everything a menu offers follows from these, so no menu has rules of its own. raea cloud holds the same rules
 *  (cut-routes.ts, review-routes.ts): here they only decide what is shown. */
export const allowed = (p: Project, cuts: Cut[], guest = false) => {
  // what raea has, a file that has a newer one, and what is only to be looked at are nobody's to mark
  const free = p.open && p.wait?.does !== "seen" ? cuts.filter(c => c.status !== "changing") : [], all = (s: Cut["status"]) => free.length > 0 && free.every(c => c.status === s)
  return { mark: free, approved: all("approved"), changes: all("changes"), save: !p.locked, due: !guest && !p.halt && cuts.some(c => c.status !== "approved") }
}
/** Your own words can be changed or taken back until they go to the agent or somebody answers. */
export const allowedOn = (p: Project, n: Note, guest = false) => {
  const mine = n.mine && !n.sent, about = Object.keys(p.axes).some(k => !p.axes[k].version)
  return { edit: mine, remove: mine && !p.notes.some(x => x.re === n.id), done: !guest && !n.re, reply: !n.re, move: mine && !n.re && about && !n.on["*"] }
}
/** what is picked, as an address the store can send: one value stays one, and nothing picked is this one cut */
export const picked = (scope: Address, cut: Cut, wide: boolean): Address => wide ? Object.fromEntries(Object.entries(scope).map(([k, v]) => [k, list(v).length === 1 ? list(v)[0] : v])) : { id: cut.id }
