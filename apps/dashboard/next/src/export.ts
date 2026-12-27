// A project's comments as a spreadsheet: one row each, an answer under what it answers.
import { clock, within, type Project } from "./model"

/* a cell that starts like a formula would run as one when the sheet is opened */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`
export function commentsOf(p: Project): string {
  const on = (n: Project["notes"][number]) => { const l = p.cuts.filter(c => within(c, n.on)); return l.length === 1 ? l[0].name : l.length === p.cuts.length ? "Everything" : l.map(c => c.name).join(", ") }
  const tops = p.notes.filter(n => !n.re), l = tops.flatMap(n => [n, ...p.notes.filter(x => x.re === n.id)])
  return [["Who", "On", "At", "Comment", "Answers", "Done", "When"], ...l.map(n => [n.by.name, on(n), n.secs === undefined ? "" : clock(n.secs), n.text, n.re ? p.notes.find(x => x.id === n.re)?.text ?? "" : "", n.done ? "yes" : "", new Date(n.at).toISOString()])].map(r => r.map(cell).join(",")).join("\n")
}
