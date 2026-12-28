// raea serve: a workspace over HTTP, the same in the cloud and on a computer of your own. A workspace is a folder of
// spaces, or there may be a folder of workspaces, each at an address of its own: /@acme/. And what's asked of a space is a raea command, so there's nothing here that the command line doesn't have.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, realpathSync, statSync, watch } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { COMMANDS, command } from "./edit/commands.ts";
import { agents } from "./agent.ts";
import {
  identities,
  open,
  page as told,
  pages,
  projectsIn,
  Refused,
  spacesIn,
  start,
} from "./edit/project.ts";
import { PAGE, page } from "../ui/page.ts";
import { ffmpeg } from "./ffmpeg.ts";
import { flow, now, stage } from "./edit/steps.ts";
import { begin, spent } from "./identity.ts";
import { signedIn, signIn, signInCode, stopSignIns } from "./signin.ts";
import { AT_ONCE } from "./turns.ts";

/** What takes long enough to wait for: it's a job, done by a raea of its own, one after another. */
const HEAVY = ["add", "render"];
/** An agent doing a project's work is a job too. It mostly thinks, so several fit, but only one to a project. */
const WORK = "work",
  /** Finding out who an identity is, which is mostly waiting and an agent's thinking as well. */
  IDENTITY = "identity",
  /** Looking at what others run, for a whole space. */
  RESEARCH = "research",
  /** Changing the workspace's workflow by saying what should be different. */
  WORKFLOW = "workflow",
  AGENTS = 4;
/** Pictures of videos, kept while there's room: a page of projects asks for the same ones over and over. */
const stills = new Map<string, Promise<Buffer>>();
let drawing = Promise.resolve<unknown>(0);
function still(file: string, at: number) {
  const key = `${file} ${at} ${statSync(file).mtimeMs}`,
    had = stills.get(key);
  if (had) return had;
  const shot = (at: number) =>
      ffmpeg(["-ss", `${at}`, "-i", file, ..."-frames:v 1 -vf scale=480:-2 -f mjpeg -".split(" ")]),
    // one at a time, so a full page of them doesn't take the whole computer; past the end, the first will do
    made = drawing.then(async () => {
      const got = await shot(Math.max(0, at || 0));
      return got.length ? got : shot(0);
    });
  drawing = made.catch(() => {});
  made.catch(() => stills.delete(key));
  stills.set(key, made);
  if (stills.size > 2000) stills.delete(stills.keys().next().value!);
  return made;
}
const json = (what: unknown, status = 200) => Response.json(what ?? null, { status });
const CLI = fileURLToPath(new URL("./cli.mjs", import.meta.url));
export type Job = {
  id: number;
  space: string;
  project: string;
  who: string;
  args: string[];
  state: "waiting" | "running" | "done" | "failed" | "stopped";
  said: string;
};

function workspace(root: string, person: string, all: () => object[]) {
  const db = new DatabaseSync(join(root, "jobs.db"), { timeout: 10000 });
  db.exec(
    `CREATE TABLE IF NOT EXISTS job (id INTEGER PRIMARY KEY, space TEXT NOT NULL, project TEXT NOT NULL, who TEXT NOT NULL, args TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'waiting', said TEXT NOT NULL DEFAULT '', tries INTEGER NOT NULL DEFAULT 0) STRICT;
     UPDATE job SET state = 'failed', said = 'raea stopped twice while it was doing this' WHERE state = 'running' AND tries > 1;
     UPDATE job SET state = 'waiting' WHERE state = 'running';`,
  );
  const running = new Map<number, ChildProcess>(),
    listeners = new Set<(what: string) => void>(),
    tell = (what: object) => {
      for (const l of listeners) l(`data: ${JSON.stringify(what)}\n\n`);
    };
  const jobs = (space?: string): Job[] =>
    (
      db
        .prepare("SELECT * FROM job WHERE ? IS NULL OR space = ? ORDER BY id DESC LIMIT 200")
        .all(space ?? null, space ?? null) as any[]
    ).map(({ tries, args, ...j }) => ({ ...j, args: JSON.parse(args) }));
  const mark = (id: number, state: Job["state"], said: string) => {
    db.prepare("UPDATE job SET state = ?, said = ? WHERE id = ?").run(state, said, id);
    tell({ job: jobs().find((j) => j.id === id) });
  };

  /** A path in the workspace, and never out of it, by a link either. */
  const inside = (...parts: string[]) => {
    const at = resolve(root, ...parts);
    let real = at;
    while (!existsSync(real)) real = dirname(real);
    if (![at, realpathSync(real)].every((p) => p === root || p.startsWith(root + sep)))
      throw new Refused("that's outside the workspace");
    return at;
  };
  const spaceAt = (name: string) => {
    if (!spacesIn(root).includes(name)) throw new Refused(`there's no space ${name}`);
    return inside(name);
  };

  function next() {
    const { paused, limit = Number.POSITIVE_INFINITY } = settings();
    if (paused || Object.values(spent(root)).reduce((a, b) => a + b, 0) >= limit) return;
    for (;;) {
      const all = jobs(),
        on = all.filter((j) => j.state === "running"),
        works = (j: Job) => [WORK, IDENTITY, RESEARCH, WORKFLOW].includes(j.args[0]),
        j = all.findLast(
          (j) =>
            j.state === "waiting" &&
            on.filter((o) => works(o) === works(j)).length < (works(j) ? AGENTS : AT_ONCE) &&
            !(
              works(j) && on.some((o) => works(o) && o.space === j.space && o.project === j.project)
            ),
        );
      if (!j) return;
      db.prepare("UPDATE job SET tries = tries + 1 WHERE id = ?").run(j.id);
      const child = spawn(process.execPath, [CLI, ...j.args], {
        cwd: inside(j.space, j.project),
        env: { ...process.env, RAEA_AGENT: j.who, RAEA_PERSON: undefined },
        stdio: ["ignore", "pipe", "pipe"],
        detached: true, // with whatever it starts, so all of it can be stopped
      });
      running.set(j.id, child);
      mark(j.id, "running", "");
      let said = "";
      const hear = (d: Buffer) => {
        said = `${said}${d}`.slice(-4000);
        mark(j.id, "running", said.trim());
      };
      child.stdout!.on("data", hear);
      child.stderr!.on("data", hear);
      child.on("close", (code) => {
        if (!running.delete(j.id)) return; // the server itself is stopping
        if (jobs().find((x) => x.id === j.id)?.state === "running")
          mark(j.id, code ? "failed" : "done", said.trim());
        next();
      });
    }
  }
  const halt = (child: ChildProcess) => {
    try {
      process.kill(-child.pid!, "SIGKILL");
    } catch {} // it had just ended
  };
  function stop(id: number) {
    const child = running.get(id);
    if (!child && jobs().find((j) => j.id === id)?.state !== "waiting")
      throw new Refused(`job ${id} isn't waiting or running`);
    mark(id, "stopped", "");
    if (child) halt(child);
  }

  /** A command on a space, as it's typed: { project: "may", args: ["212-240"], in: "opening=price" }. */
  async function ask(space: string, name: string, body: any) {
    // the two folders of a workspace that aren't spaces, and what's asked of each
    const about = { identities: IDENTITY, workflow: WORKFLOW }[space],
      agent = about ?? (name === RESEARCH ? RESEARCH : WORK),
      job = name === agent || (HEAVY.includes(name) && !about);
    if ((about || !Object.hasOwn(COMMANDS, name)) && !job)
      throw new Refused(`there's no command ${name}`);
    // a link is who somebody is before there's a folder for them
    if (about === WORKFLOW) mkdirSync(join(root, WORKFLOW), { recursive: true });
    if (about && name === agent && body.link) body = { project: begin(root, body.link) };
    const { project = "", args = [], ...options } = body,
      from = inside(about ? space : spaceAt(space), project);
    if (!existsSync(about === IDENTITY ? join(from, "identity.md") : from))
      throw new Refused(`there's no project ${project} in ${space}`);
    const files = [HEAVY.includes(name) || name === "check" ? args : [], options.set ?? []].flat();
    for (const f of [...files, ...["words", "input", "prints"].flatMap((k) => options[k] ?? [])])
      inside(from, `${f}`.replace(/^\w+=/, ""));
    const typed = Object.entries(options).flatMap(([k, v]) =>
        v === true ? [`--${k}`] : [v].flat().flatMap((x) => [`--${k}=${x}`]),
      ),
      line =
        name === agent
          ? [
              agent,
              ...(about === WORKFLOW ? [`${args[0]}\n\nAsked by people/${person}.md.`] : []),
              settings().agent,
            ]
          : [name, ...typed, "--", ...args];
    if (job) {
      const same =
        name === agent &&
        agent !== WORKFLOW &&
        jobs(space).find(
          (j) => j.args[0] === agent && j.project === project && j.state === "waiting",
        );
      if (same) return same;
      const { lastInsertRowid } = db
        .prepare("INSERT INTO job (space, project, who, args) VALUES (?, ?, ?, ?)")
        .run(space, project, person, JSON.stringify(line));
      next();
      return jobs().find((j) => j.id === Number(lastInsertRowid));
    }
    // a scene is code, which runs in a raea of its own
    if (name === "check" && args.length) {
      const child = Bun.spawn([process.execPath, CLI, "--json", ...line], {
          cwd: from,
          stderr: "pipe",
          timeout: 60e3,
        }),
        [found, wrong] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
        ]);
      return found ? JSON.parse(found) : [{ level: "broken", what: wrong.trim() }];
    }
    if (!existsSync(join(root, space, "raea.db"))) open(start(from), from).close();
    const done = await command(name as any, args, { ...options, person }, from);
    // what raea was waiting for, or was handed: it goes on with it
    if (["step", "answer"].includes(name)) {
      const p = open(join(root, space, "raea.db"), from),
        at = stage(p),
        mine =
          name === "step"
            ? now(at)?.by === "raea"
            : at.asks.some((a) => `${a.id}` === `${args[0]}`) && at.asks.every((a) => a.answer);
      p.close();
      if (mine) await ask(space, WORK, { project });
    }
    return done;
  }
  /** The agents signed in here, and as whom. */
  const accounts = new Map<string, string>(),
    look = async (agent: string) => {
      const who = await signedIn(agent);
      who === undefined ? accounts.delete(agent) : accounts.set(agent, who);
      tell({ changed: "workspace.md" });
    };
  for (const a of agents()) void look(a);
  async function signing(agent: string, { code }: { code?: string }) {
    if (code) return signInCode(agent, code.trim());
    return signIn(agent, (wrong) => {
      if (wrong) tell({ signin: agent, wrong });
      void look(agent);
    });
  }
  /** What the workspace is called, and which agent works in it: workspace.md. */
  const settings = () => {
    const { title, factors } = told(join(root, "workspace.md")),
      all = agents();
    return {
      name: title,
      logo: factors.logo,
      agent: factors.agent ?? all.find((a) => accounts.has(a)) ?? all[0] ?? "",
      agents: all,
      paused: factors.paused === "yes",
      limit: +factors.limit || undefined,
    };
  };
  /** A file by where it is in the workspace, for the page to ask for. */
  const at = (f?: string | string[]) =>
    typeof f === "string" && f.startsWith(root + sep) ? relative(root, f) : undefined;
  const everything = () => ({
    ...settings(),
    workspaces: all(),
    person,
    spaces: spacesIn(root).map((name) => projectsIn(join(root, name))),
    identities: identities(root).map((i) => ({ ...i, logo: at(i.logo) })),
    people: pages(root, "people").map((p) => ({ ...p, photo: p.photo && `people/${p.photo}` })),
    skills: pages(root, "skills"),
    ...flow(root),
    accounts: Object.fromEntries(accounts),
    spent: spent(root),
    /** whether brands, posts and ads can be looked up */
    lookups: !!process.env.MONID_API_KEY,
    jobs: jobs(),
  });

  // whatever changes a space, here or on the command line, says so to every page that's open
  const later = new Map<string, ReturnType<typeof setTimeout>>(),
    watcher = watch(root, { recursive: true }, (_, file) => {
      const [space] = `${file ?? ""}`.split(sep);
      if (!space || /^jobs\.db/.test(space) || /-(journal|wal|shm)$/.test(`${file}`)) return;
      if (space === "workspace.md") next(); // it may not be paused any more
      clearTimeout(later.get(space));
      later.set(
        space,
        setTimeout(() => tell({ changed: space }), 100),
      );
    });

  async function answer(req: Request, url: URL, [what, space, ...rest]: string[]) {
    try {
      if (what === "files") {
        const at = inside(space, ...rest);
        if (/^(raea|jobs)\.db/.test(basename(at))) throw new Refused("ask for that by a command");
        if (req.method === "PUT") {
          mkdirSync(dirname(at), { recursive: true });
          await Bun.write(at, req);
          return json({ file: relative(root, at) });
        }
        if (url.searchParams.has("still") && existsSync(at))
          return new Response(new Uint8Array(await still(at, +url.searchParams.get("still")!)), {
            headers: { "content-type": "image/jpeg", "cache-control": "max-age=31536000" },
          });
        if (existsSync(at) && statSync(at).isDirectory())
          return json(readdirSync(at).filter((f) => !f.startsWith(".")));
        const file = Bun.file(at);
        return (await file.exists())
          ? // a page somebody made runs, and can't reach anything here
            new Response(file, { headers: { "content-security-policy": "sandbox allow-scripts" } })
          : json({ error: "no such file" }, 404);
      }
      if (req.method === "GET" && PAGE.includes(what)) return page(what);
      if (what !== "api") return json({ error: "there's nothing here" }, 404);
      if (!space) return json(everything());
      if (space === "events") {
        let mine: (what: string) => void;
        return new Response(
          new ReadableStream({
            start(c) {
              mine = (w) => c.enqueue(w);
              listeners.add(mine);
              mine(": here\n\n");
            },
            cancel() {
              listeners.delete(mine);
            },
          }),
          { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } },
        );
      }
      if (req.method !== "POST") return json({ error: "a command is a POST" }, 405);
      if (space === "stop") return json(stop(+rest[0]));
      if (space === "signin") return json(await signing(rest[0], await req.json()));
      return json(await ask(space, rest[0], await req.json()));
    } catch (e: any) {
      if (e instanceof Refused || e instanceof SyntaxError) return json({ error: e.message }, 400);
      console.error(e);
      return json({ error: "raea went wrong: its own log says how" }, 500);
    }
  }
  next();
  return {
    answer,
    stop() {
      watcher.close();
      stopSignIns();
      for (const child of running.values()) halt(child);
      running.clear();
      db.close();
    },
  };
}
export function serve(root: string, { port = 4100, person = process.env.USER ?? "you" } = {}) {
  root = realpathSync(root);
  const open = new Map<string, ReturnType<typeof workspace>>(),
    is = (d: string) => existsSync(join(root, d, "workspace.md")),
    // the folder is one workspace, unless there are workspaces in it
    names = () =>
      readdirSync(root)
        .filter((d) => !d.startsWith(".") && is(d))
        .sort(),
    several = names().length > 0,
    get = (name: string) => {
      if (several && !names().includes(name)) return;
      const had = open.get(name);
      if (had) return had;
      const all = () =>
          (several ? names() : [""]).map((d) => {
            const { title, factors } = told(join(root, d, "workspace.md")),
              at = d ? `/@${encodeURIComponent(d)}/` : "/";
            return {
              at,
              name: title,
              logo: factors.logo && `${at}files/${factors.logo}`,
              here: d === name,
            };
          }),
        w = workspace(join(root, name), person, all);
      open.set(name, w);
      return w;
    };
  // each does the work it still has, whether or not anyone's looking
  for (const name of several ? names() : [""]) get(name);
  const server = Bun.serve({
    port,
    hostname: "127.0.0.1",
    idleTimeout: 0,
    maxRequestBodySize: 64e9,
    async fetch(req) {
      const url = new URL(req.url),
        path = url.pathname.split("/").slice(1).map(decodeURIComponent),
        origin = req.headers.get("origin");
      // another site open in the same browser can't reach in, by its own name or by one it points here
      if (!/^(localhost|127\.0\.0\.1)$/.test(url.hostname) || (origin && origin !== url.origin))
        return json({ error: "this only answers its own page" }, 403);
      if (!several) return get("")!.answer(req, url, path);
      const [at, ...rest] = path,
        w = at.startsWith("@") && rest.length ? get(at.slice(1)) : undefined;
      if (!w) return Response.redirect(`/@${encodeURIComponent(names()[0])}/`, 302);
      if (req.method === "POST" && rest.join("/") === "api/workspace") {
        const { name = "" } = (await req.json()) as { name?: string },
          folder = name
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]+/gu, "-")
            .replace(/^-|-$/g, "");
        if (!folder || existsSync(join(root, folder)))
          return json({ error: folder ? `there's a ${folder} already` : "it needs a name" }, 400);
        mkdirSync(join(root, folder));
        await Bun.write(
          join(root, folder, "workspace.md"),
          `---\nname: ${name.replace(/\s+/g, " ").trim()}\n---\n`,
        );
        return json({ at: `/@${encodeURIComponent(folder)}/` });
      }
      return w.answer(req, url, rest);
    },
  });
  return {
    url: `${server.url}`,
    stop() {
      for (const w of open.values()) w.stop();
      server.stop(true);
    },
  };
}
