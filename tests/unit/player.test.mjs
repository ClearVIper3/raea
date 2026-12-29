// What must stay true of raea in a browser: it draws what a render draws, keeps to its clock, takes a changed film where the
// last one was, and gives a film's code nothing but the files it was bundled with.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bundle } from "../../player/build.ts";
import { CHROME, chrome } from "../../player/chrome.ts";
import { serve } from "../../player/try.ts";
import { clear } from "./clear.mjs";

const here = (n) => fileURLToPath(new URL(n, import.meta.url)),
  dir = realpathSync(mkdtempSync(join(tmpdir(), "raea-player-test-"))),
  at = (n) => join(dir, n),
  shapes = here("films/shapes.tsx"),
  ffmpeg = (...a) =>
    execFileSync("ffmpeg", ["-nostdin", "-v", "error", "-y", ...a], { maxBuffer: 1 << 28 });
/** Every pixel of a film's frame, as a render has it. */
const rendered = (film, frame, png) => {
  execFileSync(process.execPath, [
    here("../../sdk/cli.mjs"),
    "render",
    film,
    png,
    "--at",
    `f${frame}`,
  ]);
  return ffmpeg("-i", png, "-f", "rawvideo", "-pix_fmt", "rgba", "-");
};
/** How far two pictures are apart: the mean of every colour's difference, and the share of them that differ by much. */
const apart = (a, b) => {
  let sum = 0,
    much = 0;
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    sum += d;
    much += d > 12;
  }
  return { mean: sum / a.length, much: much / a.length };
};
const footage = at("footage.tsx");

before(() => {
  const from = ["-f", "lavfi", "-i"],
    colours = ["-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_trc", "bt709"];
  ffmpeg(
    ...[...from, "gradients=s=1280x720:r=30:d=4:speed=0.05:seed=4", ...from, "sine=300:d=4"],
    ...["-c:v", "libx264", ...colours, "-color_primaries", "bt709", "-c:a", "aac", at("clip.mp4")],
  );
  writeFileSync(
    footage,
    `import { film, Part, useFrame } from "raea";
import clip from "./clip.mp4";
export default film({ width: 360, height: 640, frames: 90, view: () => {
  const frame = useFrame();
  return <>
    <Part from={0} frames={40}><video src={clip} start={0.5} zoom={1 + frame() / 200} style={{ width: 360, height: 640 }} /></Part>
    <Part from={40} frames={50}><video src={clip} start={2} style={{ width: 360, height: 640 }} /></Part>
    <div style={{ position: "absolute", top: 60, width: 360, textAlign: "center", fontSize: 40, color: "#fff" }}>Fresh</div>
  </>;
} });`,
  );
});
after(() => clear(dir));

test("a bundle is a film's own code, and says nothing of this computer", async () => {
  const flat = await bundle(footage),
    whole = await bundle(shapes),
    game = await bundle(here("films/crates.tsx"));
  assert.ok(flat.bundle.code.length < 5000, "the engine isn't in it");
  assert.deepEqual(
    [flat, whole, game].map((b) => [b.bundle.flat, b.bundle.keeps]),
    [
      [true, false],
      [false, false],
      [false, true],
    ],
  );
  assert.ok(!JSON.stringify(flat.bundle).includes(dir));
  assert.deepEqual([...flat.files.values()], [at("clip.mp4")]);
});

const packages = process.env.RAEA_PLAYER_PACKAGES ?? here("../../node_modules"),
  missing =
    (!CHROME && "there's no Chrome") ||
    (!existsSync(join(packages, "mediabunny")) && "Mediabunny isn't among raea's packages yet");
describe("in Chrome", { skip: missing || false }, () => {
  /** A film in the player, and what can be asked of it. */
  const playing = async (film, options, use) => {
    const s = await serve(film, options),
      c = await chrome(`${s.url}?empty`);
    const picture = async () =>
      Buffer.from(
        await c.run(`(async () => {
          const { data } = await player.ask("picture"); let s = "";
          for (let i = 0; i < data.length; i += 32768) s += String.fromCharCode(...data.subarray(i, i + 32768));
          return btoa(s);
        })()`),
        "base64",
      );
    try {
      await c.run(
        `(async () => { while (!window.bundle) await new Promise((go) => setTimeout(go, 20)); await player.load(window.made = await bundle()); })()`,
      );
      await use(c, picture);
    } finally {
      await c.close();
      s.stop();
    }
  };

  test("3D, a shader and words are a render's, to the pixel", () =>
    playing(shapes, {}, async (c, picture) => {
      for (const frame of [84, 30]) {
        await c.run(`player.seek(${frame})`);
        const { mean, much } = apart(await picture(), rendered(shapes, frame, at(`s${frame}.png`)));
        assert.ok(mean < 0.1 && much < 0.001, `frame ${frame}: ${mean} apart, ${much} by much`);
      }
    }));

  for (const flat of [false, true])
    test(`footage is on its frame, ${flat ? "flat" : "whole"}, and keeps to the sound`, () =>
      playing(footage, { flat }, async (c, picture) => {
        for (const frame of [70, 12]) {
          await c.run(`player.seek(${frame})`);
          const { mean, much } = apart(
            await picture(),
            rendered(footage, frame, at(`f${frame}.png`)),
          );
          assert.ok(mean < 1.5 && much < 0.01, `frame ${frame}: ${mean} apart, ${much} by much`);
        }
        const s = await c.run(`(async () => {
          await player.seek(0); await player.play();
          while (!heard.some((h) => h.what === "ended")) await new Promise((go) => setTimeout(go, 50));
          return player.state();
        })()`);
        assert.equal(s.frame, 89);
        assert.ok(s.shown > s.due * 0.8, `${s.shown} frames shown of ${s.due}`);
        assert.ok(s.apart < 60, `${s.apart} ms from the sound`);
      }));

  test("a changed film goes on where the last one was, and a wrong one leaves it there", () =>
    playing(shapes, {}, async (c) => {
      const [kept, refused, still] = await c.run(`(async () => {
        await player.seek(45);
        const other = await player.swap({ ...made, code: made.code.replace("NEW SHAPES", "OLD SHAPES") }),
          wrong = await player.swap({ ...made, code: "throw new Error('a mistake')" }).catch((e) => e.message);
        return [other.frame, wrong, (await player.state()).frame];
      })()`);
      assert.deepEqual([kept, still], [45, 45]);
      assert.match(refused, /a mistake/);
    }));

  test("a film's code reaches nothing but its files", () =>
    playing(shapes, {}, async (c) => {
      const tried = await c.run(`(async () => {
        const code = \`const out = {}, go = async (k, f) => { try { out[k] = "reached " + await f(); } catch (e) { out[k] = "refused"; } };
          await go("network", () => fetch("\${location.origin}/bundle"));
          await go("page", () => parent.document.title);
          await go("cookies", () => document.cookie);
          await go("calls", () => new RTCPeerConnection());
          throw new Error(JSON.stringify(out));\`;
        return player.swap({ ...made, code }).catch((e) => e.message);
      })()`);
      assert.equal(tried.match(/refused/g)?.length, 4, tried);
      const file = await c.run(
        `fetch("/file?name=" + encodeURIComponent(${JSON.stringify(shapes)})).then((r) => r.status)`,
      );
      assert.equal(file, 404);
    }));
});
