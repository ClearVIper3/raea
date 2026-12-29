// What somebody made in raea 1, on this computer: its projects by name, and the videos they ended with. It's all read where
// it is and never written, moved or made over. raea 1 keeps a file as files/bots/BOT/file-ID, with what it is beside it,
// and each workspace's projects in a database of its own.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { join } from "./path.ts";

const HOME = process.env.RAEA_HOME ?? join(homedir(), ".raea");
/** The last raea 1, for whoever wants to work on one of them again. */
export const RAEA1 = "https://github.com/shinyobjectz/raea/releases/tag/raea-1";

export type Old = { name: string; at: number; videos: { id: string; name: string }[] };

/** Where it's kept: in raea's own folder, or in one that was chosen for it. */
function at(): string {
  try {
    const { workFolder } = JSON.parse(readFileSync(join(HOME, "app-prefs.json"), "utf8"));
    if (workFolder) return join(workFolder, "local-cloud");
  } catch {}
  return join(HOME, "local-cloud");
}
const list = (dir: string) => (existsSync(dir) ? readdirSync(dir) : []);
/** Every video there is, by its id. */
function videos(): Map<string, { bot: string; name: string }> {
  const all = new Map<string, { bot: string; name: string }>(),
    bots = join(at(), "files", "bots");
  for (const bot of list(bots))
    for (const f of list(join(bots, bot))) {
      const id = /^(file-[0-9a-f]{24})\.r2meta\.json$/.exec(f)?.[1];
      if (!id) continue;
      try {
        const is = JSON.parse(readFileSync(join(bots, bot, f), "utf8"));
        if (`${is.httpMetadata?.contentType}`.startsWith("video/"))
          all.set(id, { bot, name: is.customMetadata?.filename ?? id });
      } catch {} // half written, or somebody's own
    }
  return all;
}
let had: Old[] | undefined;
/** Its projects that ended with a video, the newest first. They don't change any more, so they're read once. */
export function olds(): Old[] {
  if (had) return had;
  const seen = videos(),
    all: Old[] = [];
  if (!seen.size) return (had = all);
  for (const f of list(join(at(), "account"))) {
    if (!f.endsWith(".sqlite")) continue;
    try {
      const db = new DatabaseSync(join(at(), "account", f), { readOnly: true });
      try {
        for (const { body } of db.prepare("SELECT body FROM projects").all() as {
          body: string;
        }[]) {
          // whatever it names but what it was given to work from
          const is = JSON.parse(body),
            given = JSON.stringify(is.attachments ?? []),
            ids = [...new Set(body.match(/file-[0-9a-f]{24}/g))].filter(
              (id) => seen.has(id) && !given.includes(id),
            );
          if (ids.length)
            all.push({
              name: `${is.title || "Untitled"}`,
              at: (is.created_at ?? 0) * 1000,
              videos: ids.map((id) => ({ id, name: seen.get(id)!.name })),
            });
        }
      } finally {
        db.close();
      }
    } catch (e: any) {
      console.error(`one of raea 1's workspaces can't be read: ${e.message}`);
    }
  }
  return (had = all.sort((a, b) => b.at - a.at));
}
/** One of its videos. */
export function old(id: string): string | undefined {
  const is = videos().get(id),
    file = is && join(at(), "files", "bots", is.bot, id);
  return file && existsSync(file) && statSync(file).isFile() ? file : undefined;
}
