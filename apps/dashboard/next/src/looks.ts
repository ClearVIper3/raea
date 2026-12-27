// The picture a workflow or a step is known by, read from what it is called and what it makes. Decoration only: nothing is
// decided by it, and one no picture fits has none.
const AT = "/vendor/next/", has = (l: [RegExp, string][], t: string) => l.find(([re]) => re.test(t))?.[1]
/** what a workflow makes: its picture, its colour, and the family it stands with on the drawing */
const WORKS: Record<string, [hue: string, family: string]> = { research: ["#1b9fb0", "Research"], playable: ["#2f9e5f", "Interactive"], game: ["#d8423c", "Interactive"], "ai-ugc": ["#4472ff", "Video"], street: ["#f08a2c", "Video"], ugc: ["#e8487f", "Video"], film: ["#8b5cf0", "Video"] }
const WORK: [RegExp, string][] = [[/\bresearch|\bswipe|competit|\bstudy/i, "research"], [/\bplayable/i, "playable"], [/\bgames?\b/i, "game"], [/\bai\b|avatar|generated/i, "ai-ugc"], [/street|interview/i, "street"], [/\bugc\b|creator|testimonial/i, "ugc"], [/\bfilm|animat|cartoon/i, "film"]]
const STEP: [RegExp, string][] = [[/\b(cuts?|edit\w*|clips?|captions?|trim\w*|sizes?|resiz\w*)\b/i, "do-cut"], [/\b(research|find\w*|collect\w*|gather\w*|competitors?|sources?)\b/i, "do-collect"], [/\brecord\w*|\bscreen/i, "do-record"], [/\b(footage|avatars?|creators?|voices?|people|cast\w*)\b/i, "do-creator"], [/\b(games?|build\w*|code|playable|prototype)\b/i, "do-build"], [/\b(draw\w*|stor(y|ies|yboard)|script\w*|writ\w*|plan\w*|outline)\b/i, "do-draw"], [/\b(animat\w*|render\w*|films?|motion)\b/i, "do-animate"]]
export type Look = { pic?: string; hue?: string; family: string }
export const lookOf = (name: string): Look => { const k = has(WORK, name); return k ? { pic: `${AT}${k}.webp`, hue: WORKS[k][0], family: WORKS[k][1] } : { family: "Video" } }
/** by its name first, and by what it makes only when the name says nothing */
export const stepPic = (name: string, makes = "") => { const k = has(STEP, name) ?? has(STEP, makes); return k && `${AT}${k}.webp` }
export const FORM = `${AT}do-form.webp`

const HUES = ["#f08a2c", "#4472ff", "#e8487f", "#1b9fb0", "#8b5cf0", "#93ad1f", "#b5764c", "#64809c"]
/** one colour a workflow, its picture's own where it can, and never the same twice while there are any left */
export function huesOf(l: { id: string; name: string }[]): Map<string, string> {
  const out = new Map<string, string>(), used = () => new Set(out.values())
  for (const w of l) { const h = lookOf(w.name).hue; if (h && !used().has(h)) out.set(w.id, h) }
  l.forEach((w, i) => { if (!out.has(w.id)) out.set(w.id, HUES.find(h => !used().has(h)) ?? HUES[i % HUES.length]) })
  return out
}
