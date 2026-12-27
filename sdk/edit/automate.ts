// Automations: small files that look at what's said and answer with what to take out, or what someone should look at. They run off to the side with a time
// limit, on a fixed clock and fixed chance, and answer in words and pauses, never in times of their own.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { type Beats, beatsOf } from "./beats.ts";
import type { Person, Seen, Thing } from "./look.ts";

export type Gap = { from: number; to: number; after: number; before: number };
type On = { pick: number; source: number };
export type View = { people: (Omit<Person, "at"> & On & { from: number })[]; things: (Thing & On)[]; writing: (Thing & On)[]; places: (Seen["places"][number] & On)[]; sounds: (Seen["sounds"][number] & On)[]; words: { id: number; text: string; pick: number; source: number; voice?: string; from: number; to: number }[]; gaps: Gap[]; /** when its `song` option names one */ song?: Beats; shots: { pick: number; source: number; from: number; to: number }[] };
export type Ran = { name: string; code: string; error?: string };
const HELPERS = `export const automation = (run) => run;
export const remark = (at, what) => ({ remark: typeof at === "number" ? at : at.from, what });
export const remove = (what, { leave = 0, why } = {}) => what && "to" in what && !("text" in what) ? { gap: { from: what.from, to: what.to }, leave, why } : { words: [what].flat().map((w) => w.id), why };`;
const LIMIT = 5000, own = fileURLToPath(new URL("../automations/", import.meta.url));

/** The project's own automations/NAME.ts, or else raea's. */
export const fileOf = (dir: string, name: string) => [join(dir, "automations", `${name}.ts`), join(own, `${name}.ts`)].find((f) => /^[\w-]+$/.test(name) && existsSync(f));
export async function runAutomation(dir: string, use: { name: string; options: Record<string, unknown> }, view: View): Promise<{ code: string; rows: any[]; error?: string }> {
  const file = fileOf(dir, use.name); if (!file) return { code: "", rows: [], error: `there's no automations/${use.name}.ts` };
  if (typeof use.options.song === "string") try { view = { ...view, song: await beatsOf(join(dir, use.options.song)) }; } catch (e: any) { return { code: "", rows: [], error: e.message }; }
  let text: string;
  try { text = (await build({ entryPoints: [file], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent", plugins: [{ name: "raea", setup(b) { b.onResolve({ filter: /^raea\/automation$/ }, () => ({ path: "raea", namespace: "raea" })); b.onLoad({ filter: /.*/, namespace: "raea" }, () => ({ contents: HELPERS })); } }] })).outputFiles[0].text; }
  catch (e: any) { return { code: "", rows: [], error: e.errors?.[0]?.text ?? e.message }; }
  const code = createHash("sha256").update(text).digest("hex").slice(0, 16);
  const main = `import { parentPort, workerData } from "node:worker_threads"; let n = 1; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; Date.now = () => 0; performance.now = () => 0;
const run = (await import("data:text/javascript;base64," + workerData.text)).default; if (typeof run !== "function") throw new Error("it has no default export made with automation()");
const rows = await run(workerData.view, workerData.options); if (!Array.isArray(rows)) throw new Error("it didn't return a list"); parentPort.postMessage(JSON.stringify(rows));`;
  return new Promise((done) => {
    const w = new Worker(new URL(`data:text/javascript,${encodeURIComponent(main)}`), { workerData: { text: Buffer.from(text).toString("base64"), view, options: use.options }, resourceLimits: { maxOldGenerationSizeMb: 512 }, stdout: true, stderr: true });
    const end = (r: { rows?: any[]; error?: string }) => { clearTimeout(late); w.terminate(); done({ code, rows: r.rows ?? [], error: r.error }); }, late = setTimeout(() => end({ error: `it was still going after ${LIMIT / 1000} seconds` }), LIMIT);
    w.on("message", (m) => end({ rows: JSON.parse(m) })).on("error", (e: any) => end({ error: e?.message ?? `${e}` })).on("exit", () => end({ error: "it stopped without an answer" }));
  });
}
