// The player on a page of its own, to try it: bun player/try.ts SCENE.tsx [PORT]. The page takes the scene again each time its
// file or its cut changes.
import { existsSync, statSync, watch } from "node:fs";
import { find, open } from "../sdk/edit/project.ts";
import { factorsOf, loaded } from "../sdk/edit/commands.ts";
import { basename, dirname, join, resolve } from "../sdk/path.ts";
import { type Bundle, bundle, engine } from "./build";

export type Options = {
  port?: number;
  /** which video, as raea's --in has it */
  which?: string;
  /** what the scene reads from process.env, and a folder it may read files of by their whole path */
  env?: Record<string, string>;
  folder?: string;
  /** a folder with a lighter file of the same name for some */
  lighter?: string;
  memory?: number;
  /** without Three.js, for a film that has nothing for it to do */
  flat?: boolean;
};
/** A scene bundled with the cut it's in, if there is one. */
export async function scene(file: string, { which, env, memory, lighter }: Options = {}) {
  const db = find(dirname(resolve(file))),
    p = db ? open(db, dirname(resolve(file))) : undefined;
  const instead = (path: string) => {
    const light = lighter && join(lighter, basename(path));
    return light && existsSync(light) ? light : path;
  };
  try {
    const factors = p ? p.videos(factorsOf(which))[0] : factorsOf(which);
    return await bundle(file, { project: p && loaded(p, factors), factors, env, memory, instead });
  } finally {
    p?.close();
  }
}
/** What's sent keeps its Maps and its arrays of numbers. */
const packed = (b: Bundle) =>
  JSON.stringify(b, (_, v) =>
    v instanceof Map ? { map: [...v] } : v instanceof Int8Array ? { bytes: [...v] } : v,
  );

export async function serve(file: string, options: Options = {}) {
  const made = await engine(options.flat),
    page = await Bun.build({
      entrypoints: [join(import.meta.dir, "player.ts")],
      target: "browser",
      minify: true,
    }),
    // a frame like the player's is nobody to the server, so the engine's files are for anyone
    open = { "access-control-allow-origin": "*", "cache-control": "no-cache" };
  let files = new Map<string, string>(),
    current = file;
  const allowed = (id: string) =>
    files.get(id) ??
    (options.folder && resolve(id).startsWith(`${resolve(options.folder)}/`) ? id : undefined);
  const server = Bun.serve({
    port: options.port ?? 0,
    hostname: "127.0.0.1",
    async fetch(q) {
      const { pathname, searchParams } = new URL(q.url);
      if (pathname === "/")
        return new Response(PAGE(made.names), {
          headers: { "content-type": "text/html", "content-security-policy": "frame-src 'none'" },
        });
      if (pathname === "/player.js") return new Response(page.outputs[0]);
      if (pathname.startsWith("/engine/")) {
        const b = made.files.get(basename(pathname));
        return b
          ? new Response(b as Uint8Array<ArrayBuffer>, {
              headers: {
                ...open,
                "content-type": pathname.endsWith(".js") ? "text/javascript" : "application/wasm",
              },
            })
          : new Response("", { status: 404 });
      }
      if (pathname === "/bundle") {
        current = searchParams.get("scene") ?? current;
        try {
          const b = await scene(current, options);
          files = new Map([...files, ...b.files]);
          return new Response(packed(b.bundle));
        } catch (e: any) {
          return new Response(e.message, { status: 422 });
        }
      }
      if (pathname === "/file") {
        const path = allowed(searchParams.get("name") ?? "");
        if (!path || !existsSync(path)) return new Response("", { status: 404 });
        const all = Bun.file(path),
          range = q.headers.get("range")?.match(/^bytes=(\d+)-(\d+)$/);
        if (q.method === "HEAD")
          return new Response(null, { headers: { "x-size": `${statSync(path).size}` } });
        return range
          ? new Response(all.slice(+range[1], +range[2] + 1), { status: 206 })
          : new Response(all);
      }
      if (pathname === "/changes")
        return new Response(
          new ReadableStream({
            start(to) {
              const watching = watch(dirname(resolve(current)), { recursive: true }, (_, f) => {
                if (f && /\.(tsx?|db(-wal)?)$/.test(f)) to.enqueue("data: 1\n\n");
              });
              q.signal.addEventListener("abort", () => watching.close());
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        );
      return new Response("", { status: 404 });
    },
  });
  return { url: `http://127.0.0.1:${server.port}/`, made, stop: () => server.stop(true) };
}
const PAGE = (names: string[]) => `<!doctype html><meta charset="utf-8"><title>raea</title>
<style>body{margin:0;height:100vh;display:grid;grid-template-rows:1fr auto;background:#111;color:#ddd;font:14px system-ui}#at{width:100%}#film{min-height:0}footer{display:flex;gap:12px;padding:12px}</style>
<div id="film"></div><footer><button id="play">Play</button><input id="at" type="range" min="0" value="0"><output id="said"></output></footer>
<script type="module">
import { mount } from "/player.js";
const $ = (id) => document.getElementById(id), file = (name) => "/file?name=" + encodeURIComponent(name);
const heard = (window.heard = []); window.bytes = 0;
const player = (window.player = mount($("film"), {
  engine: location.origin + "/engine/", names: ${JSON.stringify(names)},
  size: async (name) => { const r = await fetch(file(name), { method: "HEAD" }); if (!r.ok) throw new Error("there's no file " + name); return +r.headers.get("x-size"); },
  read: async (name, from, to) => {
    const r = await fetch(name.startsWith("player:") ? "/engine/" + name.slice(7) : file(name), to === undefined ? {} : { headers: { range: "bytes=" + from + "-" + (to - 1) } });
    if (!r.ok) throw new Error("there's no file " + name);
    const all = await r.arrayBuffer();
    window.bytes += all.byteLength;
    return all;
  },
  told: (what, more) => { if (what === "frame") { window.firstAt ??= performance.now(); $("at").value = more.frame; } else { heard.push({ what, ...more }); if (what === "wrong") $("said").textContent = more.why; if (what === "ended") $("play").textContent = "Play"; } },
}));
window.bundle = async (scene) => { const r = await fetch("/bundle" + (scene ? "?scene=" + encodeURIComponent(scene) : "")); if (!r.ok) throw new Error(await r.text());
  return JSON.parse(await r.text(), (_, v) => Array.isArray(v?.map) ? new Map(v.map) : Array.isArray(v?.bytes) ? Int8Array.from(v.bytes) : v); };
const sized = async () => { const s = await player.state(); if (s.frames) $("at").max = s.frames - 1; };
$("play").onclick = async () => { const s = await player.state(); s.playing ? await player.pause() : await player.play(); $("play").textContent = s.playing ? "Play" : "Pause"; };
$("at").oninput = () => player.seek(+$("at").value);
if (!location.search.includes("empty")) { await player.load(await bundle()); await sized();
  new EventSource("/changes").onmessage = async () => { await player.swap(await bundle()); await sized(); }; }
window.ready = true;
</script>`;

if (import.meta.main) {
  const [file, port] = process.argv.slice(2);
  if (!file) throw new Error("bun player/try.ts SCENE.tsx [PORT]");
  console.log((await serve(file, { port: port ? +port : undefined })).url);
}
