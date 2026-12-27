#!/usr/bin/env bun
import { build } from "esbuild";
import { transform } from "@solidjs/compiler";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  command as onProject,
  clock,
  COMMANDS,
  factorsOf,
  loaded,
  moment,
} from "./edit/commands.ts";
import { beatsOf } from "./edit/beats.ts";
import { find, named, open, Refused } from "./edit/project.ts";
import { rendered } from "./edit/review.ts";

const OPTIONS = {
  at: { type: "string" },
  input: { type: "string" },
  record: { type: "string" },
  hidden: { type: "boolean" },
  prints: { type: "string" },
  words: { type: "string" },
  after: { type: "string" },
  in: { type: "string" },
  set: { type: "string", multiple: true },
  why: { type: "string" },
  note: { type: "string" },
  person: { type: "string" },
  over: { type: "string" },
  early: { type: "string" },
  late: { type: "string" },
  seen: { type: "boolean" },
  on: { type: "string" },
  box: { type: "string" },
  like: { type: "string" },
  all: { type: "boolean" },
};
const HELP = `raea render SCENE.tsx OUT.mp4            a film to a video
raea render SCENE.tsx OUT.mp4 --all      every video there is: each name's values with each of the others', in each of the film's sizes
raea render SCENE.tsx OUT.png --at TIME  one moment of it, as 0:14.5
raea render GAME.tsx OUT.mp4 --input KEYS  a game, as it was played
raea play SCENE.tsx [--record KEYS]      a film or a game in a window

On the project in this folder (raea.db):
${Object.values(COMMANDS)
  .map((c) => `raea ${c}`)
  .join("\n")}

Where there are several videos, --in opening=price,size=1080x1080 says which.
raea help scene shows a scene with everything in it, and raea help use how to write an automation.
Any edit takes --why TEXT, --note N (the note it's for) and --person NAME (whose it is; an agent's otherwise).`;
const say = console.error;
console.error = (...a) => /REACTIVITY_HALTED/.test(`${a[0]}`) || say(...a); // what stopped the scene is said once, below
const fail = (m) => {
  console.error(m);
  process.exit(1);
};
process.removeAllListeners("warning").on("warning", (w) => {
  if (w.name !== "ExperimentalWarning") console.error(`${w.name}: ${w.message}`);
});
let given;
try {
  given = parseArgs({ allowPositionals: true, options: OPTIONS });
} catch (e) {
  fail(e.message.split(". ")[0]);
}
const {
    values: v,
    positionals: [command, ...args],
  } = given,
  [file, out] = args;
if (!command || command === "help") {
  const show = (...f) =>
      f
        .map((n) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), n), "utf8"))
        .join("\n"),
    [on] = args;
  console.log(
    on === "scene"
      ? show("help/scene.tsx")
      : on === "use" || on === "automations"
        ? `raea ${COMMANDS.use}\n\nOne of your own is automations/NAME.ts in the project. What it can use, and raea's own:\n\n${show("automation.d.ts", "automations/pauses.ts", "automations/fillers.ts", "automations/repeats.ts", "automations/beats.ts")}`
        : COMMANDS[on]
          ? `raea ${COMMANDS[on]}`
          : HELP,
  );
  process.exit(0);
}
if (!["render", "play"].includes(command) && !COMMANDS[command])
  fail(`there's no command ${command}\n\n${HELP}`);

const sdk = dirname(fileURLToPath(import.meta.url)),
  three = (name) => join(sdk, "../node_modules/three/build", name),
  dir = mkdtempSync(join(tmpdir(), "raea-")),
  sounds = [],
  models = [];
const said = (o) => JSON.stringify(o),
  path = (p) => p && resolve(p);
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
/** Bundles a scene with what's to be done with it, and says which files it's made of. */
const made = async (scene, run) => {
  if (!existsSync(scene)) fail(`there's no file ${scene}`);
  const { metafile } = await build({
    stdin: { contents: `import film from ${said(resolve(scene))}; ${run}`, resolveDir: sdk },
    metafile: true,
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: join(dir, "film.mjs"),
    conditions: ["browser"],
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "error",
    nodePaths: [join(sdk, "../node_modules")],
    banner: {
      js: 'import{createRequire as __r}from"node:module";const require=__r(import.meta.url);',
    },
    plugins: [
      {
        name: "raea",
        setup(b) {
          b.onResolve({ filter: /^raea$/ }, () => ({ path: join(sdk, "index.tsx") }));
          b.onResolve({ filter: /^standardized-audio-context$/ }, () => ({
            path: join(sdk, "tone-host.ts"),
          }));
          b.onResolve({ filter: /^three(\/webgpu|\/tsl)?$/ }, (a) => ({
            path: three(a.path === "three/tsl" ? "three.tsl.js" : "three.webgpu.js"),
          }));
          b.onResolve({ filter: /^three\/addons\// }, (a) => ({
            path: three(a.path.replace("three/addons", "../examples/jsm")),
          }));
          b.onResolve(
            { filter: /^(@kmamal\/(gpu|sdl)|node-web-audio-api|@takumi-rs\/core)$/ },
            (a) => {
              const url = import.meta.resolve(a.path);
              return { path: a.kind === "require-call" ? fileURLToPath(url) : url, external: true };
            },
          );
          b.onResolve(
            {
              filter:
                /\.(mp4|mov|webm|wav|mp3|m4a|ogg|png|jpe?g|webp|svg|woff2?|ttf|otf|glb|cube)$/i,
            },
            (a) => {
              const path = resolve(a.resolveDir, a.path);
              return existsSync(path)
                ? { path, namespace: "media" }
                : { errors: [{ text: `there's no file ${a.path}` }] };
            },
          );
          b.onLoad({ filter: /.*/, namespace: "media" }, (a) => {
            if (/\.(wav|mp3|m4a|ogg)$/i.test(a.path)) sounds.push(a.path);
            if (/\.glb$/i.test(a.path)) models.push(a.path);
            return { contents: `export default ${said(a.path)}` };
          });
          b.onLoad({ filter: /\.tsx$/ }, (a) => ({
            contents: transform(readFileSync(a.path, "utf8"), {
              filename: a.path,
              generate: "universal",
              moduleName: join(sdk, "scene.ts"),
            }).code,
            loader: "ts",
          }));
        },
      },
    ],
  }).catch(() => process.exit(1));
  return Object.keys(metafile.inputs)
    .filter(
      (f) =>
        existsSync(f) &&
        !resolve(f).startsWith(dirname(sdk) + "/sdk") &&
        !f.includes("node_modules/"),
    )
    .map((f) => resolve(f));
};

/** The one video these factors mean: the first of them. */
const which = (p, want) => ({ ...p.videos(want)[0], ...(want.size && { size: want.size }) });

try {
  if (COMMANDS[command]) {
    if (command !== "check") console.log(await onProject(command, args, v));
    else {
      const db = find(file ? dirname(resolve(file)) : process.cwd()),
        p = db && open(db),
        want = factorsOf(v.in),
        found = p ? await p.check(want) : [];
      if (file) {
        await made(file, 'import { tried } from "./render"; export default await tried(film);');
        if (p)
          globalThis.raea = { beats: beatsOf, project: loaded(p, which(p, want)), sounds, models };
        found.push(...(await import(pathToFileURL(join(dir, "film.mjs")).href)).default);
      }
      if (!p && !file) fail("there's no project here: raea add FILE starts one");
      for (const f of found.sort((a, b) =>
        a.level > b.level ? 1 : a.level < b.level ? -1 : (a.at ?? 0) - (b.at ?? 0),
      ))
        console.log(`${f.level.padEnd(7)} ${f.at === undefined ? "" : `${clock(f.at)} `}${f.what}`);
      const bad = found.filter((f) => f.level === "broken").length;
      console.log(`${bad} broken, ${found.filter((f) => f.level === "look").length} to look at`);
      process.exit(bad ? 1 : 0);
    }
    process.exit(0);
  }
} catch (e) {
  fail(e instanceof Refused || e.name === "Lost" ? e.message : (e.stack ?? e));
}
if (!file || (command === "render" && !out)) {
  console.error(HELP);
  process.exit(2);
}
let at = 0,
  want;
try {
  want = factorsOf(v.in);
  at =
    v.at === undefined
      ? 0
      : /^f\d+$/.test(v.at)
        ? { frame: +v.at.slice(1) }
        : { seconds: moment(v.at) / 48000 };
} catch (e) {
  fail(e.message);
}
const played = v.input && JSON.parse(readFileSync(v.input, "utf8")),
  db = find(dirname(resolve(file)));
const files = await made(
  file,
  command === "play"
    ? `import { play } from "./play"; console.log(await play(film, { ...${said({ record: path(v.record), played, hidden: v.hidden, prints: path(v.prints) })}, sounds: globalThis.raea.sounds, models: globalThis.raea.models })); process.exit(0);`
    : `import { write } from "./render"; const { all, done, models } = globalThis.raea; if (!(await all?.(film))) { console.log(await write(film, ${said(path(out))}, ${said(at)}, ${said(played)}, ${said(path(v.prints))}, models)); await done?.(film); } process.exit(0);`,
);
setInterval(() => {}, 1e3); // work on other threads doesn't keep Node running
/** Renders each video on its own, three at a time, named for what it is. True when that was asked for. */
const all = (p) => async (film) => {
  if (!v.all) return false;
  const each = (p?.videos(want) ?? [{}]).flatMap((f) =>
    want.size || !film.sizes
      ? [{ ...f, ...(want.size && { size: want.size }) }]
      : film.sizes.map((size) => ({ ...f, size })),
  );
  const next = async () => {
    for (let f; (f = each.shift()); ) {
      const to = out.replace(
        /(\.\w+)$/,
        `${Object.values(f)
          .map((x) => `-${x.replace(/[^\p{L}\p{N}]+/gu, "-")}`)
          .join("")}$1`,
      );
      const [status] = await once(
        spawn(
          process.execPath,
          [
            fileURLToPath(import.meta.url),
            "render",
            file,
            to,
            ...(named(f) ? ["--in", named(f)] : []),
          ],
          { stdio: "inherit" },
        ),
        "close",
      );
      if (status) process.exit(status);
    }
  };
  await Promise.all([next(), next(), next()]);
  return true;
};
try {
  const p = db && open(db),
    wrong = p ? (await p.check(want)).filter((f) => f.level === "broken") : [];
  if (wrong.length) throw new Refused(`not rendered:\n${wrong.map((f) => f.what).join("\n")}`);
  const factors = p ? which(p, want) : want,
    head = p?.head(),
    project = p && loaded(p, factors);
  const done = async (film) => {
    if (named(factors)) console.log(`the video is ${named(factors)}`);
    if (!p || !film.frames || !/\.(mp4|mov)$/.test(out)) return;
    p.still = false;
    console.log(
      `r${await rendered(p, out, head, factors, project.cut, Math.round((film.frames * 48000) / (film.fps ?? 30)), p.kept(files))}`,
    );
  };
  globalThis.raea = { beats: beatsOf, sounds, models, project, factors, all: all(p), done };
  await import(pathToFileURL(join(dir, "film.mjs")).href);
} catch (e) {
  fail(e instanceof Refused || e.name === "Lost" ? e.message : (e.stack ?? e));
}
