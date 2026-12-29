// What must stay true: footage that never leaves the chip looks as it does the other way, and what several videos show is
// made once.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { open, start } from "../../sdk/edit/project.ts";
import { DEVICE, ffmpegNow } from "../../sdk/ffmpeg.ts";
import { apart, upAt } from "../../sdk/lane.ts";
import { shelf } from "../../sdk/pieces.ts";
import { clear } from "./clear.mjs";

const dir = mkdtempSync(join(tmpdir(), "raea-test-")),
  here = (n) => fileURLToPath(new URL(n, import.meta.url)),
  render = (cwd, args, env) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [here("../../sdk/cli.mjs"), "render", ...args],
      { cwd, env: { ...process.env, ...env }, encoding: "utf8" },
    );
    assert.equal(status, 0, stderr);
    return stdout;
  },
  drawn = (said) => [...said.matchAll(/\((\d+) drawn/g)].map((m) => +m[1]);
after(() => clear(dir));

test("boxes that touch are one, and there are never more than fit", () => {
  assert.deepEqual(
    apart([
      [0, 0, 10, 10],
      [5, 5, 20, 20],
      [40, 0, 50, 10],
    ]),
    [
      [0, 0, 20, 20],
      [40, 0, 50, 10],
    ],
  );
  // the one between them only touches what the first two come to together
  assert.equal(
    apart([
      [0, 0, 10, 10],
      [20, 0, 30, 10],
      [5, 5, 25, 8],
    ]).length,
    1,
  );
  const many = Array.from({ length: 9 }, (_, i) => [i * 20, 0, i * 20 + 10, 10]);
  assert.equal(apart(many, 4).length, 4);
  assert.equal(apart([], 4).length, 0);
});

test("each page comes up at its own frame", () => {
  for (const at of [[0], [0, 1, 2, 3], [0, 12, 13, 40], [7, 9]]) {
    const up = new Function("N", "gte", `return ${upAt(at)}`);
    assert.deepEqual(
      at.map((_, n) => up(n, (a, b) => +(a >= b))),
      at,
    );
  }
});

test("one of several renders makes a piece, unless it has stopped", () => {
  const was = process.env.RAEA_TOGETHER;
  try {
    process.env.RAEA_TOGETHER = "these";
    const [a, b] = [shelf(join(dir, "shelf")), shelf(join(dir, "shelf"))];
    assert.ok(a.mine("x.mp4"));
    assert.ok(!b.mine("x.mp4"), "the other is at it");
    assert.ok(b.mine("y.mp4"));
    a.tidy();
    b.tidy();
    assert.ok(!existsSync(a.at("x.mp4.these")), "nothing is left lying there");
    writeFileSync(a.at("z.mp4.these"), "");
    assert.ok(!a.mine("z.mp4"));
    utimesSync(a.at("z.mp4.these"), new Date(0), new Date(0));
    assert.ok(a.mine("z.mp4"), "it hasn't been heard of for a while");
    // what goes while it's being looked at
    symlinkSync(a.at("gone"), a.at("w.mp4.these"));
    a.tidy();
  } finally {
    if (was === undefined) delete process.env.RAEA_TOGETHER;
    else process.env.RAEA_TOGETHER = was;
  }
});

test("what several videos show is drawn once, though they're made side by side", () => {
  const space = join(dir, "space");
  mkdirSync(join(space, "factors"), { recursive: true });
  writeFileSync(join(space, "factors/offer.csv"), "offer,color\na,#ff0000\nb,#00ff00\nc,#0000ff\n");
  writeFileSync(
    join(space, "s.tsx"),
    `import { film, Part, useFactor } from "raea"; export default film({ width: 64, height: 64, fps: 30, frames: 180, view: () => { const o = useFactor("offer"); return <><Part from={0} frames={120}><div style={{ width: 64, height: 64, background: "#fff" }} /></Part><Part from={120} frames={60}><div style={{ width: 64, height: 64, background: o.color }} /></Part></>; } });`,
  );
  open(start(space), space).close();
  const said = render(space, ["s.tsx", "o.mp4", "--all"]);
  // the first two seconds, which the next two show again, and each one's own end
  assert.equal(
    drawn(said).reduce((a, b) => a + b),
    60 + 3 * 60,
  );
  for (const [name, at] of [
    ["a", 0],
    ["b", 1],
    ["c", 2],
  ]) {
    const [white, own] = [1, 5].map((t) =>
      ffmpegNow([
        ..."-ss".split(" "),
        `${t}`,
        "-i",
        join(space, `o-${name}.mp4`),
        ..."-frames:v 1 -pix_fmt rgb24 -f rawvideo -".split(" "),
      ]),
    );
    assert.ok(Math.min(...white.subarray(0, 3)) > 240);
    assert.ok(own[at] > 200 && own[(at + 1) % 3] < 60, name);
  }
});

test("footage that stays on the chip looks as it does the other way", {
  skip: !DEVICE && "there's no Intel or AMD chip here",
}, () => {
  copyFileSync(here("films/pages.tsx"), join(dir, "pages.tsx"));
  ffmpegNow([
    ..."-f lavfi -i testsrc2=s=1280x736:r=30:d=4 -vf format=yuv420p".split(" "),
    ..."-c:v libx264 -preset ultrafast -crf 12".split(" "),
    ..."-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv".split(" "),
    join(dir, "clip.mp4"),
  ]);
  const quick = render(dir, ["pages.tsx", "quick.mp4"]),
    other = render(dir, ["pages.tsx", "other.mp4"], { RAEA_VIDEO_DEVICE: "" });
  assert.match(quick, /105 drawn, 105 without leaving/);
  assert.doesNotMatch(other, /without leaving/);
  const [a, b] = ["quick", "other"].map((n) =>
      ffmpegNow([
        "-i",
        join(dir, `${n}.mp4`),
        ..."-vf scale=160:92:flags=area -pix_fmt yuv444p -f rawvideo -".split(" "),
      ]),
    ),
    size = 160 * 92 * 3;
  assert.equal(a.length, 105 * size);
  assert.equal(b.length, a.length);
  for (let f = 0; f < 105; f++) {
    let off = 0;
    for (let i = f * size; i < (f + 1) * size; i++) off += (a[i] - b[i]) ** 2;
    const alike = 10 * Math.log10(65025 / (off / size + 1e-9));
    assert.ok(alike > 32, `frame ${f} is only ${alike.toFixed(1)} dB alike`);
  }
});
