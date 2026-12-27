// The page as a browser gets it. It's made when raea serve starts and when a file of it changes, so there's no build to run.
import { statSync } from "node:fs";
import { join } from "node:path";
import { transform } from "@solidjs/compiler";

const here = import.meta.dir;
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
          b.onLoad({ filter: /\/ui\/.*\.tsx$/ }, async ({ path }) => ({
            contents: transform(await Bun.file(path).text(), { filename: path }).code,
            loader: "ts",
          }));
        },
      },
    ],
  });
  return outputs[0].text();
}
export async function page(what: string): Promise<Response> {
  if (what !== "app.js")
    return new Response(Bun.file(join(here, what || "index.html")), {
      headers: { "cache-control": "no-cache" },
    });
  const newest = Math.max(
    ...[...new Bun.Glob("*.{ts,tsx,js}").scanSync(here)].map(
      (f) => statSync(join(here, f)).mtimeMs,
    ),
  );
  if (newest > from) {
    from = newest;
    made = script();
  }
  return new Response(await made, {
    headers: { "content-type": "text/javascript", "cache-control": "no-cache" },
  });
}
