// The dashboard's review, packed for a client's review link: guest.js and every module it imports (followed from its
// imports, so nothing is listed by hand), the dashboard's own stylesheet (index.html's, with its dark twin, through
// dark.js as build.ts makes it), review.css, and the fonts. The API serves them at /review/app/<version>/ (index.ts,
// review-shell.ts), so a review link runs the same files as the dashboard of the same commit, and nothing another
// session deploys to app.raea.cloud can take them away from a link. Run after changing any of them, from the Worker's
// folder, in a writable copy (the pinned one is read-only, and the app's page is built here):
//   sh sdk-links.sh copy DIR apps/dashboard sdk integrations zoo/routes.json
//   bun DIR/apps/dashboard/guest-build.ts src/harness/review-app.gen.ts      (the file to write is the caller's to name)
// test/review-guest.test.ts fails while the generated file is behind its sources.
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { posix } from "node:path"
import { $ } from "bun"
import { darken } from "./dark.js"

const here = import.meta.dir
const own = `${here}/shared`
/** where a module the dashboard serves at /<name> lives (build.ts's shared files, for those not in this folder) */
const SOURCES: Record<string, string> = { "heads.js": `${own}/studio/heads.js` }
const pathOf = (name: string) => SOURCES[name] ?? `${here}/${name}`
const js = new Bun.Transpiler({ loader: "js" })

export interface ReviewFile { type: string; text?: string; b64?: string }
export interface ReviewApp { version: string; modules: string[]; files: Record<string, ReviewFile> }

/** the modules guest.js needs, in the order they're found */
export function closure(entry = "guest.js"): string[] {
  const seen: string[] = []
  const walk = (name: string) => {
    if (seen.includes(name)) return
    seen.push(name)
    const src = readFileSync(pathOf(name), "utf8")
    for (const { path } of js.scanImports(src)) {
      if (path.startsWith("/") || path.startsWith("./") || path.startsWith("../"))
        walk(posix.resolve("/", posix.dirname(name), path).slice(1))
    }
  }
  walk(entry)
  return seen
}

/** served beside what guest.js imports, though the review doesn't load them itself: tokens.js (the new-project form's
 *  row of optional questions, on ui.js and sheet.js) was named in the review link's plan with the review's files */
const ALSO = ["tokens.js"]
/** every module a link serves: guest.js's, then ALSO's and what they import */
export const moduleSet = () => [...new Set([closure(), ...ALSO.map((m) => closure(m))].flat())]

/** what raea cloud's app makes its own link page from (next/src/guest.tsx). The version is made from these and not from the
 *  bundle, so a check that the generated file is current needs no install and no build */
const nextSources = () => ["next/build.ts", "next/bun.lock", "brief-questions.js", "deliver.js", "source-draft.js", ...[...new Bun.Glob("next/src/**/*").scanSync(here)].sort()]
/** the same review with raea cloud's app beside it: next/guest.js and its styles, built here */
export async function withNext(app: ReviewApp): Promise<ReviewApp> {
  if (!existsSync(`${here}/next/node_modules`)) await $`bun install --frozen-lockfile`.cwd(`${here}/next`).quiet()
  await $`bun next/build.ts`.cwd(here).quiet()
  const text = (f: string, type: string): ReviewFile => ({ type: `${type}; charset=utf-8`, text: readFileSync(`${here}/vendor/next/${f}`, "utf8") })
  return { ...app, files: { ...app.files, "next/guest.js": text("guest.js", "text/javascript"), "next/app.css": text("app.css", "text/css") } }
}

export function buildReviewApp(): ReviewApp {
  const files: Record<string, ReviewFile> = {}
  const modules = moduleSet()
  for (const m of modules) files[m] = { type: "text/javascript; charset=utf-8", text: readFileSync(pathOf(m), "utf8") }
  // the dashboard's own styles: what index.html carries inline, then the review's, each with its dark twin
  const page = readFileSync(`${here}/index.html`, "utf8")
  const a = page.indexOf("<style>") + "<style>".length, b = page.indexOf("</style>", a)
  files["app.css"] = { type: "text/css; charset=utf-8", text: darken(page.slice(a, b)) }
  files["review.css"] = { type: "text/css; charset=utf-8", text: darken(readFileSync(`${here}/review.css`, "utf8")) }
  // the work while it happens (working.js), on a link that shows it: served as the dashboard serves it (index.html)
  files["working.css"] = { type: "text/css; charset=utf-8", text: readFileSync(`${here}/working.css`, "utf8") }
  files["fonts/fonts.css"] = { type: "text/css; charset=utf-8", text: readFileSync(`${own}/fonts/fonts.css`, "utf8") }
  for (const f of ["geist.woff2", "geist-mono.woff2"]) files[`fonts/${f}`] = { type: "font/woff2", b64: readFileSync(`${own}/fonts/${f}`).toString("base64") }
  const h = createHash("sha256")
  for (const [k, v] of Object.entries(files)) h.update(`${k}\0${v.text ?? v.b64}\0`)
  for (const f of nextSources()) h.update(`${f}\0${readFileSync(`${here}/${f}`, "utf8")}\0`)
  return { version: h.digest("hex").slice(0, 12), modules, files }
}

export function generated(app: ReviewApp): string {
  return `// Generated by raea's apps/dashboard/guest-build.ts from the dashboard's review and what it imports: don't edit it, run
// that file as its head says (test/review-guest.test.ts says when it's behind its sources).
export const REVIEW_APP: { version: string; modules: string[]; files: Record<string, { type: string; text?: string; b64?: string }> } = ${JSON.stringify(app)}
`
}

if (import.meta.main) {
  const to = process.argv[2]
  if (!to) { console.error("usage: bun guest-build.ts OUT.ts   (the Worker's: src/harness/review-app.gen.ts)"); process.exit(2) }
  const app = await withNext(buildReviewApp())
  writeFileSync(to, generated(app))
  const bytes = Object.values(app.files).reduce((n, f) => n + (f.text?.length ?? f.b64!.length), 0)
  console.log(`review app ${app.version}: ${app.modules.length} modules, ${Object.keys(app.files).length} files, ${Math.round(bytes / 1024)} KB -> ${to}`)
}
