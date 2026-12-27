// What must stay true: sound lands on its sample and its picture, music dips under a voice, no dead air between lines, and a
// game played live is the video it exports.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile), dir = mkdtempSync(join(tmpdir(), "raea-test-")), at = (n) => join(dir, n), here = (n) => new URL(n, import.meta.url).pathname, big = { maxBuffer: 1 << 29, encoding: "buffer" };
const ffmpeg = async (...a) => (await run("ffmpeg", ["-v", "error", "-y", ...a], big)).stdout;
const raea = (args, env) => run("node", [here("../sdk/cli.mjs"), ...args], { env: { ...process.env, SDL_AUDIODRIVER: "dummy", MEDIA: dir, ...env }, timeout: 60e3 });
const heard = async (f) => { const b = await ffmpeg("-i", f, "-vn", "-ac", "1", "-ar", "48000", "-f", "f32le", "-"); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const film = async (name) => { await raea(["render", here("films.tsx"), at(`${name}.mp4`)], { CASE: name }); return at(`${name}.mp4`); };
/** How loud part of a sound is, or one pitch in it, in dB. */
const level = (s, from, to, hz) => { let a = 0, b = 0, n = 0; for (let i = Math.round(from * 48000); i < to * 48000; i++, n++) { if (hz) { a += s[i] * Math.cos((i * hz * Math.PI) / 24000); b += s[i] * Math.sin((i * hz * Math.PI) / 24000); } else a += s[i] ** 2; } return 10 * Math.log10((hz ? (2 * (a * a + b * b)) / n / n : a / n) + 1e-12); };

before(async () => {
  const tick = "aevalsrc='0.7*cos(PI*8000*mod(t\\,0.5))*exp(-mod(t\\,0.5)*8000)*gte(t\\,0.4)':s=48000:d=6";
  await Promise.all([
    ffmpeg("-f", "lavfi", "-i", tick, "-ac", "2", at("tick.wav")),
    ffmpeg("-f", "lavfi", "-i", "color=black:s=320x320:r=30:d=6,format=yuv420p,geq=lum='if(eq(mod(N,15),0),235,16)':cb=128:cr=128", "-f", "lavfi", "-i", tick, "-ac", "2", "-c:v", "libx264", "-c:a", "aac", "-b:a", "256k", at("tick.mp4")),
    ffmpeg("-f", "lavfi", "-i", "sine=200:r=48000:d=2", "-ac", "2", at("voice.wav")),
    ffmpeg("-f", "lavfi", "-i", "sine=200:r=48000:d=1.5", "-f", "lavfi", "-i", "anoisesrc=r=48000:a=0.002:d=1.5:seed=1", "-filter_complex", "[0]volume='between(t,0,0.5)+between(t,1,1.5)':eval=frame[a];[a][1]amix=normalize=0", "-ac", "2", at("line.wav")),
  ]);
});
after(() => rmSync(dir, { recursive: true, force: true }));

test("sound lands on its sample and its picture", async () => {
  const f = await film("timing"), s = await heard(f), light = await ffmpeg("-i", f, "-vf", "scale=1:1,format=gray", "-f", "rawvideo", "-"), ticks = [];
  for (let i = 0; i < s.length; i++) if (Math.abs(s[i]) > 0.3) { ticks.push(i); i += 2000; }
  const want = [10 / 30 + 0.1, 40 / 30 + 1.5 - 43 / 30, 77 / 30 + 0.1].map((t) => Math.round(t * 48000));
  assert.equal(ticks.length, 3, `heard ticks at ${ticks}`);
  ticks.forEach((t, i) => assert.ok(Math.abs(t - want[i]) <= 1, `tick ${i} is ${t - want[i]} samples off`));
  assert.deepEqual([...light].flatMap((l, i) => (l > 128 ? [i] : [])), [42, 80]);
  // some FFmpegs read the codec's last, silent block too
  assert.ok(s.length >= 192000 && s.length < 193024, `${s.length} samples`);
});
test("music goes 6 dB under a voice and comes back", async () => {
  const s = await heard(await film("dips")), [alone, under, back] = [[1, 1.9], [3, 3.9], [5.7, 5.95]].map(([a, b]) => level(s, a, b, 1000));
  assert.ok(Math.abs(under - alone + 6) < 0.3, `${(under - alone).toFixed(2)} dB under the voice`); assert.ok(Math.abs(back - alone) < 0.3, `${(back - alone).toFixed(2)} dB after it`);
});
test("a gap between lines keeps the room's sound", async () => {
  const s = await heard(await film("room")), room = level(s, 0.6, 0.9), gap = level(s, 1.55, 1.95);
  assert.ok(Math.abs(gap - room) < 2, `the room is at ${room.toFixed(1)} dB, the gap at ${gap.toFixed(1)}`);
});
test("a game played live is the video it exports", async () => {
  const game = here("../proofs/crates/game.tsx"), input = ["--input", here("../proofs/crates/played.json")];
  await Promise.all([raea(["render", game, at("game.mp4"), ...input, "--prints", at("a.json")]), raea(["play", game, ...input, "--prints", at("b.json")])]);
  const [a, b] = ["a.json", "b.json"].map((n) => JSON.parse(readFileSync(at(n), "utf8")));
  assert.equal(new Set(a.frames).size, 420); assert.deepEqual(b, a);
});
