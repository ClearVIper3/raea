import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { command } from "../../sdk/edit/commands.ts";
import { goalOf, judge, standing } from "../../sdk/edit/learned.ts";
import { open, start } from "../../sdk/edit/project.ts";

const ad = (opening, spend, sales) => ({ name: opening, factors: { opening }, spend, sales });

test("a goal is a count over another, as it's typed", () => {
  expect(goalOf("cost per purchase 28")).toMatchObject({ at: 28, low: true });
  expect(goalOf("Cost per purchase $28").say(9.5)).toBe("$9.50");
  expect(goalOf("click rate 1.2%").at).toBeCloseTo(0.012);
  expect(goalOf("return on spend 2.5").say(2.5)).toBe("2.5×");
  for (const no of [undefined, "", "good vibes", "cost per smile 3"])
    expect(goalOf(no)).toBeUndefined();
});

test("one lucky ad proves nothing, and several that agree do", () => {
  const goal = goalOf("cost per purchase 30"),
    guess = judge(
      [
        ...[400, 420, 380, 410].map((s) => ad("price", s, 40)),
        ...[900, 950, 1000, 980].map((s) => ad("joke", s, 10)),
        ad("story", 100, 20),
      ],
      goal,
    );
  expect(guess({ opening: "price" })).toMatchObject({ ads: 4, call: "works" });
  expect(guess({ opening: "price" }).at).toBeWithin(8, 16);
  expect(guess({ opening: "joke" }).call).toBe("not");
  expect(guess({ opening: "story" })).toMatchObject({ ads: 1, call: "early" });
  expect(guess({ opening: "never" }).ads).toBe(0);
});

test("a space's three layers come together, and an agent is told only what's sure", async () => {
  const at = mkdtempSync(join(tmpdir(), "raea-learned-")),
    put = (file, text) => {
      mkdirSync(join(at, "space", file, ".."), { recursive: true });
      writeFileSync(join(at, "space", file), text);
    };
  try {
    put("space.md", "---\ngoal: cost per purchase 30\nwatch: [rival.example]\n---\n");
    put("may/brief.md", "Four ads.\n");
    put("factors/opening.csv", 'value,means,also\nprice,"What it costs, first",money; cost\n');
    put("research/rival/identity.md", "---\nname: Rival\n---\n");
    put(
      "research/rival/found.json",
      JSON.stringify({ posts: [{ id: "tiktok-1", url: "https://x", text: "$9!", score: 3 }] }),
    );
    put("research.csv", "id,opening\ntiktok-1,price\ntiktok-gone,joke\n");
    put(
      "results.csv",
      `name,opening,who,spend,sales\n${["a", "b", "c", "d"].map((n) => `${n},price,${n < "c" ? "host" : "nobody"},"$1,200",100`).join("\n")}\ne,joke,host,50,1\n`,
    );
    open(start(join(at, "space")), join(at, "space")).close();
    put("own.csv", "video,opening\nmay/a.mp4,price\n");
    const got = await command("learn", [], { person: "sam" }, join(at, "space"));
    expect(got.meanings.opening.price).toEqual({
      means: "What it costs, first",
      also: "money; cost",
    });
    expect(got.research).toMatchObject([{ who: "Rival", factors: { opening: "price" }, score: 3 }]);
    expect(got.results[0]).toMatchObject({
      spend: 1200,
      sales: 100,
      factors: { opening: "price" },
    });
    expect(got.own).toEqual({ "may/a.mp4": { opening: "price" } });
    // price with a host works too, but that says nothing price alone doesn't
    expect(got.known.join()).not.toContain(" with ");
    expect(got.known[0]).toStartWith("opening price works: $12 a purchase, from 4 videos");
    const brief = await command("brief", [], { person: "sam" }, join(at, "space", "may"));
    expect(brief.known).toEqual(got.known);
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
});

test("what does well is what does for more than one brand, over each one's own usual", () => {
  const post = (id, who, score, opening) => ({ id, who, score, factors: { opening } }),
    research = [
      post("tiktok-1", "Oak", 3, "question"),
      post("tiktok-2", "Oak", 2, "question"),
      post("instagram-3", "Elm", 1.5, "question"),
      ...[9, 9, 9].map((n, i) => post(`tiktok-x${i}`, "Oak", n, "price")),
      post("tiktok-4", "Oak", 0.5, "dog"),
      post("tiktok-5", "Elm", 0.4, "dog"),
      post("tiktok-6", "Elm", 0.6, "dog"),
      // how long an ad ran is another kind of number
      post("ads-7", "Elm", 1, "dog"),
    ],
    is = standing({ research, results: [] });
  expect([is.posts, is.brands, is.results]).toEqual([10, 2, 0]);
  expect(is.good).toEqual([{ name: "opening", value: "question", who: 2, times: 2 }]);
  expect(standing({ research: [], results: [] }).good).toEqual([]);
});
