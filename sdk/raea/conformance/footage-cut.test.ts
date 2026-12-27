// A page cut at its footage (engine/systems/page/src/filters/split.rs) is the page drawn whole (RAEA_PAGE_SPLIT=0), frame
// for frame: captions over it that hold still, change and fade, footage that moves, and pages that can't be cut.
import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BIN = process.env.RAEA_BIN ?? join(import.meta.dir, "../../../target/release/raea");
const ffmpeg = Bun.which("ffmpeg");
const dir = mkdtempSync(join(tmpdir(), "raea-footage-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(cmd: string[], env = {}) {
  const r = Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe", env: { ...process.env, ...env } });
  if (r.exitCode) throw new Error(`${cmd.slice(0, 2).join(" ")}: ${(r.stdout.toString() + r.stderr.toString()).slice(-2000)}`);
  return r;
}

const EDIT = `import { AbsoluteFill, Composition, Sequence, Video, registerRoot, useCurrentFrame } from "raea";
const fill = { position: "absolute", width: "100%", height: "100%", objectFit: "cover" } as const;
const Words = ({ children, style = {} }) => <div style={{ position: "absolute", top: 150, left: 40, fontSize: 60, color: "#fff", textShadow: "0 4px 12px rgba(0,0,0,.6)", ...style }}>{children}</div>;
const shots = [
  // a caption that holds, and one that changes over it
  () => <><Video src="take.mp4" style={fill} /><Words>Held {useCurrentFrame() < 4 ? "one" : "two"}</Words></>,
  // footage punched in under a filtered, fading caption
  () => <><Video src="take.mp4" style={{ ...fill, transform: \`scale(\${1 + useCurrentFrame() / 40})\` }} /><Words style={{ opacity: useCurrentFrame() / 8, filter: "blur(2px)" }}>Fades</Words></>,
  // footage in a box, over a card
  () => <><Words style={{ top: 20 }}>Under</Words><div style={{ position: "absolute", left: 100, top: 60, width: 300, height: 200, overflow: "hidden" }}><Video src="take.mp4" style={fill} /></div><Words>Over</Words></>,
  // painted whole: round corners, a blend, a backdrop's blur, two videos
  () => <div style={{ position: "absolute", inset: 40, borderRadius: 30, overflow: "hidden" }}><Video src="take.mp4" style={fill} /></div>,
  () => <><Video src="take.mp4" style={fill} /><Words style={{ mixBlendMode: "difference" }}>Blends</Words></>,
  () => <><Video src="take.mp4" style={fill} /><div style={{ position: "absolute", inset: 80, backdropFilter: "blur(8px)" }} /></>,
  () => <><Video src="take.mp4" style={{ ...fill, width: "50%" }} /><Video src="take.mp4" startFrom={9} style={{ ...fill, left: "50%", width: "50%" }} /></>,
];
registerRoot(() => <Composition id="main" width={640} height={360} fps={30} durationInFrames={shots.length * 8} component={() => <AbsoluteFill style={{ background: "#123" }}>
  {shots.map((Shot, i) => <Sequence key={i} from={i * 8} durationInFrames={8}><Shot /></Sequence>)}
</AbsoluteFill>} />);
`;
const FRAMES = 7 * 8;
const HELD = `import { AbsoluteFill, Composition, Video, registerRoot } from "raea";
registerRoot(() => <Composition id="main" width={640} height={360} fps={30} durationInFrames={20} component={() => <AbsoluteFill>
  <Video src="take.mp4" style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }} /><div style={{ position: "absolute", top: 150, color: "#fff" }}>Held</div>
</AbsoluteFill>} />);
`;
const QUIET = { RAEA_EXPORT_CACHE: "0", RAEA_RECORD: "off", RAEA_GOAL_RENDER: "0", RAEA_AUDIO_MUTE: "1" };

/** each frame's pixels */
function frames(split: string) {
  const out = join(dir, split);
  run([BIN, "render", join(dir, "edit.tsx"), "--at", [...Array(FRAMES).keys()].join(), "-o", out], { ...QUIET, RAEA_PAGE_SPLIT: split });
  return readdirSync(out).filter((f) => f.endsWith(".png")).sort().map((f) => new Uint8Array(run([ffmpeg!, "-v", "error", "-i", join(out, f), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout));
}

test.skipIf(!existsSync(BIN) || !ffmpeg)("a page cut at its footage is the page drawn whole", () => {
  run([ffmpeg!, "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=800x600:r=30:d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", join(dir, "take.mp4")]);
  writeFileSync(join(dir, "edit.tsx"), EDIT);
  const [cut, whole] = [frames("1"), frames("0")];
  expect(cut.length).toBe(FRAMES);
  // one level of 255: each part is rounded to 8 bits before they're put together
  const most = cut.map((f, i) => f.reduce((m, v, j) => Math.max(m, Math.abs(v - whole[i][j])), 0));
  expect(Math.max(...most), most.join()).toBeLessThanOrEqual(2);
  // and it was footage: the frames of a held shot differ
  expect(cut[1]).not.toEqual(cut[2]);

  // a caption that holds over footage is drawn once or twice, not with each of its 20 frames
  writeFileSync(join(dir, "held.tsx"), HELD);
  const said = run([BIN, "render", join(dir, "held.tsx"), "-o", join(dir, "held.mp4")], { ...QUIET, RAEA_TRACE: "1" });
  const draws = (said.stdout.toString() + said.stderr.toString()).split("page drawn").length - 1;
  expect(draws).toBeGreaterThan(0);
  expect(draws).toBeLessThan(6);
}, 120_000);
