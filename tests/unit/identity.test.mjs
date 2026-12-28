// Who a link is of, how its posts did against its own usual, and the sign-ins: all without asking anyone outside.
import assert from "node:assert/strict";
import {
  chmodSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import {
  begin,
  best,
  cited,
  linked,
  pictured,
  postsOf,
  scored,
  spent,
  watching,
  worth,
} from "../../sdk/identity.ts";
import { open } from "../../sdk/edit/project.ts";
import { ffmpeg } from "../../sdk/ffmpeg.ts";
import { signedIn, signIn, signInCode } from "../../sdk/signin.ts";

const root = mkdtempSync(join(tmpdir(), "raea-identity-")),
  DAY = 86400e3,
  now = Date.UTC(2027, 0, 1);
after(() => rmSync(root, { recursive: true, force: true }));

test("a link is a site, an app or a channel, and nothing else", () => {
  assert.deepEqual(linked("www.acme.com/about?x=1"), { site: "acme.com" });
  assert.deepEqual(linked("https://apps.apple.com/us/app/acme/id123"), { app: "123" });
  assert.deepEqual(linked("https://play.google.com/store/apps/details?id=com.acme"), {
    play: "com.acme",
  });
  assert.deepEqual(linked("https://www.tiktok.com/@acme/video/1"), {
    on: "tiktok",
    handle: "acme",
  });
  assert.deepEqual(linked("instagram.com/acme/"), { on: "instagram", handle: "acme" });
  for (const no of ["acme", "http://localhost", "https://instagram.com/p/xyz", "https://a b"])
    assert.throws(() => linked(no), no);
});

test("a link makes one place, and never takes someone else's", () => {
  assert.equal(begin(root, "https://apps.apple.com/us/app/acme-run/id123"), "acme-run");
  assert.equal(begin(root, "acme.com"), "acme");
  assert.equal(begin(root, "acme.com"), "acme", "the same link is the same place");
  assert.throws(() => begin(root, "acme.org"), /already/);
});

test("a post is measured against its own account, an ad by how long it ran", () => {
  const video = (id, views, days, likes = views / 10) => ({
      id,
      caption: "x",
      views,
      likes,
      createdUtc: (now - days * DAY) / 1000,
    }),
    posts = postsOf("tiktok", {
      data: {
        videos: [
          ...[100, 100, 100, 100, 100].map((v, i) => video(`${i}`, v, 30)),
          video("big", 400, 30),
          video("new", 9000, 2),
        ],
      },
    }),
    by = Object.fromEntries(scored(posts, now).map((p) => [p.id, p]));
  assert.equal(by["tiktok-big"].says, "4.0× its usual views");
  assert.ok(Math.abs(by["tiktok-big"].score - 2) < 1e-9, "four times seen, and liked as often");
  assert.equal(by["tiktok-new"].score, undefined, "too new to say");
  assert.equal(best(scored(posts, now), false, 1)[0].id, "tiktok-big");

  const ad = (id, days, active, text = id) => ({
      id,
      text,
      active,
      startDate: (now - days * DAY) / 1000,
      endDate: now / 1000,
    }),
    ads = scored(
      postsOf("ads", {
        data: { ads: [ad("a", 1), ad("b", 2), ad("c", 3), ad("d", 4), ad("long", 90, true)] },
      }),
      now,
    );
  assert.equal(ads.at(-1).score, 1, "it outlasted every one that ended");
  assert.equal(ads.at(-1).says, "Running 90 days");
  assert.equal(ads[0].score, undefined, "three others aren't enough to say");
  const twice = postsOf("ads", {
    data: { ads: [ad("a", 9, true, "same"), ad("b", 5, true, "same")] },
  });
  assert.deepEqual(
    best(twice, true, 5).map((p) => p.id),
    ["ads-a"],
    "the same ad once",
  );
});

test("whom a space watches is shown with its logo and what it posted, once it's been read", () => {
  const space = join(root, "cedar"),
    at = join(space, "research/oak");
  mkdirSync(join(at, "posts"), { recursive: true });
  writeFileSync(
    join(space, "space.md"),
    "---\nwatch: [https://oak.example, https://elm.example]\n---\n",
  );
  assert.deepEqual(watching(join(root, "nowhere")), []);
  writeFileSync(
    join(at, "identity.md"),
    "---\nname: Oak\nlink: https://oak.example\nlogo: logo.png\n---\n",
  );
  writeFileSync(join(at, "posts/a.jpg"), "");
  assert.deepEqual(watching(space), [
    {
      name: "oak",
      title: "Oak",
      link: "https://oak.example",
      logo: "logo.png",
      posts: ["posts/a.jpg"],
    },
  ]);
});

test("the pages worth reading are its own", () => {
  const md =
    "[a](/collections/all) [b](https://acme.com/pages/about-us#x) [c](https://other.com/about) [d](/cart) [e](/policies/x)";
  assert.deepEqual(worth(md, "acme.com"), [
    "https://acme.com/pages/about-us",
    "https://acme.com/collections/all",
  ]);
});

test("what's cited has to have been found", () => {
  const dir = join(root, "identities", "acme");
  writeFileSync(join(dir, "found.json"), JSON.stringify({ posts: [{ id: "tiktok-1" }] }));
  writeFileSync(join(dir, "found.md"), "## Do\n- This [tiktok-1] and that [tiktok-2].\n");
  cited(dir);
  assert.equal(readFileSync(join(dir, "found.md"), "utf8"), "## Do\n- This [tiktok-1] and that.\n");
});

test("what's been spent this month, by what it was for", () => {
  const at = new Date().toISOString();
  writeFileSync(
    join(root, "spent.csv"),
    `2020-01-01T00:00:00Z,acme,old,9\n${at},acme,a page,0.5\n${at},acme,its ads,0.25\n`,
  );
  assert.deepEqual(spent(root), { acme: 0.75 });
});

test("an agent signs in with the code its page shows, and a wrong one says so", async () => {
  const bin = join(root, "bin"),
    path = process.env.PATH;
  mkdirSync(bin);
  // stands in for Claude Code: it prints its page as that does, and takes one code
  writeFileSync(
    join(bin, "claude"),
    `#!/bin/sh
if [ "$2" = status ]; then test -f "${root}/in" && echo '{"email":"sam@acme.com"}'; exit $?; fi
printf 'visit:\\n\\033]8;;https://claude.ai/oauth/authorize?state=x\\007https://claude.ai/oauth/authorize?state=x\\033]8;;\\007\\nPaste code > '
read code; if [ "$code" = right-code-1 ]; then touch "${root}/in"; else echo 'Invalid code'; exit 1; fi
`,
  );
  chmodSync(join(bin, "claude"), 0o755);
  process.env.PATH = `${bin}:${path}`;
  try {
    const go = async (code) => {
      let ended;
      const over = new Promise((r) => (ended = r)),
        { link } = await signIn("claude", ended);
      assert.equal(link, "https://claude.ai/oauth/authorize?state=x");
      signInCode("claude", code);
      return over;
    };
    assert.equal(await signedIn("claude"), undefined);
    assert.match(await go("wrong-code-1"), /Invalid code/);
    assert.equal(await go("right-code-1"), undefined);
    assert.equal(await signedIn("claude"), "sam@acme.com");
    assert.throws(() => signInCode("claude", "right-code-1"), /ended/);
  } finally {
    process.env.PATH = path;
  }
});

test("a space's own videos are pictured for sorting, and a report beside them isn't", async () => {
  const space = join(root, "birch"),
    dir = join(space, "ideas");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(space, "space.md"), "---\nname: Birch\n---\n");
  writeFileSync(join(dir, "brief.md"), "Anything.");
  writeFileSync(join(dir, "report.md"), "# What to try");
  await ffmpeg([..."-f lavfi -i testsrc=s=90x160:d=1".split(" "), join(dir, "a.mp4")]);
  const p = open(join(space, "raea.db"), dir);
  for (const file of ["report.md", "a.mp4"]) {
    const { size, mtimeMs } = statSync(join(dir, file));
    p.edit({ by: "agent", who: "raea" }, () => [
      {
        op: "render",
        file,
        stamp: `${size} ${mtimeMs}`,
        head: 0,
        for: { kind: file },
        length: 1,
        pictures: [],
        parts: [],
        files: {},
      },
    ]);
  }
  p.close();
  await pictured(space);
  assert.deepEqual(readdirSync(join(space, "research/own/ideas")), ["a.mp4.jpg"]);
});
