// raea for the agents outside it (Claude Code, Codex, Cursor): raea mcp. The same commands as anywhere else, a look at a
// frame, and raea's window opened on something. Only on this computer, and only in one workspace; what a person decides
// isn't offered. What they're told of it is skills/raea/mcp.md.
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { COMMANDS } from "./edit/commands.ts";
import { projectsIn, Refused, spacesIn } from "./edit/project.ts";
import { delimiter, dirname, found, join, real, resolve, sep } from "./path.ts";
import { line } from "./signin.ts";

const HOME = process.env.RAEA_HOME ?? join(homedir(), ".raea"),
  OPEN = join(HOME, "open.json"),
  CLI = fileURLToPath(new URL("cli.mjs", import.meta.url)),
  SKILL = fileURLToPath(new URL("../skills/raea/", import.meta.url)),
  /** What a person says, and what goes out of here. */
  THEIRS = ["approve", "read", "share"],
  MORE = ["render", "help"];
/** Where raea is open: its page, and the workspace. */
type Open = { url: string; root: string };

/** What starts it from outside. raea 1's own program is bin/raea, and stays that. */
const own = () => join(HOME, "raea-2", process.platform === "win32" ? "raea.cmd" : "raea");
/** Has a raea that's open on this computer be found by those outside it, and be started by them as a program. */
export function opened(is: Open) {
  const win = process.platform === "win32",
    path = dirname(process.execPath);
  mkdirSync(dirname(own()), { recursive: true });
  writeFileSync(OPEN, JSON.stringify(is));
  writeFileSync(
    own(),
    win
      ? `@set "PATH=${path};%PATH%"\r\n@"${process.execPath}" "${CLI}" %*\r\n`
      : `#!/bin/sh\nPATH="${path}${delimiter}$PATH" exec "${process.execPath}" "${CLI}" "$@"\n`,
  );
  chmodSync(own(), 0o755);
}
const open = (): Open | undefined =>
  existsSync(OPEN) ? JSON.parse(readFileSync(OPEN, "utf8")) : undefined;

/** The agents that can be given raea from its window, and what adds it to each. */
export const OUTSIDE: Record<string, string[]> = {
  claude: ["claude", "mcp", "add", "--scope", "user", "raea", "--"],
  codex: ["codex", "mcp", "add", "raea", "--"],
};
/** What any other agent is told, to do the same. */
export const config = () =>
  JSON.stringify({ mcpServers: { raea: { command: own(), args: ["mcp"] } } }, null, 2);
/** Gives raea to an agent. */
export async function give(agent: string) {
  if (!Object.hasOwn(OUTSIDE, agent) || !found(agent))
    throw new Refused(`there's no ${agent} here`);
  const does = async (l: string[]) => {
    const p = Bun.spawn(line(l), { stdout: "ignore", stderr: "pipe", timeout: 30e3 }),
      said = await new Response(p.stderr).text();
    return (await p.exited) ? said.trim() || "it didn't take it" : undefined;
  };
  // one it had is of an older raea
  await does([agent, "mcp", "remove", "raea"]);
  const wrong = await does([...OUTSIDE[agent], own(), "mcp"]);
  if (wrong) throw new Refused(`${agent}: ${wrong.split("\n").at(-1)}`);
  skill();
}
/** Puts how raea is used where agents on this computer look for it, or in a folder's own. */
export function skill(folder = homedir()): string[] {
  const put: string[] = [];
  for (const of of [".claude", ".agents", ".codex"]) {
    const at = join(folder, of, "skills", "raea"),
      mark = join(at, ".raea");
    if (existsSync(at) && !existsSync(mark)) {
      // raea 1's would have an agent write for raea 1, so it's put by, whole
      const was = join(at, "SKILL.md");
      if (!existsSync(was) || !/Render Anything Engine/.test(readFileSync(was, "utf8")))
        // and one that came from somewhere else is somebody's
        throw new Refused(`there's a skill called raea in ${at} already: move it away first`);
      const by = join(folder, ".raea", "skills-of-raea-1", of);
      mkdirSync(dirname(by), { recursive: true });
      renameSync(at, existsSync(by) ? `${by}-${Date.now()}` : by);
    }
    rmSync(at, { recursive: true, force: true });
    mkdirSync(at, { recursive: true });
    cpSync(join(SKILL, "SKILL.md"), join(at, "SKILL.md"));
    writeFileSync(mark, "raea skill put this here, and replaces it\n");
    put.push(at);
  }
  return put;
}

const words = () => {
  const [intro, ...parts] = readFileSync(join(SKILL, "mcp.md"), "utf8").split(/^## /m);
  return {
    intro: intro.trim(),
    of: Object.fromEntries(
      parts.map((p) => {
        const at = p.indexOf("\n");
        return [p.slice(0, at), p.slice(at).trim()];
      }),
    ),
  };
};
const text = { type: "string" },
  folder = { ...text, description: "Its folder in the workspace: space, or space/project" };
const TOOLS: Record<string, object> = {
  where: {},
  run: { folder, line: { type: "array", items: text } },
  look: {
    folder,
    file: text,
    at: { ...text, description: "The moment, as 0:14.5" },
  },
  show: { folder },
};

/** Answers one agent, over what it wrote to and what it hears. */
export async function mcp(given: string | undefined) {
  const at = given ?? open()?.root;
  if (!at || !existsSync(at))
    throw new Refused("open raea once first, or say which workspace: raea mcp FOLDER");
  const root = real(resolve(at)),
    { intro, of } = words();
  let who = "agent";
  const inside = (base: string, f = "") => {
    const to = resolve(base, f);
    if (!`${real(to)}${sep}`.startsWith(root + sep))
      throw new Refused(`${f} is outside the workspace, ${root}`);
    return to;
  };
  /** A folder it names, which is a space or a project in one. */
  const place = (f: unknown) => {
    const to = inside(root, `${f ?? ""}`);
    if (to === root || !existsSync(to)) throw new Refused(`there's no ${f} here: where lists them`);
    return to;
  };
  const raea = async (cwd: string, l: string[]) => {
    const p = Bun.spawn([process.execPath, CLI, ...l], {
        cwd,
        env: { ...process.env, RAEA_AGENT: who, RAEA_PERSON: undefined },
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
      }),
      [says, wrong] = await Promise.all([
        new Response(p.stdout).text(),
        new Response(p.stderr).text(),
      ]);
    if (await p.exited) throw new Refused(`${says}\n${wrong}`.trim());
    return says.trim() || wrong.trim() || "Done.";
  };
  const DOES: Record<string, (a: any) => Promise<object>> = {
    async where() {
      const all = spacesIn(root).flatMap((s) => [
        s,
        ...projectsIn(join(root, s)).projects.map((p) => `${s}/${p.name}`),
      ]);
      return { type: "text", text: [`Workspace: ${root}`, ...all].join("\n") };
    },
    async run({ folder, line: l }) {
      const cwd = place(folder);
      if (!Array.isArray(l) || !l.length) throw new Refused("line is a command, as a list");
      const [command, ...args] = l.map(String);
      if (command === "help" && args[0] === "skill")
        return { type: "text", text: readFileSync(join(SKILL, "SKILL.md"), "utf8") };
      if (THEIRS.includes(command) || args.some((a) => /^--person(=|$)/.test(a)))
        throw new Refused(`raea ${command} is for a person: ask them to do it in raea's window`);
      if (!Object.hasOwn(COMMANDS, command) && !MORE.includes(command))
        throw new Refused(`there's no command ${command}: help lists them`);
      // anything it hands over that's a file is one of the workspace's
      for (const a of args.map((a) => a.replace(/^(--)?\w+=/, "")))
        if (/^(\/|~|\w:[\\/])|(^|[\\/])\.\.([\\/]|$)/.test(a) || existsSync(resolve(cwd, a)))
          inside(cwd, a);
      return { type: "text", text: await raea(cwd, [command, ...args]) };
    },
    async look({ folder, file, at }) {
      const cwd = place(folder),
        from = inside(cwd, `${file ?? "scene.tsx"}`),
        dir = mkdtempSync(join(tmpdir(), "raea-look-")),
        still = join(dir, "a.png"),
        out = join(dir, "a.jpg"),
        // as 0:14.5, or 14.5
        seconds = `${at ?? 0}`.split(":").reduce((n, x) => n * 60 + +x, 0);
      if (!Number.isFinite(seconds)) throw new Refused("at is a moment, as 0:14.5");
      try {
        const scene = /\.tsx$/.test(from);
        if (scene) await raea(cwd, ["render", from, still, "--at", `${at ?? "0:00"}`]);
        const p = Bun.spawnSync([
          ...["ffmpeg", "-v", "error"],
          ...(scene ? ["-i", still] : ["-ss", `${seconds}`, "-i", from]),
          ...["-frames:v", "1", "-vf", "scale=960:960:force_original_aspect_ratio=decrease"],
          ...["-q:v", "4", out],
        ]);
        if (p.exitCode || !existsSync(out))
          throw new Refused(`there's no picture there: ${p.stderr}`.trim());
        return {
          type: "image",
          mimeType: "image/jpeg",
          data: readFileSync(out).toString("base64"),
        };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    async show({ folder }) {
      const to = place(folder).slice(root.length + 1),
        is = open(),
        r =
          is &&
          real(is.root) === root &&
          (await fetch(new URL("api/show", is.url), {
            method: "POST",
            body: JSON.stringify({ at: to }),
            signal: AbortSignal.timeout(5e3),
          }).catch(() => undefined));
      if (!r || !r.ok) throw new Refused("raea isn't open on this workspace: ask them to open it");
      return { type: "text", text: `It's showing ${to}.` };
    },
  };
  const answer = async (m: any): Promise<object | undefined> => {
    if (m.method === "initialize") {
      who = `${m.params?.clientInfo?.name ?? "agent"}`.replace(/[^\w -]/g, "").slice(0, 40);
      return {
        protocolVersion: m.params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "raea", version: process.env.RAEA_APP ?? "2" },
        instructions: intro,
      };
    }
    if (m.method === "ping") return {};
    if (m.method === "tools/list")
      return {
        tools: Object.entries(TOOLS).map(([name, properties]) => ({
          name,
          description:
            name === "run"
              ? `${of.run}\n\n${Object.values(COMMANDS)
                  .filter((c) => !THEIRS.includes(c.split(" ")[0]))
                  .map((c) => c.replace(/ {2,}/, ": "))
                  .join("\n")}`
              : of[name],
          inputSchema: {
            type: "object",
            properties,
            required: Object.keys(properties).filter((k) => ["folder", "line"].includes(k)),
          },
          annotations: { readOnlyHint: name !== "run", openWorldHint: false },
        })),
      };
    if (m.method === "tools/call") {
      const does = Object.hasOwn(DOES, m.params?.name) && DOES[m.params.name];
      if (!does) return undefined;
      try {
        return { content: [await does(m.params.arguments ?? {})] };
      } catch (e: any) {
        return { isError: true, content: [{ type: "text", text: e.message }] };
      }
    }
  };
  const say = (o: object) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...o })}\n`),
    busy = new Set<Promise<unknown>>();
  for await (const l of createInterface({ input: process.stdin })) {
    if (!l.trim()) continue;
    let m: any;
    try {
      m = JSON.parse(l);
    } catch {
      say({ id: null, error: { code: -32700, message: "that isn't JSON" } });
      continue;
    }
    if (m.id === undefined) continue;
    const does: Promise<unknown> = answer(m)
      .then((result) =>
        say(
          result
            ? { id: m.id, result }
            : { id: m.id, error: { code: -32601, message: `${m.method} isn't offered` } },
        ),
      )
      .finally(() => busy.delete(does));
    busy.add(does);
  }
  await Promise.all(busy);
}
