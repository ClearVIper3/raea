// Real jobs, done again by raea on its own, and measured. Not a test that passes or fails: it says whether edits got better
// or worse when a skill, a model or the way it cuts has changed. The jobs are clients', so they're in a folder of their own
// and never here: JOBS/NAME has start/, a workspace with one project and its brief in it; the footage/ it's given; and in
// approved/ what a person was happy with.
//   bun tests/jobs.ts JOBS [NAME...] --run     does each again in JOBS/NAME/runs/DATE, then measures it
//   bun tests/jobs.ts JOBS [NAME...]           measures the last run beside what was approved
import { Glob } from "bun";
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { RATE, standing } from "../sdk/edit/cut.ts";
import { groq } from "../sdk/edit/listen.ts";
import { find, learned, named, open } from "../sdk/edit/project.ts";
import { readFile } from "../sdk/edit/read.ts";
import { amiss } from "../sdk/edit/report.ts";
import { samples } from "../sdk/ffmpeg.ts";

const HZ = 16000,
  /** what TikTok and Reels cover on an upright video, as shares of it: their names at the top, the caption and buttons */
  SAFE = { top: 0.07, bottom: 0.75, right: 0.88 },
  bare = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""),
  share = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0),
  sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Which of these words were heard, in their order. */
function hits(want: string[], got: string[]): boolean[] {
  const m = want.map(() => got.map(() => 0)),
    at = (x: number, y: number) => (x < 0 || y < 0 ? 0 : m[x][y]),
    out = want.map(() => false);
  want.forEach((w, x) => {
    got.forEach((g, y) => {
      m[x][y] = w === g ? at(x - 1, y - 1) + 1 : Math.max(at(x - 1, y), at(x, y - 1));
    });
  });
  for (let x = want.length - 1, y = got.length - 1; x >= 0 && y >= 0; )
    if (want[x] === got[y]) {
      out[x] = true;
      x--;
      y--;
    } else if (at(x - 1, y) >= at(x, y - 1)) x--;
    else y--;
  return out;
}
/** What it says, heard as anyone would hear it, with half a second of nothing on each side. */
async function hear(x: Float32Array) {
  const y = new Float32Array(x.length + HZ);
  y.set(x, HZ / 2);
  return (await groq(y)).map((w) => bare(w.text)).filter(Boolean);
}

export type Score = {
  file: string;
  seconds: number;
  size: string;
  /** cuts in ten seconds */
  pace: number;
  /** seconds with nobody talking, of half a second or more, and the longest */
  dead: number;
  longest: number;
  lufs: number;
  /** % of the time a face is there, and of that how much it's cut by the edge of the picture */
  face: number;
  cropped: number;
  /** % of the captions out of the safe part of an upright video, and over a face */
  unsafe: number;
  covers: number;
  /** what the cut meant to keep, how much of it can't be heard, and the words a cut went through */
  kept?: number;
  lost?: number;
  clipped?: string[];
};
export async function measure(file: string): Promise<Score & { words: string[] }> {
  const [r, loud] = await Promise.all([
      readFile(file),
      // FFmpeg's meter, not the one it was mixed by
      Bun.$`ffmpeg -hide_banner -nostats -i ${file} -vn -af ebur128 -f null -`.quiet(),
    ]),
    { people, writing } = r.seen,
    gaps: number[] = [];
  let end = 0;
  for (const w of [...r.words, { from: r.length, to: r.length }]) {
    if (w.from - end > RATE / 2) gaps.push((w.from - end) / RATE);
    end = Math.max(end, w.to);
  }
  // a caption is writing that says what's being said
  const captions = writing.filter((t) => {
      const its = t.name.split(/\s+/).map(bare).filter(Boolean),
        said = r.words
          .filter((w) => w.to > t.from - RATE * 1.5 && w.from < t.to + RATE * 1.5)
          .map((w) => bare(w.text));
      return its.length > 1 && its.filter((w) => said.includes(w)).length >= its.length * 0.6;
    }),
    faces = people.filter((p) => p.face),
    times = new Set(faces.map((p) => p.at)),
    out = (b: { x: number; y: number; w: number; h: number }) =>
      b.x - b.w / 2 < 0.005 || b.x + b.w / 2 > 0.995 || b.y - b.h / 2 < 0.002,
    // whoever's face is largest is who it's about
    main = [...times].map((at) =>
      faces
        .filter((p) => p.at === at)
        .reduce((a, b) => (b.face!.h * b.face!.w > a.face!.h * a.face!.w ? b : a)),
    );
  return {
    file: basename(file),
    seconds: +(r.length / RATE).toFixed(1),
    size: `${r.width}x${r.height}`,
    pace: +(((r.shots.length + 1) * 10 * RATE) / r.length).toFixed(1),
    dead: +sum(gaps).toFixed(1),
    longest: +Math.max(0, ...gaps).toFixed(1),
    lufs: +(
      `${loud.stderr}`
        .match(/I:\s+(-?[\d.]+) LUFS/g)
        ?.at(-1)
        ?.match(/-?[\d.]+/)?.[0] ?? 0
    ),
    face: share(times.size, Math.floor(r.length / (RATE / 2))),
    cropped: share(main.filter((p) => out(p.face!)).length, main.length),
    unsafe:
      r.height > r.width * 1.5
        ? share(
            captions.filter(
              (c) =>
                c.y - c.h / 2 < SAFE.top ||
                c.y + c.h / 2 > SAFE.bottom ||
                c.x + c.w / 2 > SAFE.right,
            ).length,
            captions.length,
          )
        : 0,
    covers: share(
      captions.filter((c) =>
        main.some(
          ({ at, face: f }) =>
            at >= c.from &&
            at < c.to &&
            Math.abs(c.x - f!.x) < (c.w + f!.w) / 2 &&
            Math.min(c.y + c.h / 2, f!.y + f!.h / 2) - Math.max(c.y - c.h / 2, f!.y - f!.h / 2) >
              f!.h * 0.25,
        ),
      ).length,
      captions.length,
    ),
    words: r.words.map((w) => bare(w.text)).filter(Boolean),
  };
}

/** The last video of each kind a project made, measured against the cut it was made from. */
async function made(dir: string) {
  const p = open(find(dir)!, dir),
    log = p.log(),
    on = standing(log),
    last = new Map<string, any>();
  for (const e of log) if (e.op === "render" && on.has(e.id)) last.set(named(e.for), e);
  const out: Score[] = [],
    ears = new Map<number, Float32Array>();
  for (const e of last.values()) {
    const file = join(dir, e.file);
    if (!existsSync(file) || !/\.(mp4|mov|webm)$/.test(file)) continue;
    const { words: got, ...score } = await measure(file),
      { words, parts } = p.cut(
        e.for,
        log.filter((x) => x.id <= e.head),
      ),
      meant = words.filter((w) => w.heard > 0.85 && bare(w.text)),
      heard = hits(
        meant.map((w) => bare(w.text)),
        got,
      ),
      clipped: string[] = [];
    // a word at a cut that isn't heard was clipped, if it's heard where there's more room around it
    for (const q of parts) {
      const its = meant.flatMap((w, i) =>
        w.from >= q.start - 1 && w.to <= q.start + q.to - q.from + 1 ? [i] : [],
      );
      for (const [i, joins] of [
        [its[0], parts.some((o) => o.source === q.source && o.to === q.from)],
        [its.at(-1), parts.some((o) => o.source === q.source && o.from === q.to)],
      ] as const) {
        if (i === undefined || heard[i] || joins) continue;
        if (!ears.has(q.source)) ears.set(q.source, await samples(p.file(q.source), { rate: HZ }));
        const x = ears.get(q.source)!,
          cut = (room: number) =>
            hear(
              x.slice(Math.max(0, (q.from / 3) | 0) - Math.min(room, q.from / 3), q.to / 3 + room),
            ),
          want = its.map((k) => bare(meant[k].text)),
          at = its.indexOf(i),
          [tight, wide] = await Promise.all([cut(0), cut(HZ * 0.4)]);
        if (hits(want, wide)[at] && !hits(want, tight)[at])
          clipped.push(`${meant[i].text} (${meant[i].id}) at ${(meant[i].from / RATE).toFixed(1)}`);
      }
    }
    out.push({
      ...score,
      kept: meant.length,
      lost: share(heard.filter((h) => !h).length, meant.length),
      clipped,
    });
  }
  const report = join(dir, "report.md"),
    told = existsSync(report)
      ? {
          text: readFileSync(report, "utf8"),
          wrong: amiss(readFileSync(report, "utf8"), learned(p.space)),
        }
      : undefined;
  p.close();
  return { videos: out, report: told };
}

/** Where the job's project is: a workspace has spaces, and one of them has the only project. */
const work = (workspace: string) =>
  dirname([...new Glob("*/*/brief.md").scanSync({ cwd: workspace, absolute: true })][0]);
async function again(job: string) {
  const at = join(job, "runs", new Date().toISOString().slice(0, 16).replaceAll(":", ""));
  cpSync(join(job, "start"), at, { recursive: true });
  const dir = work(at);
  const run = async (...args: string[]) => {
      const t = performance.now(),
        ran = Bun.spawn([process.execPath, resolve(import.meta.dir, "../sdk/cli.mjs"), ...args], {
          cwd: dir,
          stdout: Bun.file(join(at, `${args[0]}.log`)),
          stderr: "inherit",
        });
      if (await ran.exited)
        throw new Error(`raea ${args[0]} failed: ${join(at, `${args[0]}.log`)}`);
      return Math.round((performance.now() - t) / 1000);
    },
    clips = join(job, "footage"),
    took = { add: 0, work: 0 };
  if (existsSync(clips))
    took.add = await run("add", ...readdirSync(clips).map((f) => join(clips, f)));
  took.work = await run("work");
  const book = join(at, "agents.csv");
  writeFileSync(
    join(at, "took.json"),
    JSON.stringify({
      ...took,
      usd: existsSync(book)
        ? sum(
            readFileSync(book, "utf8")
              .split("\n")
              .map((l) => +(l.split(",")[2] ?? 0)),
          )
        : 0,
    }),
  );
}

const line = (s: Score) =>
  [
    s.file.slice(0, 26).padEnd(26),
    `${s.seconds} s`.padStart(7),
    s.size.padStart(10),
    `${s.pace}`.padStart(5),
    `${s.dead} (${s.longest})`.padStart(10),
    `${s.lufs}`.padStart(6),
    `${s.face}%`.padStart(5),
    `${s.cropped}%`.padStart(7),
    `${s.unsafe}%`.padStart(7),
    `${s.covers}%`.padStart(6),
    ...(s.kept === undefined ? [] : [`${s.kept}`.padStart(6), `${s.lost}%`.padStart(5)]),
  ].join(" ");
if (import.meta.main) {
  const run = process.argv.includes("--run"),
    [home, ...only] = process.argv.slice(2).filter((a) => a !== "--run");
  if (!home) throw new Error("say where the jobs are: bun tests/jobs.ts JOBS");
  for (const name of only.length
    ? only
    : readdirSync(home).filter((n) => existsSync(join(home, n, "start")))) {
    const job = resolve(home, name);
    if (run) await again(job);
    console.log(
      `\n${name}\n${"".padEnd(26)} ${"length".padStart(7)} ${"size".padStart(10)} ${"pace".padStart(5)} ${"dead air".padStart(10)} ${"LUFS".padStart(6)} ${"face".padStart(5)} ${"cropped".padStart(7)} ${"unsafe".padStart(7)} ${"covers".padStart(6)} ${"words".padStart(6)} ${"lost".padStart(5)}`,
    );
    const was = join(job, "approved");
    if (existsSync(was)) {
      // they don't change, so they're measured once
      const kept = join(job, "approved.json"),
        have: Score[] = existsSync(kept) ? JSON.parse(readFileSync(kept, "utf8")) : [];
      for (const f of readdirSync(was).filter((f) => /\.(mp4|mov)$/.test(f))) {
        let s = have.find((h) => h.file === f);
        if (!s) {
          const { words: _, ...now } = await measure(join(was, f));
          have.push((s = now));
          writeFileSync(kept, JSON.stringify(have));
        }
        console.log(line(s), "  approved");
      }
    }
    const runs = join(job, "runs"),
      at = existsSync(runs) && readdirSync(runs).sort().at(-1);
    if (!at) continue;
    const dir = work(join(runs, at)),
      { videos, report } = await made(dir),
      took = JSON.parse(readFileSync(join(runs, at, "took.json"), "utf8"));
    for (const v of videos) {
      console.log(line(v));
      for (const c of v.clipped ?? []) console.log(`  clipped: ${c}`);
    }
    if (report) {
      console.log(
        `report.md: ${report.text.split(/\s+/).length} words, ${report.wrong.length} things wrong`,
      );
      for (const w of report.wrong) console.log(`  ${w}`);
    }
    console.log(`${at}: footage ${took.add} s, work ${took.work} s, $${took.usd.toFixed(2)}`);
    writeFileSync(
      join(runs, at, "score.json"),
      JSON.stringify({ videos, report: report?.wrong, took }, null, 1),
    );
  }
}
