// The page: that it builds, how a matrix is laid out, and where a video stands as it's made, sent back, changed and approved.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { open } from "../../sdk/edit/project.ts";
import { videosOf } from "../../sdk/edit/review.ts";
import { arrange, axes, spoken, summary } from "../../ui/arrange.ts";
import { page } from "../../ui/page.ts";

const root = mkdtempSync(join(tmpdir(), "raea-page-"));
after(() => rmSync(root, { recursive: true, force: true }));

test("the page builds, and is for a browser", async () => {
  const js = await (await page("app.js")).text();
  assert.ok(js.length > 20000 && js.length < 200000, `${js.length} letters`);
  assert.ok(!/node:fs|bun:sqlite/.test(js), "nothing of the server's is in it");
  assert.match(await (await page("")).text(), /app\.js/);
});

test("a matrix: the first factor across, the rest nested down, and one every video shares left out", () => {
  const videos = ["a", "b"].flatMap((opening) =>
    ["x", "y"].flatMap((person) =>
      ["1080x1080", "1080x1920"].map((size) => ({
        id: `${opening}${person}${size}`,
        factors: { type: "ad", opening, person, size },
        versions: [],
        standing: "unmade",
      })),
    ),
  );
  const all = { off: [], hidden: {} },
    m = arrange(videos, all);
  assert.deepEqual(
    axes(videos).map((a) => a.name),
    ["opening", "person", "size"],
  );
  assert.deepEqual([m.columns, m.rows, m.side.map((l) => l.length)], [["a", "b"], 4, [2, 4]]);
  assert.equal(m.side[0][1].size, 2, "a heading covers all its rows");
  assert.ok(m.cells.every((c) => c.videos.length === 1));
  const off = arrange(videos, { ...all, off: ["person"] });
  assert.ok(off.cells.every((c) => c.videos.length === 2) && off.rows === 2);
  assert.equal(arrange(videos, { ...all, hidden: { opening: ["a"] } }).seen.length, 4);
  assert.equal(
    arrange(videos.slice(0, 1), all).cells[0].videos.length,
    1,
    "one video is one square",
  );
  assert.deepEqual(["1080x1920", "1080x1350", "slow"].map(spoken), ["9:16", "4:5", "slow"]);
  assert.equal(summary(videos).text, "Just started");
});

test("where a video stands follows from what was done", async () => {
  const p = open(join(root, "raea.db")),
    sam = { by: "person", who: "sam" },
    agent = { by: "agent", who: "agent" },
    stands = () => videosOf(p).map((v) => v.standing);
  assert.deepEqual(stands(), ["unmade"]);
  const file = join(root, "o.mp4");
  writeFileSync(file, "a video");
  const make = async () => {
      const { parts, pictures } = p.cut();
      return doing(agent, {
        op: "render",
        file: "o.mp4",
        stamp: "",
        head: p.head(),
        for: {},
        length: 1,
        parts,
        pictures,
        files: {},
      });
    },
    doing = async (who, op) => (await p.edit(who, () => [op])).ids[0],
    note = (on) => doing(sam, { op: "note", text: "bigger", shown: 0, for: {}, on });
  const first = await make();
  assert.deepEqual(stands(), ["review"]);
  assert.equal(videosOf(p)[0].versions[0].there, false, "the file isn't the one that was made");
  await doing(sam, { op: "approve", on: first });
  assert.deepEqual(stands(), ["approved"]);
  const said = await note(first);
  assert.deepEqual(stands(), ["changes"], "a comment after a yes sends it back");
  await doing(agent, { op: "answer", note: said, text: "made it bigger" });
  assert.deepEqual(stands(), ["changing"], "answered, and not made again yet");
  const second = await make();
  assert.deepEqual(stands(), ["review"], "a yes to the last one isn't a yes to this one");
  await doing(sam, { op: "approve", on: second });
  assert.deepEqual(stands(), ["approved"]);
  assert.equal(videosOf(p)[0].versions.length, 2);
  p.close();
});
