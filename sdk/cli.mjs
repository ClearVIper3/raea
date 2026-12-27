#!/usr/bin/env node
// raea render FILE.tsx OUT.mp4 | OUT.png [--at FRAME]
import { build } from "esbuild";
import { transform } from "@solidjs/compiler";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const sdk = dirname(fileURLToPath(import.meta.url)), [command, file, out, , at = "0"] = process.argv.slice(2);
if (command !== "render" || !file || !out) { console.error("raea render FILE.tsx OUT.mp4 | OUT.png [--at FRAME]"); process.exit(2); }
process.env.RAEA_HOST ??= join(sdk, "../host/raea-host.node");
const three = (name) => join(sdk, "../node_modules/three/build", name), dir = mkdtempSync(join(tmpdir(), "raea-"));
const media = /\.(mp4|mov|webm|wav|mp3|m4a|png|jpe?g|svg|woff2?|ttf|otf|glb)$/i;
await build({
  stdin: { contents: `import film from ${JSON.stringify(resolve(file))}; import { write } from ${JSON.stringify(join(sdk, "render.ts"))}; console.log(await write(film, ${JSON.stringify(resolve(out))}, ${+at})); process.exit(0);`, resolveDir: sdk },
  bundle: true, platform: "node", format: "esm", outfile: join(dir, "film.mjs"), conditions: ["browser"], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error", nodePaths: [join(sdk, "../node_modules")],
  banner: { js: 'import{createRequire as __r}from"node:module";const require=__r(import.meta.url);' },
  plugins: [{ name: "raea", setup(b) {
    b.onResolve({ filter: /^raea$/ }, () => ({ path: join(sdk, "index.tsx") }));
    b.onResolve({ filter: /^three(\/webgpu|\/tsl)?$/ }, (a) => ({ path: three(a.path === "three/tsl" ? "three.tsl.js" : "three.webgpu.js") }));
    b.onResolve({ filter: /^(webgpu|node-web-audio-api)$/ }, (a) => ({ path: pathToFileURL(b.initialOptions.nodePaths[0] + "/" + a.path + (a.path === "webgpu" ? "/index.js" : "/index.js")).href, external: true }));
    b.onResolve({ filter: media }, (a) => { const path = resolve(a.resolveDir, a.path); return existsSync(path) ? { path, namespace: "media" } : { errors: [{ text: `there's no file ${a.path}` }] }; });
    b.onLoad({ filter: /.*/, namespace: "media" }, (a) => ({ contents: `export default ${JSON.stringify(a.path)}` }));
    b.onLoad({ filter: /\.tsx$/ }, (a) => ({ contents: transform(readFileSync(a.path, "utf8"), { filename: a.path, generate: "universal", moduleName: join(sdk, "scene.ts") }).code, loader: "ts" }));
  } }],
}).catch(() => process.exit(1));
await import(pathToFileURL(join(dir, "film.mjs")).href);
