// What an agent may do when it asks. Whether a real one is held to it is for tests/evals: it costs a real run.
import assert from "node:assert/strict";
import { test } from "node:test";
import { allowed } from "../../sdk/agent.ts";

const run = (command, held) => allowed({ rawInput: { command } }, "/p", held);

test("an agent may run raea, and nothing hidden behind it", () => {
  for (const c of [
    "raea brief",
    "raea keep 1-2 && raea cut | head -20",
    `raea answer 3 'made it; bigger & "x" > y'`,
    `raea answer 3 "a (b); c"`,
    "raea cut 2>&1 | tail -5",
    ["/bin/zsh", "-lc", "raea brief"],
    "/bin/zsh -lc 'raea check scene.tsx'",
    "/bin/bash -lc 'raea render s.tsx o.mp4 2>&1 | tail -5'",
    `/bin/bash -lc "raea answer 3 'it is made'"`,
  ])
    assert.ok(run(c), `${c}`);
  for (const c of [
    "rm -rf x",
    "raea cut; rm x",
    "raea cut\nrm x",
    "raea x > /etc/y",
    "raea x $(rm y)",
    "raea x `rm y`",
    "raea x & rm y",
    "raea cut | sh",
    "raea x | grep a /etc/passwd",
    "raea-x",
    `raea "$(rm x)"`,
    `raea "it's" ; rm x ; raea "it's"`,
    `raea "'$(rm x)'"`,
    `raea "'"; rm x; raea "'"`,
    `raea "a\\"; rm x"`,
    "/bin/zsh -lc 'rm x'",
    "/bin/zsh -lc 'raea cut; rm x'",
    "/bin/zsh -lc 'raea cut' ; rm x",
    "/bin/zsh -lc 'raea cut' 'x'; rm 'x'",
    `/bin/zsh -lc "raea $(rm x)"`,
    `/bin/zsh -lc "raea cut\\"; rm x"`,
    "/tmp/zsh -lc 'raea cut'",
  ])
    assert.ok(!run(c), `${c}`);
});

test("one whose shell is held may run anything in it, and only raea render outside it", () => {
  assert.ok(run("ffmpeg -i a.mp4 b.wav; ls", true));
  assert.ok(run("raea render s.tsx o.mp4 --all 2>&1 | tail -3", true));
  for (const c of [
    "raea render s.tsx o.mp4; rm x",
    "raea check s.tsx; rm x",
    `raea ren"der" s.tsx o.mp4; rm x`,
    "raea ren\\der s.tsx; rm x",
  ])
    assert.ok(!run(c, true), c);
});

test("files are the project's own", () => {
  const at = (path) => allowed({ locations: [{ path }] }, "/p");
  assert.ok(at("/p/a.tsx"));
  for (const f of ["/q/a", "/p/../q", "/pp/a"]) assert.ok(!at(f), f);
  assert.ok(!allowed({}, "/p"), "what can't be told is refused");
});
