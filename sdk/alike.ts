// What posts look like, as numbers: near for two that are alike, and for words that say what's in them. It finds the
// copies of an ad, more like a post, and posts by what's meant. Each folder of posts has its own in alike.csv, so no post is
// paid for twice, and the workspace's index has them all to search. With no index here, they're all compared each time.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { has, outside } from "./outside.ts";
import { ffmpeg, probe } from "./ffmpeg.ts";

const MODEL = "google/gemini-embedding-2",
  FILE = "alike.csv",
  /** Of 295 real posts, every pair this near was one ad: another size, language or cut of it. */
  COPY = 0.96;
type Shown = { id: string; on: string; files?: string[]; picture?: string };
type Pay = { check: () => void; pay: (what: string, usd: number) => void };

const unit = (v: number[]) => {
  const long = Math.hypot(...v) || 1;
  return v.map((x) => x / long);
};
async function ask(parts: object[], pay: Pay): Promise<number[][]> {
  pay.check();
  const r = await outside("brain/embeddings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        dimensions: 768,
        input: parts.map((x) => ({ content: [x] })),
      }),
      signal: AbortSignal.timeout(60e3),
    }),
    is: any = await r.json();
  if (!r.ok || is.data?.length !== parts.length) throw new Error(is.error?.message ?? r.status);
  pay.pay("alike", is.usage?.cost ?? 0);
  return is.data.map((x: any) => unit(x.embedding));
}
const snap = (file: string, at = 0) =>
  ffmpeg([
    ...(at ? ["-ss", `${at}`] : []),
    ...["-i", file, "-frames:v", "1", "-vf", "scale=384:384:force_original_aspect_ratio=decrease"],
    ..."-f image2pipe -c:v mjpeg -".split(" "),
  ]);
/** Three moments of a video, or as many of its pictures. */
async function moments(dir: string, p: Shown): Promise<Buffer[]> {
  const film = p.files?.find((f) => f.endsWith(".mp4")),
    at = (f?: string) => (f && existsSync(join(dir, f)) ? [join(dir, f)] : []);
  if (film && at(film).length) {
    const [file] = at(film),
      { seconds } = await probe(file);
    return Promise.all([0.3, seconds / 3, (seconds * 2) / 3].map((t) => snap(file, t)));
  }
  const pictures = (p.files ?? []).flatMap(at).slice(0, 3);
  return Promise.all((pictures.length ? pictures : at(p.picture)).map((f) => snap(f)));
}
/** What a folder is called in the index: the end of where it is, which is the same wherever the workspaces are kept. */
const called = (dir: string) => dir.split("/").slice(-3).join("/");
async function index(what: "write" | "query", body: object) {
  const r = await outside(`index/${what}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30e3),
    }),
    is: any = await r.json();
  if (!r.ok) throw new Error(is.error ?? r.status);
  return is;
}
/** Puts all that's known of a folder in the index. What's there already is written over with the same. */
export async function keep(dir: string) {
  const all = [...vectors(dir)],
    folder = called(dir);
  for (let i = 0; i < all.length; i += 500)
    await index("write", {
      distance_metric: "cosine_distance",
      upsert_rows: all.slice(i, i + 500).map(([post, v]) => ({
        id: createHash("sha1").update(`${folder}/${post}`).digest("hex"),
        vector: unit([...v]),
        folder,
        post,
      })),
    });
}
/** What's known of a folder's posts already. */
export function vectors(dir: string): Map<string, Float32Array> {
  const file = join(dir, FILE);
  return new Map(
    (existsSync(file) ? readFileSync(file, "utf8").split("\n") : []).flatMap((l) => {
      const [id, is] = l.split(",");
      return is ? [[id, Float32Array.from(new Int8Array(Buffer.from(is, "base64")))]] : [];
    }),
  );
}
/** Looks at the posts nobody has looked at yet. One that can't be seen is one that's like no other. */
export async function see(dir: string, posts: Shown[], pay: Pay, tell: (what: string) => void) {
  if (!has("brain")) return;
  const had = vectors(dir),
    left = posts.filter((p) => !had.has(p.id));
  let not = "";
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let p = left.shift(); p; p = left.shift())
        try {
          const all = await moments(dir, p);
          if (!all.length) continue;
          const got = await ask(
              all.map((b) => ({
                type: "image_url",
                image_url: { url: `data:image/jpeg;base64,${b.toString("base64")}` },
              })),
              pay,
            ),
            sum = unit(got[0].map((_, i) => got.reduce((a, v) => a + v[i], 0))),
            most = Math.max(...sum.map(Math.abs)),
            small = Int8Array.from(sum, (x) => Math.round((x / most) * 127));
          appendFileSync(
            join(dir, FILE),
            `${p.id},${Buffer.from(small.buffer).toString("base64")}\n`,
          );
        } catch (e: any) {
          not = e.message;
        }
    }),
  );
  if (has("index")) await keep(dir).catch((e: Error) => (not ||= e.message));
  if (not) tell(`Some posts couldn't be compared with the others (${not})`);
}
export function near(a: ArrayLike<number>, b: ArrayLike<number>) {
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] ** 2;
    bb += b[i] ** 2;
  }
  return ab / Math.sqrt(aa * bb);
}
/** Which posts are another copy of one that comes before them, by their ids. Only what's paid for is run in copies:
 *  something posted twice was seen twice, and each did as it did. */
export function copies(posts: Pick<Shown, "id" | "on">[], seen: Map<string, Float32Array>) {
  const same = new Map<string, string>(),
    firsts: Pick<Shown, "id" | "on">[] = [];
  for (const p of posts) {
    if (p.on !== "ads" && p.on !== "youtube") continue;
    const v = seen.get(p.id),
      of = v && firsts.find((f) => f.on === p.on && near(seen.get(f.id)!, v) >= COPY);
    if (of) same.set(p.id, of.id);
    else if (v) firsts.push(p);
  }
  return same;
}
/** The posts most like one of them, or like what's said, the nearest first. */
export async function like(what: string, dirs: string[], pay: Pay, most = 24): Promise<string[]> {
  const all = new Map(dirs.flatMap((d) => [...vectors(d)])),
    to = all.get(what) ?? (has("brain") && (await ask([{ type: "text", text: what }], pay))[0]);
  if (!to) return [];
  if (has("index"))
    return (
      await index("query", {
        rank_by: ["vector", "ANN", unit([...to])],
        filters: ["folder", "In", dirs.map(called)],
        limit: most + 1,
        include_attributes: ["post"],
      })
    ).rows
      .map((r: any) => r.post)
      .filter((id: string) => id !== what)
      .slice(0, most);
  return [...all]
    .filter(([id]) => id !== what)
    .map(([id, v]) => [id, near(to, v)] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, most)
    .map(([id]) => id);
}
