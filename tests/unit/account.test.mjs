// Somebody's account, against a stand-in for its service: they sign in by a page, a plan has what it says, a link's
// comments come back once, and a copy brings back what's gone without touching what's there.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { clear } from "./clear.mjs";

const top = mkdtempSync(join(tmpdir(), "raea-account-")),
  root = join(top, "work"),
  PASS = "a-pass-of-forty-letters-or-so-0123456789",
  was = { ...process.env },
  blobs = new Map(),
  links = [],
  sets = [];
let paid = false,
  challenge,
  backups = [];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const service = Bun.serve({
  port: 0,
  async fetch(req) {
    const { pathname: p, searchParams: q } = new URL(req.url),
      at = `${req.method} ${p}`;
    if (p.startsWith("/blob/")) {
      const id = p.slice(6);
      if (req.method === "GET") return new Response(blobs.get(id));
      const b = Buffer.from(await req.arrayBuffer());
      assert.equal(sha(b), id);
      blobs.set(id, b);
      return new Response("", { headers: { etag: "x" } });
    }
    const body = req.method === "GET" ? {} : await req.json();
    if (at === "POST /auth/desktop/token") {
      if (createHash("sha256").update(body.verifier).digest("base64url") !== challenge)
        return Response.json({ message: "that isn't who started it" }, { status: 400 });
      return Response.json({ token: PASS, device: "d1", user: { email: "ann@oak.example" } });
    }
    if (req.headers.get("authorization") !== `Bearer ${PASS}`)
      return Response.json({}, { status: 401 });
    if (at === "GET /v1/billing")
      return Response.json({
        voice: { plan: paid ? "studio" : "free", included: paid ? 300 : 0, unlimited: false },
        pool: { included_cents: paid ? 2000 : 0 },
        included: { publish: paid, share: paid, storage_gb: paid ? 1000 : 0 },
        usage: { storage_bytes: 0 },
      });
    if (at === "POST /v1/storage/uploads")
      return Response.json(
        blobs.has(body.sha256) ? { exists: true } : { url: `${service.url}blob/${body.sha256}` },
      );
    if (at === "GET /v1/storage/backups") return Response.json({ backups });
    if (at === "POST /v1/storage/backups")
      backups = [{ device: "d1", manifest: body.sha256, name: "here", at: 1, bytes: body.bytes }];
    if (at.startsWith("GET /v1/storage/blobs/"))
      return Response.json({ url: `${service.url}blob/${p.split("/").at(-1)}` });
    if (at === "POST /v1/review-links") {
      let l = links.find((l) => l.item === body.item);
      if (!l)
        links.push((l = { ...body, id: `l${links.length}`, state: "live", version: { n: 0 } }));
      l.version.n++;
      Object.assign(l, { url: `https://links.example/${l.id}`, guest_comments: 0 });
      return Response.json(l);
    }
    if (at === "GET /v1/review-links") return Response.json({ links });
    if (at.startsWith("GET /v1/review-links/"))
      return Response.json({
        comments: [
          {
            id: "c1",
            guest: true,
            version: 1,
            name: "Kim",
            body: "Bigger",
            t: 0.5,
            x: 0.5,
            y: 0.3,
          },
          { id: "c2", guest: true, version: 1, name: "Kim", body: "Approved v1" },
          { id: "c3", guest: false, version: 1, name: "Ann", body: "Ours" },
        ],
      });
    if (at === "GET /v1/review-sets") return Response.json({ sets });
    if (at === "POST /v1/review-sets") {
      sets.push({
        id: `s${sets.length}`,
        url: `https://links.example/s${sets.length}`,
        state: "live",
        links: body.links,
      });
      return Response.json(sets.at(-1));
    }
    if (at === "POST /v1/lookups")
      return Response.json({ message: "that comes with Pro" }, { status: 402 });
    assert(/^(DELETE|POST) /.test(at), at);
    return Response.json({ q: `${q}` });
  },
});
Object.assign(process.env, {
  RAEA_APP: "2.0.0",
  RAEA_HOME: join(top, "home"),
  RAEA_KEYCHAIN: `raea-test-${process.pid}`,
  RAEA_API: `${service.url}`.slice(0, -1),
  RAEA_MACHINE_ID: "test",
  XDG_DATA_HOME: join(top, "data"),
});
const account = await import("../../sdk/account.ts?here");
before(() => {
  mkdirSync(join(root, "oak"), { recursive: true });
  writeFileSync(join(root, "oak/space.md"), "Oak");
  writeFileSync(join(root, "oak/film.mp4"), "a film");
  writeFileSync(join(root, "oak/other.mp4"), "another");
});
after(async () => {
  await account.leave();
  service.stop(true);
  for (const k of Object.keys(process.env)) if (!(k in was)) delete process.env[k];
  Object.assign(process.env, was);
  clear(top);
});

test("they sign in by a page, and only from the one that was opened here", async () => {
  assert.equal(account.mine(), undefined);
  const start = async () =>
    new URL((await account.begin("google", "http://localhost/back", () => {})).link).searchParams;
  let q = await start();
  challenge = q.get("challenge");
  await assert.rejects(
    account.back(new URLSearchParams({ state: "x", code: "1" })),
    /somewhere else/,
  );
  q = await start();
  await assert.rejects(
    account.back(new URLSearchParams({ state: q.get("state"), code: "1" })),
    /isn't who started it/,
  );
  q = await start();
  challenge = q.get("challenge");
  await account.back(new URLSearchParams({ state: q.get("state"), code: "1" }));
  assert.equal(account.mine().user.email, "ann@oak.example");
  assert(!readFileSync(join(top, "home/account.json"), "utf8").includes(PASS), "it's in no file");
});

test("a plan has what it says, and what it hasn't is said in words", async () => {
  assert.deepEqual(["voice", "monid", "seen"].map(account.covers), [false, false, false]);
  assert.equal(account.mine().has.links, false);
  const no = await account.stand(
    "monid",
    "run",
    new Request("http://x", { method: "POST", body: "{}" }),
  );
  assert.deepEqual([no.status, await no.json()], [402, { error: "that comes with Pro" }]);
  paid = true;
  await account.look();
  assert.deepEqual(["voice", "monid", "seen"].map(account.covers), [true, true, true]);
  assert.equal(account.mine().has.voice, 300);
});

test("a link has every video, stays the same, and what's said by it comes back once", async () => {
  const videos = ["film", "other"].map((name, i) => ({
      id: i + 1,
      name,
      file: join(root, `oak/${name}.mp4`),
    })),
    first = await account.share({ key: "oak/film", project: "oak/film", title: "Oak" }, videos);
  assert.deepEqual(first.sent, { "l0/1": 1, "l1/1": 2 });
  const again = await account.share(
    { key: "oak/film", project: "oak/film", title: "Oak", was: first.link },
    videos,
  );
  assert.equal(again.link, first.link);
  Object.assign(links[0], { guest_comments: 2, approved: { by: "Kim", at: 5, version: 1 } });
  const said = await account.heard();
  assert.deepEqual(
    said.map((h) => [h.of, h.who, h.text, h.at]),
    [
      ["l0/1", "Kim", "Bigger", 0.5],
      ["l0/1", "Kim", undefined, undefined],
    ],
  );
  assert.deepEqual(await account.heard(), [], "and not again");
});

test("a copy brings back what's gone, and leaves what's here", async () => {
  const files = ["oak/space.md", "oak/film.mp4"];
  await account.copy(root, files, () => assert.fail("there's no database"));
  assert.equal(account.copied(root).wrong, undefined);
  rmSync(join(root, "oak/film.mp4"));
  writeFileSync(join(root, "oak/space.md"), "Oak, changed since");
  const [{ list }] = await account.computers();
  assert.equal(await account.restore(root, list), 1);
  assert.equal(readFileSync(join(root, "oak/film.mp4"), "utf8"), "a film");
  assert.equal(readFileSync(join(root, "oak/space.md"), "utf8"), "Oak, changed since");
  // one that's damaged isn't put there, nor one whose name leads out
  rmSync(join(root, "oak/film.mp4"));
  blobs.set(sha("a film"), Buffer.from("not it"));
  await assert.rejects(account.restore(root, list), /damaged/);
  assert(!existsSync(join(root, "oak/film.mp4")));
  const bad = JSON.stringify({ files: [{ path: "../out.md", size: 1, sha256: sha("Oak") }] });
  blobs.set(sha(bad), Buffer.from(bad));
  assert.equal(await account.restore(root, sha(bad)), 0);
  assert(!existsSync(join(top, "out.md")));
});
