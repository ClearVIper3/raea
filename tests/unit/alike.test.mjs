import { expect, test } from "bun:test";
import { copies, near } from "../../sdk/alike.ts";
import { muddled, overlap } from "../../sdk/edit/learned.ts";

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
