// How an agent uses a connected app. It has no way out of its own, so `raea app` leaves what it wants in a folder beside its
// work, and raea, which started it, does it and leaves the answer there: only for the apps its step names, and never
// anything that takes something away.
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { Refused } from "./edit/project.ts";
import { app } from "./outside.ts";

/** What an agent may do in them. */
export type May = "read" | "change";
const EVERY = 100,
  /** longer than anything it could be waiting for */
  LONGEST = 200e3,
  /** the most an answer says: a whole table read into an agent is money spent on nothing */
  MOST = 24000,
  put = (file: string, is: object) => {
    writeFileSync(`${file}.part`, JSON.stringify(is));
    renameSync(`${file}.part`, file);
  };

/** Does one of an app's things, or says what it can do that's like some words. */
async function does([id, what, args]: string[], may?: May) {
  if (!what) throw new Refused('what should it do? raea app notion "find a page"');
  if (!/^[A-Z0-9]+(_[A-Z0-9]+)+$/.test(what)) return app("tools", { app: id, like: what });
  let given: object;
  try {
    given = JSON.parse(args || "{}");
  } catch {
    throw new Refused(`what it's given is JSON: raea app ${id} ${what} '{"name": "May"}'`);
  }
  return app(`run/${what}`, { app: id, args: given, ...(may && { may }) });
}
/** Answers an agent that works in a folder, until it's told to stop. */
export function relay(dir: string, apps: string[], may: May) {
  const box = join(dir, ".apps"),
    seen = new Set<string>();
  rmSync(box, { recursive: true, force: true });
  if (!apps.length) return { box, end: () => {} };
  mkdirSync(box, { recursive: true });
  const one = async (f: string) => {
    const args: string[] = JSON.parse(readFileSync(join(box, f), "utf8"));
    if (!args[0]) return { apps };
    if (!apps.includes(args[0]))
      throw new Refused(`${args[0]} isn't one of this step's apps: ${apps.join(", ")}`);
    return await does(args, may);
  };
  const timer = setInterval(() => {
    if (!existsSync(box)) return;
    for (const f of readdirSync(box)) {
      if (!f.endsWith(".ask") || seen.has(f)) continue;
      seen.add(f);
      void one(f)
        .then(
          (is) => ({ is }),
          (e) => ({ error: `${e.message}` }),
        )
        .then((r) => existsSync(box) && put(join(box, f.replace(/ask$/, "said")), r));
    }
  }, EVERY);
  return {
    box,
    end() {
      clearInterval(timer);
      rmSync(box, { recursive: true, force: true });
    },
  };
}
/** What was asked by a file, once it's answered. */
const answered = (file: string) =>
  new Promise<any>((yes, no) => {
    const since = Date.now(),
      look = setInterval(() => {
        if (existsSync(file)) yes(JSON.parse(readFileSync(file, "utf8")));
        else if (Date.now() - since > LONGEST) no(new Refused("nothing came back"));
        else return;
        clearInterval(look);
      }, EVERY);
  });
/** raea app, wherever it's run: by an agent, or by somebody on a computer of their own. */
export async function use(args: string[]): Promise<string> {
  const box = process.env.RAEA_APPS;
  let is: unknown;
  if (box) {
    if (!existsSync(box)) throw new Refused("there are no apps to use here");
    const file = join(box, randomUUID());
    put(`${file}.ask`, args);
    const said = await answered(`${file}.said`);
    if (said.error) throw new Refused(said.error);
    ({ is } = said);
  } else
    is = args[0]
      ? await does(args)
      : { apps: (await app<{ app: string }[]>("accounts")).map((a) => a.app) };
  const text = JSON.stringify(is, null, 1);
  return text.length > MOST
    ? `${text.slice(0, MOST)}\n… and ${text.length - MOST} characters more: ask for less at once`
    : text;
}
