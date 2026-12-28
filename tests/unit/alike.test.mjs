import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copies, keep, like, near } from "../../sdk/alike.ts";
import { muddled, overlap } from "../../sdk/edit/learned.ts";
import { gate } from "../../sdk/outside.ts";

test("an ad's copies are found, and something posted twice isn't one", () => {
  const v = (...x) => Float32Array.from(x),
    seen = new Map([
      ["ads-1", v(100, 0, 5)],
      ["ads-2", v(99, 4, 5)],
      ["ads-3", v(0, 100, 0)],
      ["tiktok-1", v(100, 0, 5)],
      ["tiktok-2", v(100, 0, 5)],
    ]),
    posts = [...seen.keys(), "ads-4"].map((id) => ({ id, on: id.split("-")[0] }));
  expect(near(v(1, 0), v(2, 0))).toBeCloseTo(1);
  expect([...copies(posts, seen)]).toEqual([["ads-2", "ads-1"]]);
});

test("two factors that say the same are told apart from two that don't", () => {
  const posts = Array.from({ length: 60 }, (_, i) => ({
      opening: ["joke", "price", "dog"][i % 3],
      mood: ["funny", "plain", "sweet"][i % 3],
      voice: ["news", "friend"][i % 2],
    })),
    means = (...l) => Object.fromEntries(l.map((v) => [v, {}])),
    known = {
      opening: means("joke", "price", "dog", "screen"),
      mood: means("funny", "plain", "sweet"),
      voice: means("news", "friend"),
    };
  expect(overlap(posts, "opening", "mood")).toBeGreaterThan(0.95);
  expect(overlap(posts, "opening", "voice")).toBeLessThan(0.1);
  expect(muddled(posts, known, [])).toEqual([
    "opening=screen has 0 posts: it takes three to be worth a value of its own",
    expect.stringMatching(/^opening and mood mostly say the same/),
  ]);
  expect(muddled(posts, { ...known, mood: {} }, [{ opening: "screen" }])[0]).toBe(
    "opening and mood mostly say the same (1.00 of 1): keep the one that's more use to somebody planning a video, or make one of them",
  );
});

test("the index says the same as reading them all, and is only ever the workspace's own", async () => {
  const root = mkdtempSync(join(tmpdir(), "raea-alike-")),
    [here, there] = ["pond/research/duck", "field/research/goat"].map((d) => join(root, d)),
    line = (id, ...v) => `${id},${Buffer.from(Int8Array.from(v).buffer).toString("base64")}\n`,
    kept = new Map(),
    asked = [],
    was = { ...process.env },
    others = Bun.serve({
      port: 0,
      async fetch(req) {
        const { pathname } = new URL(req.url),
          is = await req.json();
        asked.push(pathname);
        if (!pathname.endsWith("/query")) {
          for (const r of is.upsert_rows) kept.set(r.id, r);
          return Response.json({ status: "OK" });
        }
        const rows = [...kept.values()]
          .filter((r) => is.filters[2].includes(r.folder))
          .sort((a, b) => near(is.rank_by[2], b.vector) - near(is.rank_by[2], a.vector));
        return Response.json({ rows: rows.slice(0, is.limit).map(({ post }) => ({ post })) });
      },
    });
  try {
    for (const d of [here, there]) mkdirSync(d, { recursive: true });
    writeFileSync(
      join(here, "alike.csv"),
      line("a", 100, 0) + line("b", 0, 100) + line("c", 90, 20) + line("d", 50, 50),
    );
    writeFileSync(join(there, "alike.csv"), line("e", 100, 1));
    delete process.env.TURBOPUFFER_API_KEY;
    const read = await like("a", [here]);
    expect(read).toEqual(["c", "d", "b"]);
    Object.assign(process.env, {
      RAEA_OUTSIDE: `${others.url}`.replace(/\/$/, ""),
      TURBOPUFFER_API_KEY: "test",
    });
    for (const d of [here, there, here]) await keep(d);
    expect(kept.size).toBe(5);
    expect(await like("a", [here])).toEqual(read);
    expect(await like("a", [here], undefined, 2)).toEqual(["c", "d"]);
    expect(new Set(asked)).toEqual(new Set(["/index/raea-mine", "/index/raea-mine/query"]));
    const door = gate("pond"),
      to = (path, method = "POST") =>
        door(
          new Request(`http://door/index/${path}`, {
            method,
            ...(method === "POST" && { body: "{}" }),
          }),
        );
    for (const path of ["raea-field/query", "../raea-field", "query/../raea-field", ""])
      expect((await to(path)).status).toBe(404);
    expect((await to("query", "GET")).status).toBe(404);
  } finally {
    for (const k of ["RAEA_OUTSIDE", "TURBOPUFFER_API_KEY"])
      if (was[k] === undefined) delete process.env[k];
      else process.env[k] = was[k];
    others.stop(true);
    rmSync(root, { recursive: true, force: true });
  }
});
