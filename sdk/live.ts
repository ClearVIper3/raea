// A video as it is now, for a page that's watching it. It's made in pieces while it plays, and whenever something in its
// space changes, again: only the pieces it shows in are made then. Nobody's code reaches the page, only pictures and sound.
import { type ChildProcess, spawn } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { basename, dirname, join } from "./path.ts";

const CLI = fileURLToPath(new URL("./cli.mjs", import.meta.url));
/** Frames from one on, up to another, and the name of what they show. */
export type Piece = { from: number; to: number; name: string };
/** What's told while a video is made: how it's put together, and then each piece and the sound as they're there. */
export type Told =
  | { film: { width: number; height: number; fps: number; pieces: Piece[]; sound?: string } }
  | { there: string };
/** What a page hears: how the video is put together, each piece as it's there, and how it ended. */
export type Heard = Told | { done: true } | { wrong: string } | { none: true };
type Live = {
  dir: string;
  of: string;
  /** what has been said since it was last begun, for a page that comes later */
  said: Heard[];
  pages: Set<(what: Heard) => void>;
  child?: ChildProcess;
  soon?: ReturnType<typeof setTimeout>;
};

/** The film in a project's folder that was changed last. */
const sceneIn = (dir: string) =>
  readdirSync(dir)
    .filter(
      (f) => f.endsWith(".tsx") && /export default film\(/.test(readFileSync(join(dir, f), "utf8")),
    )
    .map((f) => ({ f, at: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.at - a.at)[0]?.f;

export function lives(halt: (child: ChildProcess) => void) {
  const all = new Map<string, Live>();
  const quit = (l: Live) => {
    clearTimeout(l.soon);
    l.soon = undefined;
    const { child } = l;
    l.child = undefined;
    if (child && child.exitCode === null) halt(child);
  };
  function begin(l: Live) {
    quit(l);
    l.said = [];
    const tell = (what: Heard) => {
        l.said.push(what);
        for (const page of l.pages) page(what);
      },
      scene = sceneIn(l.dir);
    if (!scene) return tell({ none: true });
    const child = spawn(
      process.execPath,
      [CLI, "render", scene, "--live", ...(l.of ? [`--in=${l.of}`] : [])],
      {
        cwd: l.dir,
        env: { ...process.env, RAEA_PERSON: undefined },
        stdio: ["ignore", "pipe", "pipe"],
        detached: process.platform !== "win32",
      },
    );
    l.child = child;
    let wrong = "";
    child.stderr!.on("data", (d) => (wrong = `${wrong}${d}`.slice(-2000)));
    const lines = createInterface({ input: child.stdout! }).on("line", (line) => {
      if (l.child === child && line.startsWith("{")) tell(JSON.parse(line));
    });
    child.on("close", (code) => {
      lines.close();
      if (l.child !== child) return;
      l.child = undefined;
      tell(code ? { wrong: wrong.trim().split("\n").at(-1) ?? "" } : { done: true });
    });
  }
  return {
    /** Has a page hear of a project's video, the one that has these factors, until it goes away. */
    watch(dir: string, of: string, page: (what: Heard) => void) {
      const key = `${dir} ${of}`,
        l = all.get(key) ?? { dir, of, said: [], pages: new Set() };
      l.pages.add(page);
      if (all.get(key)) l.said.forEach(page);
      else {
        all.set(key, l);
        begin(l);
      }
      return () => {
        l.pages.delete(page);
        if (l.pages.size) return;
        all.delete(key);
        quit(l);
      };
    },
    /** Something in a space is another than it was. */
    changed(space: string) {
      for (const l of all.values())
        if (basename(dirname(l.dir)) === space) l.soon ??= setTimeout(() => begin(l), 300);
    },
    stop: () => all.forEach(quit),
  };
}
