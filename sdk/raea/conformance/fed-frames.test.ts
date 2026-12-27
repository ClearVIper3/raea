// A render's frames go from the page to the encoder's NV12 on the GPU, and a frame nothing redrew is sent again
// (engine/runtime/view/src/gpuview/render.rs `Fed`): each is, bit for bit, the page read back and packed (RAEA_FEED_CPU=1).
import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BIN = process.env.RAEA_BIN ?? join(import.meta.dir, "../../../target/release/raea");
const ffmpeg = Bun.which("ffmpeg");
const dir = mkdtempSync(join(tmpdir(), "raea-fed-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(cmd: string[], env = {}) {
  const r = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe", env: { ...process.env, ...env } });
  const said = r.stdout.toString() + r.stderr.toString();
  if (r.exitCode) throw new Error(`${cmd.slice(0, 2).join(" ")}: ${said.slice(-2000)}`);
  return said;
}

// ten frames each: a card that holds, one that moves, footage under a caption, and a card with nothing behind it
const EDIT = (width: number) => `import { AbsoluteFill, Composition, Sequence, Video, registerRoot, useCurrentFrame } from "raea";
const Card = ({ left = 40, ...style }) => <div style={{ position: "absolute", left, top: 60, padding: 30, borderRadius: 24, fontSize: 60, color: "#fff", background: "linear-gradient(90deg, #c36, #236c)", boxShadow: "0 8px 30px #0f08", ...style }}>Card</div>;
const shots = [
  () => <AbsoluteFill style={{ background: "#123" }}><Card /></AbsoluteFill>,
  () => <AbsoluteFill style={{ background: "#fed" }}><Card left={40 + 9 * useCurrentFrame()} /></AbsoluteFill>,
  () => <><Video src="take.mp4" style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }} /><Card opacity={0.7} /></>,
  () => <Card opacity={0.6} />,
];
registerRoot(() => <Composition id="main" width={${width}} height={360} fps={30} durationInFrames={shots.length * 10} component={() => <>
  {shots.map((Shot, i) => <Sequence key={i} from={i * 10} durationInFrames={10}><Shot /></Sequence>)}
</>} />);
`;

/** each frame's fingerprint, and how many frames were the one before again */
function frames(width: number, cpu: string) {
  const [edit, out] = [join(dir, `${width}.tsx`), join(dir, `${width}-${cpu}.txt`)];
  writeFileSync(edit, EDIT(width));
  const said = run([BIN, "render", edit, "-o", out], { RAEA_EXPORT_CACHE: "0", RAEA_RECORD: "off", RAEA_GOAL_RENDER: "0", RAEA_AUDIO_MUTE: "1", RAEA_RENDER_STATS: "1", RAEA_FEED_CPU: cpu });
  return { prints: readFileSync(out, "utf8").trim().split("\n"), same: Number(said.match(/"same":(\d+)/)?.[1]) };
}

test.skipIf(!existsSync(BIN) || !ffmpeg)("a frame handed over on the GPU is the page's own", () => {
  run([ffmpeg!, "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=800x600:r=30:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", join(dir, "take.mp4")]);
  const [gpu, cpu] = [frames(640, "0"), frames(640, "1")];
  expect(gpu.prints).toEqual(cpu.prints);
  // the two cards that hold are made once or twice each, the moving card and the footage every frame
  expect(cpu.same).toBe(0);
  expect(gpu.same).toBeGreaterThanOrEqual(14);
  expect(new Set(gpu.prints.map((l) => l.split(" ")[1])).size).toBeGreaterThanOrEqual(20);
  // a width whose rows don't end on a word of four pixels goes by its packed copy
  expect(frames(642, "0").prints).toEqual(frames(642, "1").prints);
}, 120_000);
