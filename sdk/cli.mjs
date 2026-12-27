#!/usr/bin/env node
import { build } from "esbuild";
import { transform } from "@solidjs/compiler";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const HELP = `raea render FILE.tsx OUT.mp4               a film to a video
raea render FILE.tsx OUT.png --at FRAME     one frame of it
raea render GAME.tsx OUT.mp4 --input KEYS   a game, as it was played
raea play FILE.tsx [--record KEYS]          a film or a game in a window`;
const { values: v, positionals: [command, file, out] } = parseArgs({ allowPositionals: true, options: { at: { type: "string", default: "0" }, input: { type: "string" }, record: { type: "string" }, hidden: { type: "boolean" }, prints: { type: "string" } } });
if (!file || !(command === "play" || (command === "render" && out))) { console.error(HELP); process.exit(2); }

const sdk = dirname(fileURLToPath(import.meta.url)), three = (name) => join(sdk, "../node_modules/three/build", name), dir = mkdtempSync(join(tmpdir(), "raea-")), sounds = [], models = [];
const played = v.input && JSON.parse(readFileSync(v.input, "utf8")), said = (o) => JSON.stringify(o), path = (p) => p && resolve(p);
const run = command === "play" ? `import { play } from "./play"; console.log(await play(film, { ...${said({ record: path(v.record), played, hidden: v.hidden, prints: path(v.prints) })}, sounds: globalThis.raea.sounds, models: globalThis.raea.models }));`
  : `import { write } from "./render"; console.log(await write(film, ${said(path(out))}, ${+v.at}, ${said(played)}, ${said(path(v.prints))}, globalThis.raea.models));`;
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
await build({
  stdin: { contents: `import film from ${said(resolve(file))}; ${run} process.exit(0);`, resolveDir: sdk },
  bundle: true, platform: "node", format: "esm", outfile: join(dir, "film.mjs"), conditions: ["browser"], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error", nodePaths: [join(sdk, "../node_modules")],
  banner: { js: 'import{createRequire as __r}from"node:module";const require=__r(import.meta.url);' },
  plugins: [{ name: "raea", setup(b) {
    b.onResolve({ filter: /^raea$/ }, () => ({ path: join(sdk, "index.tsx") }));
    b.onResolve({ filter: /^standardized-audio-context$/ }, () => ({ path: join(sdk, "tone-host.ts") }));
    b.onResolve({ filter: /^three(\/webgpu|\/tsl)?$/ }, (a) => ({ path: three(a.path === "three/tsl" ? "three.tsl.js" : "three.webgpu.js") }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: three(a.path.replace("three/addons", "../examples/jsm")) }));
    b.onResolve({ filter: /^(@kmamal\/(gpu|sdl)|node-web-audio-api|@takumi-rs\/core)$/ }, (a) => { const url = import.meta.resolve(a.path); return { path: a.kind === "require-call" ? fileURLToPath(url) : url, external: true }; });
    b.onResolve({ filter: /\.(mp4|mov|webm|wav|mp3|m4a|ogg|png|jpe?g|webp|svg|woff2?|ttf|otf|glb)$/i }, (a) => { const path = resolve(a.resolveDir, a.path); return existsSync(path) ? { path, namespace: "media" } : { errors: [{ text: `there's no file ${a.path}` }] }; });
    b.onLoad({ filter: /.*/, namespace: "media" }, (a) => { if (/\.(wav|mp3|m4a|ogg)$/i.test(a.path)) sounds.push(a.path); if (/\.glb$/i.test(a.path)) models.push(a.path); return { contents: `export default ${said(a.path)}` }; });
    b.onLoad({ filter: /\.tsx$/ }, (a) => ({ contents: transform(readFileSync(a.path, "utf8"), { filename: a.path, generate: "universal", moduleName: join(sdk, "scene.ts") }).code, loader: "ts" }));
  } }],
}).catch(() => process.exit(1));
setInterval(() => {}, 1e3); // work on other threads doesn't keep Node running
globalThis.raea = { sounds, models };
await import(pathToFileURL(join(dir, "film.mjs")).href);
