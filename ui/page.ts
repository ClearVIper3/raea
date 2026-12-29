// The page as a browser gets it. It's made when raea serve starts and when a file of it changes, so there's no build to run.
import { statSync } from "node:fs";
import { join } from "../sdk/path.ts";
import { transform } from "@solidjs/compiler";

const here = import.meta.dir;
/** Whose players a post is shown in: posts.tsx. */
const EMBEDS = ["tiktok", "youtube-nocookie", "instagram"].map((w) => `https://www.${w}.com`);
/** All there is to ask for. */
export const PAGE = ["", "app.js", "app.css", "geist.woff2"];
let made: Promise<string> | undefined,
  from = 0;
async function script() {
  const { outputs } = await Bun.build({
    entrypoints: [join(here, "main.tsx")],
    target: "browser",
    minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "solid",
        setup: (b) => {
          b.onLoad({ filter: /[\\/]ui[\\/].*\.tsx$/ }, async ({ path }) => ({
            contents: transform(await Bun.file(path).text(), { filename: path }).code,
            loader: "ts",
          }));
        },
      },
    ],
  });
  return outputs[0].text();
}
/** When any of it last changed. */
const newest = () =>
  Math.max(
    ...[...new Bun.Glob("*.{ts,tsx,js,css}").scanSync(here)].map(
      (f) => statSync(join(here, f)).mtimeMs,
    ),
  );
export async function page(what: string): Promise<Response> {
  // the page asks for the rest by when it changed, so nobody's browser, and nothing on the way to it, holds on to an old one
  if (!what)
    return new Response(
      (await Bun.file(join(here, "index.html")).text()).replace(
        /app\.(?:js|css)/g,
        (f) => `${f}?${Math.round(newest())}`,
      ),
      {
        headers: {
          "content-type": "text/html;charset=utf-8",
          "cache-control": "no-cache",
          // what runs in a frame here can't take the frame anywhere else, with something in the address
          "content-security-policy": `frame-src 'self' ${EMBEDS.join(" ")}`,
        },
      },
    );
  if (what !== "app.js")
    return new Response(Bun.file(join(here, what)), { headers: { "cache-control": "no-cache" } });
  const now = newest();
  if (now > from) {
    from = now;
    made = script();
  }
  return new Response(await made, {
    headers: { "content-type": "text/javascript", "cache-control": "no-cache" },
  });
}
