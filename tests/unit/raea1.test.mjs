// What was made in raea 1 is found and played, and nothing of it is touched.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { clear } from "./clear.mjs";

const top = mkdtempSync(join(tmpdir(), "raea-one-")),
  home = join(top, "home"),
  cloud = join(top, "chosen", "local-cloud"),
  id = (n) => `file-${`${n}`.padStart(24, "0")}`,
  was = process.env.RAEA_HOME;
after(() => {
  if (was) process.env.RAEA_HOME = was;
  else delete process.env.RAEA_HOME;
  clear(top);
});

test("raea 1's finished videos are listed under their projects, and only read", async () => {
  mkdirSync(home);
  writeFileSync(join(home, "app-prefs.json"), JSON.stringify({ workFolder: join(top, "chosen") }));
  mkdirSync(join(cloud, "account"), { recursive: true });
  mkdirSync(join(cloud, "files", "bots", "cutter"), { recursive: true });
  for (const [n, contentType, filename] of [
    [1, "video/mp4", "film.mp4"],
    [2, "video/mp4", "footage.mp4"],
    [3, "image/png", "still.png"],
  ]) {
    const at = join(cloud, "files", "bots", "cutter", id(n));
    writeFileSync(at, `bytes ${n}`);
    writeFileSync(
      `${at}.r2meta.json`,
      JSON.stringify({ httpMetadata: { contentType }, customMetadata: { filename } }),
    );
  }
  writeFileSync(join(cloud, "account", "broken.sqlite"), "not one");
  const file = join(cloud, "account", "oak.sqlite"),
    db = new DatabaseSync(file);
  db.exec("CREATE TABLE projects (id TEXT PRIMARY KEY, body TEXT)");
  const put = db.prepare("INSERT INTO projects VALUES (?, ?)");
  put.run(
    "a",
    JSON.stringify({
      title: "Oak opens",
      created_at: 2,
      attachments: [{ file: id(2) }],
      reports: [{ files: [id(1), id(3), id(2), id(9)] }],
    }),
  );
  put.run("b", JSON.stringify({ title: "Never finished", created_at: 3, reports: [] }));
  db.close();
  const before = readFileSync(file);
  process.env.RAEA_HOME = home;
  const { old, olds } = await import("../../sdk/raea1.ts?here");
  assert.deepEqual(olds(), [
    { name: "Oak opens", at: 2000, videos: [{ id: id(1), name: "film.mp4" }] },
  ]);
  assert.equal(readFileSync(old(id(1)), "utf8"), "bytes 1");
  assert.equal(old("../../../secret"), undefined);
  assert.equal(old(id(3)), undefined, "it isn't a video");
  assert.deepEqual(readFileSync(file), before);
});
