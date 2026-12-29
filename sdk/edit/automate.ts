// Automations: small files that look at what's said and answer with what to take out, or what someone should look at. They run off to the side with a time
// limit, on a fixed clock and fixed chance, and answer in words and pauses, never in times of their own.
import { build } from "esbuild";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, real } from "../path.ts";
import { type Beats, beatsOf } from "./beats.ts";
import type { Person, Seen, Thing } from "./look.ts";
import { walled } from "../wall.ts";

export type Gap = {
  from: number;
  to: number;
  after: number;
  before: number;
  quiet: { from: number; to: number }[];
};
type On = { pick: number; source: number };
export type View = {
  people: (Omit<Person, "at"> & On & { from: number })[];
  things: (Thing & On)[];
  writing: (Thing & On)[];
  places: (Seen["places"][number] & On)[];
  sounds: (Seen["sounds"][number] & On)[];
  words: {
    id: number;
    text: string;
    pick: number;
    source: number;
    voice?: string;
    from: number;
    to: number;
  }[];
  gaps: Gap[] /** when its `song` option names one */;
  song?: Beats;
  shots: { pick: number; source: number; from: number; to: number }[];
};
export type Ran = { name: string; code: string; error?: string };
const HELPERS = `export const automation = (run) => run;
export const remark = (at, what) => ({ remark: typeof at === "number" ? at : at.from, what });
export const remove = (what, { leave = 0, why } = {}) => what?.pick && !("name" in what) && !("id" in what) ? { shot: what.pick, why } : what && "to" in what && !("text" in what) ? { gap: { from: what.from, to: what.to }, leave, why } : { words: [what].flat().map((w) => w.id), why };`;
const LIMIT = 5000,
  MOST = 1e6,
  own = fileURLToPath(new URL("../automations/", import.meta.url));

/** The project's own automations/NAME.ts, or else raea's. */
export const fileOf = (dir: string, name: string) =>
  [join(dir, "automations", `${name}.ts`), join(own, `${name}.ts`)].find(
    (f) => /^[\w-]+$/.test(name) && existsSync(f),
  );
export async function runAutomation(
  dir: string,
  use: { name: string; options: Record<string, unknown> },
  view: View,
): Promise<{ code: string; rows: any[]; error?: string }> {
  const file = fileOf(dir, use.name);
  if (!file) return { code: "", rows: [], error: `there's no automations/${use.name}.ts` };
  if (typeof use.options.song === "string")
    try {
      view = { ...view, song: await beatsOf(join(dir, use.options.song)) };
    } catch (e: any) {
      return { code: "", rows: [], error: e.message };
    }
  let text: string;
  try {
    text = (
      await build({
        entryPoints: [file],
        bundle: true,
        write: false,
        format: "esm",
        platform: "neutral",
        logLevel: "silent",
        plugins: [
          {
            name: "raea",
            setup(b) {
              b.onResolve({ filter: /^raea\/automation$/ }, () => ({
                path: "raea",
                namespace: "raea",
              }));
              b.onLoad({ filter: /.*/, namespace: "raea" }, () => ({ contents: HELPERS }));
              // what it's made of is its space's, or raea's own
              b.onLoad({ filter: /.*/, namespace: "file" }, ({ path }) =>
                [dirname(dir), own].some((d) => real(path).startsWith(real(d)))
                  ? undefined
                  : { errors: [{ text: `${path} is outside its space` }] },
              );
            },
          },
        ],
      })
    ).outputFiles[0].text;
  } catch (e: any) {
    return { code: "", rows: [], error: e.errors?.[0]?.text ?? e.message };
  }
  const code = createHash("sha256").update(text).digest("hex").slice(0, 16);
  // a process of its own: whatever it does with time or memory, it's stopped and nothing else is
  const main = `import { readFileSync, writeFileSync } from "node:fs"; const { text, view, options } = JSON.parse(readFileSync(0, "utf8"));
let n = 1; Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647; Date.now = () => 0; performance.now = () => 0;
for (const k in console) if (typeof console[k] === "function") console[k] = () => {}; // what it prints isn't its answer
const answer = (a) => { writeFileSync(1, JSON.stringify(a)); process.exit(0); };
try {
  const run = (await import("data:text/javascript;base64," + text)).default; if (typeof run !== "function") throw new Error("it has no default export made with automation()");
  const rows = await run(view, options); if (!Array.isArray(rows)) throw new Error("it didn't return a list"); answer({ rows });
} catch (e) { answer({ error: e?.message ?? String(e) }); }`;
  const [run, ...line] = walled([process.execPath, "--input-type=module", "-e", main], {
      change: [],
    }),
    child = spawn(run, line, { stdio: ["pipe", "pipe", "ignore"] });
  let said = "",
    error = "it stopped without an answer";
  const stop = (why: string) => {
    error = why;
    child.kill("SIGKILL");
  };
  /** How much memory everything here has, or on Windows only it. */
  const ALL: [string, string[]] =
    process.platform === "win32"
      ? ["tasklist", ["/fi", `PID eq ${child.pid}`, "/fo", "csv", "/nh"]]
      : ["ps", ["-A", "-o", "pid=,ppid=,rss="]];
  const late = setTimeout(() => stop(`it was still going after ${LIMIT / 1000} seconds`), LIMIT);
  const eating = setInterval(
    () =>
      execFile(...ALL, (_, all) => {
        if (process.platform === "win32") {
          // "bun.exe","4711","Console","1","51,204 K"
          const [, kb = ""] = /"([\d.,\s]+) K"/.exec(all) ?? [];
          if (+kb.replace(/\D/g, "") > MOST) stop("it used too much memory");
          return;
        }
        // behind a wall it's the wall's child, or that one's
        const mine = new Set([child.pid]);
        let kb = 0;
        for (const [pid, of, size] of `${all}`
          .trim()
          .split("\n")
          .map((l) => l.trim().split(/\s+/).map(Number))
          .sort((a, b) => a[0] - b[0]))
          if (mine.has(pid) || mine.has(of)) {
            mine.add(pid);
            kb += size;
          }
        if (kb > MOST) stop("it used too much memory");
      }),
    100,
  );
  child.stdout.on("data", (d) => (said += d));
  child.stdin!.on("error", () => {}); // one that's gone already has no use for it
  child.stdin!.end(
    JSON.stringify({ text: Buffer.from(text).toString("base64"), view, options: use.options }),
  );
  await once(child, "close");
  clearTimeout(late);
  clearInterval(eating);
  return { code, rows: [], ...(said ? JSON.parse(said) : { error }) };
}
