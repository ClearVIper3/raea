// A client's goal and its names. raea cloud reads them from here too, to tell an agent what a video is for
// (raea-platform library.ts kitBrief), so this file imports nothing.

/** a client's goal: a KPI below, and how good it has to be */
export type Aim = { kpi: string; at: number }
/** What an ad account counts. A KPI is always one of these over another, so any two make one. */
export type Count = "spend" | "value" | "signups" | "sales" | "installs" | "clicks" | "seen" | "held" | "ended" | "shares"
export const COUNTS: Record<Count, { name: string; /** after "a" or "for each" */ one: string; cash?: boolean }> = {
  spend: { name: "Spend", one: "dollar spent", cash: true }, value: { name: "Sales in dollars", one: "dollar of sales", cash: true }, signups: { name: "Signups", one: "signup" }, sales: { name: "Purchases", one: "purchase" }, installs: { name: "Installs", one: "install" },
  clicks: { name: "Clicks", one: "click" }, seen: { name: "Times shown", one: "time shown" }, held: { name: "3-second views", one: "3-second view" }, ended: { name: "Full views", one: "full view" }, shares: { name: "Shares", one: "share" } }
export type Kpi = { id: string; name: string; /** what the trade calls it */ aka?: string; goal: number; low?: boolean; unit: "$" | "%" | "×" | ""; top: Count; under: Count; say: (n: number) => string }

const cash = (n: number) => `$${n >= 10 ? Math.round(n).toLocaleString("en") : Number.isInteger(n) ? n : n.toFixed(2)}`, SAY = { $: cash, "%": (n: number) => `${+(n * 100).toFixed(2)}%`, "×": (n: number) => `${+n.toFixed(2)}×`, "": (n: number) => `${+n.toFixed(2)}` }
const make = (id: string, top: Count, under: Count, name: string, goal: number, aka?: string): Kpi => {
  const unit = COUNTS[top].cash ? COUNTS[under].cash ? "×" : "$" : COUNTS[under].cash ? "" : "%"
  return { id, name, aka, goal, low: top === "spend", unit, top, under, say: SAY[unit] }
}
/** The ones people ask for by name, by what they're after. */
export const GROUPS: [string, Kpi[]][] = [
  ["Sales and signups", [make("cost", "spend", "signups", "Cost per signup", 30, "CPA"), make("buy", "spend", "sales", "Cost per purchase", 60, "CPP"), make("back", "value", "spend", "Return on ad spend", 2, "ROAS"), make("install", "spend", "installs", "Cost per install", 5, "CPI"), make("turn", "signups", "clicks", "Clicks that sign up", .05, "CVR")]],
  ["Attention", [make("hold", "held", "seen", "Watched past 3 seconds", .3, "Hook rate"), make("end", "ended", "seen", "Watched to the end", .1, "Hold rate"), make("reach", "spend", "seen", "Cost per 1,000 views", 12, "CPM")]],
  ["Interest", [make("click", "clicks", "seen", "Clicked", .012, "CTR"), make("tap", "spend", "clicks", "Cost per click", 1, "CPC"), make("share", "shares", "seen", "Shared", .002)]],
]
export const KPIS = GROUPS.flatMap(g => g[1])
/** Any two counts. A pair that has a name already is that one, so nothing is ever in the list twice. */
export const own = (top: Count, under: Count): Kpi => {
  const t = COUNTS[top], u = COUNTS[under], there = KPIS.find(k => k.top === top && k.under === under); if (there) return there
  return top === "spend" ? make(`${top}/${under}`, top, under, `Cost per ${u.one}`, 10) : t.cash || u.cash ? make(`${top}/${under}`, top, under, `${t.name} per ${u.one}`, 1) : make(`${top}/${under}`, top, under, `${t.name} out of ${u.name.toLowerCase()}`, .1)
}
export const kpiOf = (id?: string): Kpi => {
  const k = KPIS.find(k => k.id === id); if (k || !id) return k ?? KPIS[0]
  const [top, under] = id.split("/"); return top in COUNTS && under in COUNTS ? own(top as Count, under as Count) : KPIS[0]
}
export const inWords = (a: Aim) => { const k = kpiOf(a.kpi); return `${k.name} ${k.low ? "under" : "over"} ${k.say(a.at)}` }
