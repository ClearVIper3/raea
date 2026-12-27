const D = 864e5, start = (t: number) => new Date(t).setHours(0, 0, 0, 0)
/** Whole days from today: 0 is today, -1 was yesterday. */
export const days = (t: number) => Math.round((start(t) - start(Date.now())) / D)
/** A weekday when it is within the week, a date after that. */
export const named = (t: number) => { const n = days(t); return n === 0 ? "Today" : n === -1 ? "Yesterday" : n === 1 ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", Math.abs(n) < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }) }
/** the same, short enough for a label */
export const short = (t: number) => { const n = days(t); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", Math.abs(n) < 7 ? { weekday: "short" } : { month: "short", day: "numeric" }) }
export const hour = (t: number) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
export const since = (t: number) => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : named(t).replace("Yesterday", "yesterday") }
