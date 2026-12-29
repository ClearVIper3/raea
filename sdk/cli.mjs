#!/usr/bin/env bun
import { transform } from "@solidjs/compiler";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "./path.ts";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { command as onProject, COMMANDS, factorsOf, loaded, moment } from "./edit/commands.ts";
import { beatsOf } from "./edit/beats.ts";
import { find, named, open, Refused, start } from "./edit/project.ts";
import { rendered } from "./edit/review.ts";
import { SAY } from "./edit/say.ts";
import { turn } from "./turns.ts";

const OPTIONS = {
  at: { type: "string" },
  out: { type: "string", short: "o" },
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
  with: { type: "string", multiple: true },
  seconds: { type: "string" },
  shape: { type: "string" },
  size: { type: "string" },
  price: { type: "boolean" },
  on: { type: "string" },
  ink: { type: "string" },
  re: { type: "string" },
  like: { type: "string" },
  pick: { type: "string", multiple: true },
  accounts: { type: "boolean" },
  all: { type: "boolean" },
  json: { type: "boolean" },
  port: { type: "string" },
  socket: { type: "string" },
};
const HELP = `raea render SCENE.tsx OUT.mp4            a film to a video
raea render SCENE.tsx OUT.mp4 --all      every video there is: each name's values with each of the others', in each of the film's sizes
raea render SCENE.tsx OUT.png --at TIME  one moment of it, as 0:14.5
raea render GAME.tsx OUT.mp4 --input KEYS  a game, as it was played
raea play SCENE.tsx [--record KEYS]      a film or a game in a window
raea work [claude|codex|opencode]        has an agent do what the project needs: its brief, or the notes to answer
raea send                                does a step that only sends something, to where the step says
raea generate MODEL TEXT OUT.png         a picture, film, voice or music, made by a model (raea generate video lists them)
raea phone open|see|play|film|done        the workspace's own Android phone, where there's one
raea research [AGENT]                    in a space: what those it watches run, sorted by its factors
raea workflow TEXT [AGENT]               in a workspace: changes what it makes, and the steps that goes through, as you say
raea identity LINK [AGENT]               who a brand, an app or a channel is, from its site, store page or channel: identities/NAME
raea restore FOLDER [WORKSPACE] [--at T] what was kept in the bucket, as it was then
raea mcp [FOLDER]                        a workspace, for an agent outside raea: Claude Code, Codex, Cursor
raea skill [FOLDER]                      how raea is used, put where those agents look, or in a folder's own
raea serve [FOLDER] [--port 4100]        a workspace: a folder of spaces, for its page and for others to ask of

On the project this folder is in, in its space (raea.db):
${Object.values(COMMANDS)
  .map((c) => `raea ${c}`)
  .join("\n")}

Where there are several videos, --in opening=price,size=1080x1080 says which.
raea help scene shows a scene with everything in it, and raea help use how to write an automation.
Any edit takes --why TEXT, --note N (the note it's for) and --person NAME (whose it is; an agent's otherwise).
With --json, a command prints its data: times in it are in samples, 48,000 a second.`;
/** A setting, as what it is: 3, true, or words. */
const settled = ([name, is = "true"]) => [
  name,
  /^(true|false|-?\d+(\.\d+)?)$/.test(is) ? JSON.parse(is) : is,
];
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
  [file, out = v.out] = args;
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
        ? `raea ${COMMANDS.use}\n\nOne of your own is automations/NAME.ts in the project. What it can use, and raea's own:\n\n${show("automation.d.ts", "automations/pauses.ts", "automations/fillers.ts", "automations/repeats.ts", "automations/retakes.ts", "automations/beats.ts")}`
        : COMMANDS[on]
          ? `raea ${COMMANDS[on]}`
          : HELP,
  );
  process.exit(0);
}
if (command === "mcp" || command === "skill") {
  const { mcp, skill } = await import("./mcp.ts");
  try {
    if (command === "mcp") await mcp(args[0]);
    else console.log(skill(args[0]).join("\n"));
  } catch (e) {
    fail(e.message);
  }
  process.exit(0);
}
if (command === "work") {
  const { work } = await import("./agent.ts"),
    { budget, letMake, Spent } = await import("./budget.ts");
  try {
    const { carry, moved, now, stage, undone } = await import("./edit/steps.ts"),
      say = (what) => console.log(`${what}\n\n`);
    // one agent carries it as far as the next person
    for (let on = true; on; ) {
      const its = () => open(find(process.cwd()) ?? start(process.cwd()), process.cwd()),
        p = its(),
        { ready = [], apps = [] } = now(stage(p)) ?? {},
        most = budget(p),
        made = letMake(p),
        was = moved(p);
      p.close();
      const { research, watched } = await import("./identity.ts");
      // with nobody to look at, whoever does the step asks who it should be
      if (ready.includes("research") && watched(p.space).length) {
        const { sort } = await import("./agent.ts");
        await research(p.space, say);
        await sort(p.space, file, say);
      }
      try {
        await work(process.cwd(), file, say, undefined, undefined, {
          most,
          apps,
          made,
          reports: ready.includes("research"),
          undone: () => {
            const p = its();
            try {
              return undone(p, was);
            } finally {
              p.close();
            }
          },
        });
      } catch (e) {
        if (!(e instanceof Spent && e.ask)) throw e;
        // somebody says whether it's worth more
        const p = its();
        await p.edit({ by: "agent", who: "raea" }, () => [{ op: "ask", text: e.message }]);
        p.close();
        break;
      }
      const after = its();
      on = await carry(after, was);
      after.close();
    }
  } catch (e) {
    if (!(e instanceof Refused || e.name === "Spent")) throw e;
    fail(e.message);
  }
  process.exit(0);
}
if (command === "phone" && file === "keep") {
  const { keep } = await import("./phone.ts");
  keep(out, resolve(args[2]));
  await new Promise(() => {});
}
if (["app", "generate", "phone"].includes(command)) {
  const { use } = await import("./relay.ts"),
    given = {
      model: file,
      prompt: out,
      out: args[2],
      with: v.with,
      seconds: v.seconds && +v.seconds,
      shape: v.shape,
      size: v.size,
      price: v.price,
      set: Object.fromEntries((v.set ?? []).map((x) => settled(x.split(/=(.*)/s)))),
    };
  try {
    console.log(
      await use(
        command === "app"
          ? process.argv.slice(3)
          : command === "phone"
            ? process.argv.slice(2)
            : [command, JSON.stringify(given)],
      ),
    );
  } catch (e) {
    fail(e.message);
  }
  process.exit(0);
}
if (command === "send") {
  const { send } = await import("./send.ts");
  try {
    await send(process.cwd(), (what) => console.log(`${what}\n\n`));
  } catch (e) {
    fail(e.message);
  }
  process.exit(0);
}
if (command === "identity") {
  const { begin, look, cited } = await import("./identity.ts"),
    { study } = await import("./agent.ts");
  try {
    // in an identity's own folder it looks again
    let dir = process.cwd(),
      agent = file;
    if (!existsSync("identity.md")) {
      if (!file) throw new Refused(`raea identity LINK`);
      dir = resolve("identities", begin(process.cwd(), file));
      agent = out;
    }
    const say = (what) => console.log(`${what}\n\n`);
    const { posts, pages } = await look(dir, say);
    if (posts.length + pages.length) {
      await study(dir, agent, say);
      cited(dir);
    }
  } catch (e) {
    if (!(e instanceof Refused || e.name === "Spent")) throw e;
    fail(e.message);
  }
  process.exit(0);
}
if (command === "workflow") {
  const { reshape } = await import("./agent.ts"),
    { faults } = await import("./edit/steps.ts"),
    say = (what) => console.log(`${what}\n\n`);
  try {
    if (!file)
      throw new Refused(
        'what should be different? raea workflow "the client approves the script first"',
      );
    const { app, has } = await import("./outside.ts"),
      dir = existsSync("workflow") ? resolve("workflow") : process.cwd(),
      // what it writes of an app is tried first, by looking
      apps = has("apps") ? (await app("accounts").catch(() => [])).map((a) => a.app) : [];
    await reshape(dir, file, out, say, apps);
    const wrong = faults(dirname(dir));
    if (wrong.length) await reshape(dir, wrong.join("\n"), out, say, apps);
  } catch (e) {
    if (!(e instanceof Refused || e.name === "Spent")) throw e;
    fail(e.message);
  }
  process.exit(0);
}
if (command === "research") {
  const { research } = await import("./identity.ts"),
    { sort } = await import("./agent.ts"),
    say = (what) => console.log(`${what}\n\n`);
  try {
    if (!existsSync("space.md")) throw new Refused("this isn't a space: there's no space.md");
    await research(process.cwd(), say);
    await sort(process.cwd(), file, say);
  } catch (e) {
    if (!(e instanceof Refused || e.name === "Spent")) throw e;
    fail(e.message);
  }
  process.exit(0);
}
if (command === "restore") {
  const { bucket, restore } = await import("./keep.ts"),
    from = bucket();
  if (!file || !from)
    fail("raea restore FOLDER [WORKSPACE] [--at 2027-01-09T10:00Z], with S3_BUCKET and its keys");
  const n = await restore(resolve(file), from, { only: out, ...(v.at && { at: new Date(v.at) }) });
  console.log(`${n} files are back`);
  process.exit(0);
}
if (command === "serve") {
  const { serve } = await import("./serve.ts"),
    s = serve(file ?? ".", {
      ...(v.port && { port: +v.port }),
      ...(v.person && { person: v.person }),
      ...(v.socket && { socket: resolve(v.socket) }),
    });
  // so an agent outside it can have something shown here: raea mcp
  if (!v.socket) (await import("./mcp.ts")).opened({ url: s.url, root: resolve(file ?? ".") });
  console.log(s.url);
  // whatever it started ends with it
  for (const how of ["SIGTERM", "SIGINT"])
    process.once(how, () => {
      s.stop();
      process.exit(0);
    });
  await new Promise(() => {});
}
// a scene is somebody's code, so where there's a wall it runs behind one, with its own space and no internet
if ((command === "render" || (command === "check" && file)) && !process.env.RAEA_WALLED) {
  const { walled } = await import("./wall.ts"),
    { SECRET } = await import("./outside.ts"),
    { MODELS } = await import("../zoo/models.ts"),
    from = dirname(resolve(file ?? ".")),
    turns = process.env.RAEA_TURNS ?? process.env.RAEA_HOME ?? join(homedir(), ".raea"),
    change = [dirname(find(from) ?? start(from)), turns],
    line = walled(process.argv, {
      change,
      see: [MODELS, join(dirname(change[0]), "identities")],
    });
  if (line.length > process.argv.length) {
    mkdirSync(turns, { recursive: true });
    const [status, how] = await once(
      spawn(line[0], line.slice(1), {
        stdio: "inherit",
        env: {
          ...process.env,
          RAEA_WALLED: "1",
          RAEA_MODELS: MODELS,
          RAEA_TURNS: turns,
          HOME: "/tmp",
          RAEA_DOOR: undefined,
          ...Object.fromEntries(SECRET.map((k) => [k, undefined])),
        },
      }),
      "close",
    );
    process.exit(status ?? (how ? 1 : 0));
  }
}
if (!["render", "play"].includes(command) && !COMMANDS[command])
  fail(`there's no command ${command}\n\n${HELP}`);

/** Reading and rendering wait their turn on this computer. */
const mine = () => turn(() => console.error("waiting for a turn"));
const sdk = dirname(fileURLToPath(import.meta.url)),
  /** Where a file or a package of raea's own is. */
  own = (name) => Bun.resolveSync(name, sdk),
  three = (name) => own(`../node_modules/three/build/${name}`),
  dir = mkdtempSync(join(tmpdir(), "raea-")),
  sounds = [],
  models = [];
const said = (o) => JSON.stringify(o),
  path = (p) => p && resolve(p);
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
/** Bundles a scene with what's to be done with it, and says which files it's made of. */
const made = async (scene, run) => {
  if (!existsSync(scene)) fail(`there's no file ${scene}`);
  const start = fileURLToPath(new URL("film-to-run.ts", import.meta.url)); // there's no such file: `files` has it
  const { metafile } = await Bun.build({
    entrypoints: [start],
    files: { [start]: `import film from ${said(resolve(scene))}; ${run}` },
    metafile: true,
    target: "bun",
    outdir: dir,
    naming: "film.mjs",
    conditions: ["browser"],
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "raea",
        setup(b) {
          b.onResolve({ filter: /^raea$/ }, () => ({ path: own("./index.tsx") }));
          b.onResolve({ filter: /^standardized-audio-context$/ }, () => ({
            path: own("./tone-host.ts"),
          }));
          // the one that draws: asked as Bun would ask, it's the one for a server
          b.onResolve({ filter: /^solid-js$/ }, () => ({
            path: own("../node_modules/solid-js/dist/solid.js"),
          }));
          b.onResolve({ filter: /^three(\/webgpu|\/tsl)?$/ }, (a) => ({
            path: three(a.path === "three/tsl" ? "three.tsl.js" : "three.webgpu.js"),
          }));
          b.onResolve({ filter: /^three\/addons\// }, (a) => ({
            path: three(a.path.replace("three/addons", "../examples/jsm")),
          }));
          b.onResolve(
            { filter: /^(@kmamal\/(gpu|sdl)|node-web-audio-api|@takumi-rs\/core)$/ },
            (a) => ({
              path: a.kind === "require-call" ? own(a.path) : import.meta.resolve(a.path),
              external: true,
            }),
          );
          b.onResolve(
            {
              filter:
                /\.(mp4|mov|webm|wav|mp3|m4a|ogg|png|jpe?g|webp|svg|woff2?|ttf|otf|glb|cube)$/i,
            },
            (a) => {
              const path = resolve(a.resolveDir, a.path);
              if (!existsSync(path)) throw new Error(`there's no file ${a.path}`);
              return { path, namespace: "media" };
            },
          );
          // a scene is anywhere, and has raea's packages as if it were here
          b.onResolve({ filter: /^[@\w][^:]*$/ }, (a) => {
            if (a.importer.includes("node_modules")) return;
            try {
              const path = own(a.path);
              return path.includes("node_modules") ? { path } : undefined;
            } catch {}
          });
          b.onLoad({ filter: /.*/, namespace: "media" }, (a) => {
            if (/\.(wav|mp3|m4a|ogg)$/i.test(a.path)) sounds.push(a.path);
            if (/\.glb$/i.test(a.path)) models.push(a.path);
            return { contents: `export default ${said(a.path)}`, loader: "js" };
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
  }).catch((e) =>
    fail(
      (e.errors ?? [e])
        .map(({ position: at, message }) =>
          at?.line
            ? `${relative(process.cwd(), at.file)}:${at.line}: ${message}\n    ${at.lineText.trim()}`
            : `${at?.file ? `${relative(process.cwd(), at.file)}: ` : ""}${message}`,
        )
        .join("\n"),
    ),
  );
  // raea's own files aren't part of it: going back to how a film was would put them back too
  const ours = ["sdk/", "zoo/", "node_modules/"].map((d) => join(sdk, "..", d));
  return Object.keys(metafile.inputs)
    .filter((f) => existsSync(f))
    .map((f) => resolve(f))
    .filter((f) => !ours.some((d) => f.startsWith(d)));
};

/** A mistake, with the part of whose scene it's in: raea's own insides say nothing to whoever wrote it. */
function placed(e) {
  const built = join(dir, "film.mjs"),
    lines = existsSync(built) ? readFileSync(built, "utf8").split("\n") : [];
  for (const [, , name, at] of `${e.stack}`.matchAll(
    /at (async )?(?:(\S+) \()?\S*film\.mjs:(\d+)/g,
  )) {
    // each file that went in begins with its name
    const from = lines.slice(0, +at).findLast((l) => /^\/\/ \S.*\.[jt]sx?$/.test(l)),
      file = from && resolve(from.slice(3));
    if (file && existsSync(file) && !file.startsWith(join(sdk, "..") + sep))
      return `${relative(process.cwd(), file)}${name && name !== "<anonymous>" ? `, in ${name}` : ""}: ${e.message}`;
  }
  return e.stack ?? e;
}

try {
  if (COMMANDS[command]) {
    if (command === "add") {
      // a link is to a folder or a file in an app that's connected
      const { bring, isLink } = await import("./apps.ts"),
        db = find(process.cwd()) ?? start(process.cwd()),
        p = open(db, process.cwd()),
        read = p.files(),
        all = [];
      p.close();
      for (const a of args)
        all.push(
          ...(isLink(a)
            ? await bring(dirname(db), a, (s) => console.error(`${s}\n\n`), read)
            : [a]),
        );
      args.splice(0, args.length, ...all);
      if (!all.length) process.exit(0);
      await mine();
    }
    const answer = async () => {
      if (command !== "check" || !file) return onProject(command, args, v);
      const from = dirname(resolve(file)),
        db = find(from),
        p = db && open(db, from),
        want = factorsOf(v.in),
        found = p ? await p.check(want) : [];
      await made(file, 'import { tried } from "./render"; export default await tried(film);');
      if (p)
        globalThis.raea = {
          beats: beatsOf,
          project: loaded(p, p.videos(want)[0]),
          sounds,
          models,
        };
      return [...found, ...(await import(pathToFileURL(join(dir, "film.mjs")).href)).default];
    };
    const data = await answer();
    if (command === "check")
      data.sort((a, b) =>
        a.level > b.level ? 1 : a.level < b.level ? -1 : (a.at ?? 0) - (b.at ?? 0),
      );
    console.log(v.json ? JSON.stringify(data) : SAY[command](data));
    if (command === "check" && data.some((f) => f.level === "broken")) process.exit(1);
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
if (command === "render" && !v.all && v.at === undefined) await mine();
setInterval(() => {}, 1e3); // work on other threads doesn't keep Node running
/** Renders each video on its own, three at a time, named for what it is. True when that was asked for. */
const all = (p) => async (film) => {
  if (!v.all) return false;
  // in every size the film has, though the cut may only name one of them
  const each = [
    ...new Map(
      (p?.videos(want) ?? [want])
        .flatMap((f) =>
          want.size || !film.sizes
            ? [f]
            : [...film.sizes, f.size ?? []].flat().map((size) => ({ ...f, size })),
        )
        .map((f) => [named(f), f]),
    ).values(),
  ];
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
  const p = db && open(db, dirname(resolve(file))),
    wrong = p ? (await p.check(want)).filter((f) => f.level === "broken") : [];
  if (wrong.length) throw new Refused(`not rendered:\n${wrong.map((f) => f.what).join("\n")}`);
  const factors = p ? p.videos(want)[0] : want,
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
  // Solid says a mistake before it throws it, and once is enough
  globalThis.reportError = () => {};
  await import(pathToFileURL(join(dir, "film.mjs")).href);
} catch (e) {
  fail(e instanceof Refused || e.name === "Lost" ? e.message : placed(e));
}
