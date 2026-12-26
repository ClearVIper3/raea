// The agent's surface can't drift: what `raea help` lists, what the shell handles, and every `raea <command>` the
// agent's context mentions (the skills and their craft guides, AGENTS.md) must agree.
// One source per fact: the native `raea help` (apps/cli/src/cli.rs, every verb from its own usage) is the list, so a
// prompt naming a command it doesn't list fails here.
import { describe, expect, test } from "bun:test";
import { spawnSync } from "child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { PROMPTS } from "../../../zoo/prompts";

const here = join(import.meta.dir, "..");
const raea = join(here, "../..");
// the native raea the scripts are handed (src/native.ts calls it for `raea media ...`): RAEA_BIN, else the one on PATH
const bin = process.env.RAEA_BIN ?? "raea";
const missing = spawnSync(bin, ["--version"]).status !== 0;
const cli = readFileSync(join(here, "src/index.ts"), "utf8");
// the notes raea writes into a project for its agent (zoo/prompts/init.md), every variant
const notes = Object.entries(PROMPTS).filter(([k]) => k.startsWith("init.")).map(([, v]) => v.text).join("\n");

/** the one list of commands: the committed `raea help` (apps/cli/src/tests.rs fails when it isn't what the binary prints) */
const help = readFileSync(join(raea, "skills/raea/reference/cli.md"), "utf8");
/** the commands it lists: each `raea NAME` (and the `| NAME` forms: add | remove | install) */
const listed = new Set([...help.matchAll(/raea ([a-z][\w-]*)/g), ...help.matchAll(/\| ([a-z][\w-]*) /g)].map((m) => m[1]).concat("help"));
/** the verbs the native raea hands to this shell (apps/cli verbs.rs SHELL), and the cases the shell's handler has */
const shellVerbs = JSON.parse(/const SHELL: &\[&str\] = &(\[[^\]]*\]);/.exec(readFileSync(join(raea, "apps/cli/src/verbs.rs"), "utf8"))![1]) as string[];
const handled = new Set([...cli.matchAll(/case "(\w+)":/g)].map((m) => m[1]).filter((c) => c !== "--help" && c !== "help"));

/** the hand-written text under dir: a skill's reference/ is the help itself, written by tools/skills.sh gen, and skills/'s
 * _template is a skill's placeholder text */
function files(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (lstatSync(p).isDirectory()) f !== "reference" && !f.startsWith("_") && files(p, out);
    else if (f.endsWith(".md")) out.push(p);
  }
  return out;
}

describe("raea's surface", () => {
  test("the native raea hands the shell the verbs it handles, and lists them", () => {
    expect(listed.size).toBeGreaterThan(20);
    expect([...handled].filter((c) => !shellVerbs.includes(c) && c !== "add")).toEqual([]);
    expect(shellVerbs.filter((c) => !handled.has(c) || !(listed.has(c) || help.includes(`raea make ${c}`)))).toEqual([]);
  });

  test.skipIf(missing)("an argument a verb doesn't take is refused and named, before any work", () => {
    // zsh's quoted "--frame 20" is one word: dropped, it rendered every frame
    const r = spawnSync(bin, ["render", "x.tsx", "-o", "x.png", "--frame 20"], { encoding: "utf8" });
    expect(r.status).not.toBe(0);
    expect(r.stderr + r.stdout).toContain(`raea render doesn't take "--frame 20"`);
    expect(r.stderr + r.stdout).toContain("usage: raea render EDIT.tsx");
  });

  test("every `raea <command>` in the agent's context exists", () => {
    const sources = [...files(join(raea, "skills")), ...(existsSync(join(raea, "sdk/skills")) ? files(join(raea, "sdk/skills")) : []), "AGENTS.md (zoo/prompts/init.md)"];
    const bad: string[] = [];
    for (const src of sources) {
      const text = src.startsWith("AGENTS.md") ? notes : readFileSync(src, "utf8");
      for (const m of text.matchAll(/`raea ([a-z][\w-]*)/g)) if (!listed.has(m[1])) bad.push(`${src.replace(raea + "/", "")}: raea ${m[1]}`);
      // render's --at takes frame numbers (cut's and frame's take seconds)
      for (const m of text.matchAll(/raea render [^\n`]*?--at ([^\s`\\]+)/g)) if (!/^(\d+|[A-Z]+)(,(\d+|[A-Z]+))*$/.test(m[1])) bad.push(`${src.replace(raea + "/", "")}: raea render --at ${m[1]} (frame numbers)`);
    }
    expect(bad).toEqual([]);
  });

  test("every guide the agent's context names, `raea guide NAME` (or craft) finds", () => {
    // the native guide()'s rule (apps/cli/src/guide.rs): coverage, its aliases, then craft/, craft/modes/, craft/verbs/,
    // motion/ and the skill itself, where bevy/ is its 3d/ folder; a worked file (.ts, .tsx) from sdk/check/examples
    const skill = join(raea, "skills/raea");
    const alias: Record<string, string> = { craft: "floor", router: "ROUTER" };
    const found = (n: string) =>
      /\.tsx?$/.test(n) ? existsSync(join(raea, "sdk/check/examples", n)) :
      n === "coverage" ? existsSync(join(raea, "docs/sdk-coverage.md")) :
      [...["craft/", "craft/modes/", "craft/verbs/", "motion/"].map((d) => `${d}${alias[n] ?? n}`), n.replace(/^bevy\//, "3d/")].some((f) => existsSync(join(skill, `${f}.md`)));
    const host = join(raea, "apps/app/host");
    const sources = [
      ...files(join(raea, "skills")), ...(existsSync(join(raea, "sdk/skills")) ? files(join(raea, "sdk/skills")) : []),
      ...readdirSync(host).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).map((f) => join(host, f)),
      "AGENTS.md (zoo/prompts/init.md)",
      "raea help",
    ];
    const bad: string[] = [];
    for (const src of sources) {
      const text = src.startsWith("AGENTS.md") ? notes : src.startsWith("raea help") ? help : readFileSync(src, "utf8");
      const named = [...text.matchAll(/raea guide ([a-z0-9][\w/-]*(?:\.tsx?\b)?)/g), ...text.matchAll(/\["guide", "([\w/.-]+)"/g)].map((m) => m[1]);
      for (const n of named) if (!/[A-Z]/.test(n) && !found(n)) bad.push(`${src.replace(raea + "/", "")}: ${n}`);
    }
    expect(bad).toEqual([]);
  });

  test("the verbs the native raea runs (src/native.ts) answer", () => {
    const dir = mkdtempSync(join(tmpdir(), "raea-init-"));
    const run = (...a: string[]) => spawnSync("bun", [join(here, "src/native.ts"), bin, ...a], { cwd: dir, encoding: "utf8" });
    try {
      expect(run("init").stdout).toContain("made edit.tsx, cuts.ts, styles.gen.ts, AGENTS.md");
      expect(["edit.tsx", "cuts.ts", "styles.gen.ts", "AGENTS.md", "components"].filter((f) => !existsSync(join(dir, f)))).toEqual([]);
      expect(run("init").stdout).toContain("nothing to make");
      expect(run("component", "add", "face-frame").stdout).toContain(`import FaceFrame from "./components/face-frame"`);
      expect(readFileSync(join(dir, "components/face-frame.tsx"), "utf8")).toContain("export default");
      expect(run("component", "add", "face-frame").stdout).toContain("already here");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // by feature (S5a): space.json, package.json, assets/, src/ with main.tsx, a feature, shots/; never components/
    const feat = mkdtempSync(join(tmpdir(), "raea-init-feature-"));
    const go = (...a: string[]) => spawnSync("bun", [join(here, "src/native.ts"), bin, ...a], { cwd: feat, encoding: "utf8" });
    try {
      expect(go("init", "--layout", "feature").stdout).toContain("made space.json, package.json, src/main.tsx");
      expect(["space.json", "package.json", "assets", "src/main.tsx", "src/title.tsx", "src/shots/opening.tsx", "src/screens", "src/ui", "AGENTS.md"].filter((f) => !existsSync(join(feat, f)))).toEqual([]);
      expect(existsSync(join(feat, "components"))).toBe(false);
      expect(go("init", "--layout", "feature").stdout).toContain("nothing to make");
      expect(go("init", "--layout", "other").status).toBe(2);
    } finally {
      rmSync(feat, { recursive: true, force: true });
    }
  });

  test.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)("raea cut refuses a take with no sound to check its words against", () => {
    const dir = mkdtempSync(join(tmpdir(), "raea-cut-"));
    try {
      mkdirSync(join(dir, "media"));
      spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=160x120:r=30:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", join(dir, "media/take01.mp4")]);
      writeFileSync(join(dir, "media/take01.words.json"), JSON.stringify([{ text: "Hello", start_ms: 200, end_ms: 600 }, { text: "there.", start_ms: 650, end_ms: 1000 }]));
      const r = spawnSync("bun", [join(here, "src/native.ts"), bin, "cut", "take01", "hello there"], { cwd: dir, encoding: "utf8" });
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain('Cannot verify "Hello there."');
      expect(existsSync(join(dir, "cuts.json"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // a made-up brand's site on localhost: raea brand reads its HTML and CSS itself (scrape.ts), no API or network
  const SITE = {
    "/": `<!doctype html><html lang="en"><head><title>Acme | Made up</title><meta name="description" content="Acme makes things up.">
<link rel="stylesheet" href="/site.css"><link rel="icon" type="image/svg+xml" href="/icon.svg"></head><body>
<header><a class="logo" href="/"><svg viewBox="0 0 120 40"><rect width="120" height="40"/></svg></a></header>
<main><h1>Acme makes it up</h1><p>${"Every word here is made up for a test, and there are enough of them to read as a real page. ".repeat(8)}</p>
<a class="btn btn-primary" href="/start">Start free</a></main></body></html>`,
    "/site.css": `@import url("https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&display=swap");
:root { --brand: #c3f53c; --background: #0b0b0f; --foreground: #f5f5f5; --font-body: "Proxima Nova", sans-serif; --radius: 16px; }
@media (prefers-color-scheme: dark) { :root { --foreground: #ff00ff; } }
body { background: var(--background); color: var(--foreground); font-family: var(--font-body); font-size: 1rem; line-height: 1.5; }
h1 { font-family: "Space Grotesk", sans-serif; font-size: clamp(2rem, 5vw, 3.5rem); font-weight: 700; letter-spacing: -0.02em; }
h2 { font-family: "Space Grotesk", sans-serif; font-size: 2rem; font-weight: 700; }
.btn-primary { background-color: var(--brand); color: #0b0b0f; border-radius: 999px; padding: 12px 24px; font-weight: 600; }
.btn-primary:hover { background-color: #ffffff; }
.card { border-radius: var(--radius); background: #16161d; }
${Array.from({ length: 40 }, (_, i) => `.u${i} { margin: ${i}px; }`).join("\n")}`,
    "/icon.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle r="16" cx="16" cy="16" fill="#c3f53c"/></svg>`,
    // a page its script draws: nothing for a plain fetch to read
    "/app": `<!doctype html><html><head><title>Acme App</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>`,
  } as Record<string, string>;
  const brandRun = async (url: string) => {
    const dir = mkdtempSync(join(tmpdir(), "raea-brand-"));
    const p = Bun.spawn(["bun", join(here, "src/native.ts"), bin, "brand", url], { cwd: dir, stdout: "pipe", stderr: "pipe" });
    const [out, err] = [await new Response(p.stdout).text(), await new Response(p.stderr).text()];
    return { dir, out, err, code: await p.exited };
  };

  test("raea brand reads the kit from the brand's own site", async () => {
    const server = Bun.serve({ port: 0, fetch: (req) => (SITE[new URL(req.url).pathname] !== undefined ? new Response(SITE[new URL(req.url).pathname], { headers: { "content-type": new URL(req.url).pathname.endsWith(".css") ? "text/css" : new URL(req.url).pathname.endsWith(".svg") ? "image/svg+xml" : "text/html" } }) : new Response("no", { status: 404 })) });
    const { dir, out, err, code } = await brandRun(`http://localhost:${server.port}/`);
    try {
      expect([code, err]).toEqual([0, ""]);
      expect(out).toContain("Acme (localhost)");
      expect(out).not.toContain("WARNING");
      const kit = JSON.parse(readFileSync(join(dir, "brand/brand.json"), "utf8"));
      // the page's own variables by role; the dark scheme's @media isn't the page as it is
      expect(kit.palette).toEqual({ primary: "#c3f53c", accent: "#c3f53c", surface: "#0b0b0f", text_on_surface: "#f5f5f5", text_on_accent: "#0b0b0f" });
      expect(kit.fonts).toEqual({ heading: { kit: "Space Grotesk", site: "Space Grotesk" }, body: { kit: "Montserrat", site: "Proxima Nova" } });
      expect([kit.scale.h1.size, kit.scale.h1.tracking, kit.scale.p.size, kit.button.bg, kit.button.radius, kit.radius]).toEqual([56, -0.3, 16, "#c3f53c", 999, 16]);
      expect(kit.logos.map((l: any) => [l.file, l.type, l.width, l.height])).toEqual([
        ["media/brand/localhost-logo.svg", "logo", 120, 40],
        ["media/brand/localhost-favicon.svg", "favicon", 32, 32],
      ]);
      expect(readFileSync(join(dir, kit.logos[0].file), "utf8")).toStartWith('<svg xmlns="http://www.w3.org/2000/svg"');
      // the variables apps/cli/template/theme.css maps the brand classes onto
      const css = readFileSync(join(dir, "brand/brand.css"), "utf8");
      for (const v of ["--brand-accent", "--brand-background", "--brand-text", "--brand-color-1", "--brand-font-heading", "--brand-font", "--brand-h1-size", "--brand-h2-size", "--brand-h4-size", "--brand-p-size", "--brand-radius"])
        expect(css).toContain(`${v}:`);
      expect(css).not.toContain("Proxima Nova");
      expect(readFileSync(join(dir, "BRAND.md"), "utf8")).toContain("- accent: #c3f53c (--brand-accent)");
    } finally {
      server.stop(true);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("raea brand refuses a site a fetch can't read, and says to read it in a browser", async () => {
    const server = Bun.serve({ port: 0, fetch: (req) => new Response(SITE[new URL(req.url).pathname] ?? "no", { status: SITE[new URL(req.url).pathname] ? 200 : 404 }) });
    const { dir, out, err, code } = await brandRun(`http://localhost:${server.port}/app`);
    try {
      expect(code).not.toBe(0);
      expect(out + err).toContain("open the site in your browser tool");
      const md = readFileSync(join(dir, "BRAND.md"), "utf8");
      expect(md).toContain(PROMPTS["init.brand_md.thin"].text.split("\n")[0]);
      expect(md).toContain("characters of text without JavaScript");
      expect(JSON.parse(readFileSync(join(dir, "brand/brand.json"), "utf8")).source.thin.length).toBeGreaterThan(0);
    } finally {
      server.stop(true);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // a take's jump cuts read through the ffmpeg CLI (cutplan.ts ffmpegCuts): where raea media cuts finds them
  test.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)("raea cut reads a take's jump cuts through ffmpeg, where the engine finds them", async () => {
    const { ffmpegCuts } = await import("../src/cutplan.ts");
    const dir = mkdtempSync(join(tmpdir(), "raea-ffcuts-"));
    try {
      const color = (c: string) => ["-f", "lavfi", "-i", `color=c=${c}:s=320x180:r=30:d=2`];
      spawnSync("ffmpeg", ["-v", "error", "-y", ...color("red"), ...color("blue"), ...color("green"), "-filter_complex", "[0][1][2]concat=n=3:v=1:a=0", "-c:v", "libx264", "-pix_fmt", "yuv420p", join(dir, "t.mp4")]);
      expect(ffmpegCuts(join(dir, "t.mp4"), 0.08)).toEqual([2, 4]);
      expect(ffmpegCuts(join(dir, "missing.mp4"), 0.08)).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
