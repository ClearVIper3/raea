// A film on a page of its own: `raea page` shows it in a browser on this computer and follows every change to it, or writes the
// page as a folder, which plays wherever it's put. Both have the same addresses, so there's one page.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  watch,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { factorsOf, loaded } from "../edit/commands.ts";
import { find, open } from "../edit/project.ts";
import { encoder, ffmpeg, probe } from "../ffmpeg.ts";
import { basename, dirname, join, resolve } from "../path.ts";
import { bundle, engine } from "./build";

export type Options = {
  port?: number;
  /** which video, as raea's --in has it */
  which?: string;
  /** with or without Three.js, whatever is in it */
  flat?: boolean;
  /** its code isn't the page's own, so it's kept away from everything on the page */
  strange?: boolean;
};
/** A scene bundled with the cut it's in, if there is one. */
export async function scene(file: string, which?: string) {
  const db = find(dirname(resolve(file))),
    p = db ? open(db, dirname(resolve(file))) : undefined;
  try {
    const factors = p ? p.videos(factorsOf(which))[0] : factorsOf(which);
    return await bundle(file, { project: p && loaded(p, factors), factors });
  } finally {
    p?.close();
  }
}
/** The engine a film needs, made once. */
const engines = new Map<boolean, ReturnType<typeof engine>>();
const engineFor = (flat: boolean) =>
  engines.get(flat) ?? engines.set(flat, engine(flat)).get(flat)!;
const folderOf = (flat: boolean) => (flat ? "flat" : "whole");
/** What's sent keeps its Maps and its arrays of numbers. */
const packed = (what: unknown) =>
  JSON.stringify(what, (_, v) =>
    v instanceof Map ? { map: [...v] } : v instanceof Int8Array ? { bytes: [...v] } : v,
  );
async function site(file: string, { which, flat, strange }: Options) {
  const { bundle: film, files } = await scene(file, which),
    kind = flat ?? film.flat,
    { names } = await engineFor(kind);
  return { files, kind, film: packed({ engine: folderOf(kind), names, strange, film }) };
}
const page = async () => {
  const { outputs } = await Bun.build({
    entrypoints: [fileURLToPath(new URL("site.ts", import.meta.url))],
    target: "browser",
    minify: true,
  });
  return new Uint8Array(await outputs[0].arrayBuffer());
};

/** A file as every browser can play it, and no larger than a film shows it: H.264, with a whole picture every half second. */
async function light(from: string, to: string) {
  const { video } = /\.(mp4|mov|webm)$/i.test(from) ? await probe(from) : {};
  mkdirSync(dirname(to), { recursive: true });
  if (
    !video ||
    (video.codec === "h264" &&
      video.format === "yuv420p" &&
      Math.min(video.width, video.height) <= 1080)
  )
    return copyFileSync(from, to);
  const small = `scale='if(gt(iw,ih),-2,min(iw,1080))':'if(gt(iw,ih),min(ih,1080),-2)',format=yuv420p`,
    by = encoder().map((a) => (a === "hwupload" ? `${small},format=nv12,hwupload` : a));
  await ffmpeg([
    ...["-i", from, "-map", "0:v:0", "-map", "0:a:0?", "-fps_mode", "passthrough"],
    ...(by.includes("-vf") ? by : ["-vf", small, ...by]),
    ..."-g 15 -bf 0 -b:v 8M -maxrate 12M -bufsize 16M -c:a aac -b:a 192k -movflags +faststart -f mp4".split(
      " ",
    ),
    to,
  ]);
}
/** Writes the page, with all it needs, into a folder. */
export async function write(file: string, folder: string, options: Options = {}) {
  const { film, files, kind } = await site(file, options),
    put = (name: string, what: string | Uint8Array) => {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), what);
    };
  put("index.html", readFileSync(new URL("site.html", import.meta.url)));
  put("site.js", await page());
  for (const [name, b] of (await engineFor(kind)).files) put(`${folderOf(kind)}/${name}`, b);
  for (const [id, path] of files) await light(path, join(folder, "files", id));
  // last, so a page that's looked at meanwhile has all of the film before this one or all of this one
  put("film.json", film);
}
/** Shows it on this computer. The page takes the film again whenever its code or its cut has changed. */
export async function serve(file: string, options: Options = {}) {
  let files = new Map<string, string>();
  const script = await page(),
    // a strange film's frame is nobody to the server, so the engine's files are for anyone
    given = { "access-control-allow-origin": "*", "cache-control": "no-cache" };
  const server = Bun.serve({
    port: options.port ?? 0,
    hostname: "127.0.0.1",
    idleTimeout: 0,
    async fetch(q) {
      const path = decodeURIComponent(new URL(q.url).pathname).slice(1),
        [first, ...rest] = path.split("/");
      if (!path)
        return new Response(Bun.file(new URL("site.html", import.meta.url)), {
          headers: { "content-security-policy": "frame-src 'none'" },
        });
      if (path === "site.js")
        return new Response(script, { headers: { ...given, "content-type": "text/javascript" } });
      if (path === "film.json")
        try {
          const s = await site(file, options);
          files = new Map([...files, ...s.files]);
          return new Response(s.film, { headers: given });
        } catch (e: any) {
          return new Response(e.errors?.[0]?.message ?? e.message, { status: 422 });
        }
      if (first === "flat" || first === "whole") {
        const b = (await engineFor(first === "flat")).files.get(rest.join("/"));
        if (b)
          return new Response(b as Uint8Array<ArrayBuffer>, {
            headers: {
              ...given,
              "content-type": path.endsWith(".js") ? "text/javascript" : "application/wasm",
            },
          });
      }
      const own = first === "files" && files.get(rest.join("/"));
      if (own && existsSync(own)) {
        const all = Bun.file(own),
          range = q.headers.get("range")?.match(/^bytes=(\d+)-(\d+)$/);
        if (q.method === "HEAD")
          return new Response(null, { headers: { "x-size": `${statSync(own).size}` } });
        return range
          ? new Response(all.slice(+range[1], +range[2] + 1), { status: 206 })
          : new Response(all);
      }
      if (path === "changes") {
        let ends = () => {};
        return new Response(
          new ReadableStream({
            start(to) {
              const dir = dirname(resolve(file)),
                db = find(dir),
                told = (_: unknown, f: string | null) => {
                  if (f && /\.(tsx?|db(-wal)?)$/.test(basename(f))) to.enqueue("data: 1\n\n");
                },
                all = [
                  watch(dir, { recursive: true }, told),
                  ...(db ? [watch(dirname(db), told)] : []),
                ];
              ends = () => all.forEach((w) => w.close());
              to.enqueue(": here\n\n");
            },
            cancel: () => ends(),
          }),
          { headers: { "content-type": "text/event-stream" } },
        );
      }
      return new Response("", { status: 404 });
    },
  });
  return { url: `http://127.0.0.1:${server.port}/`, stop: () => server.stop(true) };
}
