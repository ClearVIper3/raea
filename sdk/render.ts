// A film to a file. It runs once dry, which tells its cuts and sounds, then frame by frame: Solid moves the scene, clips
// show their next picture, Three.js draws, and FFmpeg writes.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { rmSync, writeFileSync } from "node:fs";
import { createSignal, flush } from "solid-js";
import * as THREE from "three/webgpu";
import { pass, renderOutput } from "three/tsl";
import { advance, plan } from "./footage";
import { canvas, chip, device, still, video } from "./gpu";
import { Clock, type Film } from "./index";
import { font } from "./paint";
import { createComponent, listen, place, render, repaint, world } from "./scene";
import { mix, wav } from "./sound";

function stage(film: Film, dry: boolean) {
  Object.assign(world, { W: film.width, H: film.height, fps: film.fps ?? 30, dry, frame: 0 });
  for (const s of [world.surfaces, world.clips, world.sounds, world.looks]) s.clear();
  const scene = new THREE.Scene(), [frame, setFrame] = createSignal(0);
  const end = render(() => createComponent(Clock as any, { value: frame, get children() { return createComponent(film.view as any, {}); } }), scene); flush();
  return { scene, end, go: (f: number) => { world.frame = f; setFrame(f); flush(); listen(); } };
}

export async function write(film: Film, out: string, at?: number) {
  const { width: W, height: H, frames } = film, fps = film.fps ?? 30, t0 = performance.now(), wantsStill = out.endsWith(".png");
  for (const f of film.fonts ?? []) await font(f);
  const dry = stage(film, true);
  for (let f = 0; f < frames; f++) { dry.go(f); for (const c of world.clips) c.parts.push({ position: c.props.position, zoom: c.props.zoom, origin: c.props.origin } as any); }
  const cuts = await plan(world.filmed), sound = wantsStill || !world.heard.length ? undefined : mix(world.heard, fps, frames, film.lufs);
  dry.end();

  const target = canvas(W, H), { scene, go } = stage(film, false), flat = !cuts.some(() => false) && !hasDepth(scene);
  const gl = new THREE.WebGPURenderer({ canvas: target, device, antialias: !flat } as any);
  await gl.init(); gl.setPixelRatio(1); gl.setSize(W, H, false); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setClearColor(0, 1); gl.shadowMap.enabled = true;
  const plain = new THREE.PerspectiveCamera(45, W / H, 0.1, 100); plain.position.z = 5;
  let pipeline: any, looks = "";
  const draw = async (f: number) => {
    await repaint();
    const camera = (scene.children.find((o: any) => o.isPerspectiveCamera) ?? plain) as THREE.PerspectiveCamera;
    camera.aspect = W / H; camera.updateProjectionMatrix(); place(scene, camera);
    Object.assign((gl as any)._nodes.nodeFrame, { frameId: f + 1, time: f / fps, deltaTime: 1 / fps });
    const now = [...world.looks];
    if (!now.length) return gl.render(scene, camera);
    if (looks !== (looks = now.map((l: any) => (l.n ??= Math.random())).join())) {
      pipeline = new (THREE as any).RenderPipeline(gl); pipeline.outputColorTransform = false;
      pipeline.outputNode = now.reduce((picture: any, l) => (l.props.node as any)(picture.isTextureNode ? picture : renderOutput(picture), l.amount), pass(scene, camera, { samples: flat ? 0 : 4 }).getTextureNode());
    }
    pipeline.render();
  };
  const cost: Record<string, number> = {}; let last = performance.now();
  const lap = (k: string) => { const n = performance.now(); cost[k] = (cost[k] ?? 0) + n - last; last = n; };

  const open = new Map<number, ReturnType<(typeof cuts)[number]["open"]>>(), clips = new Map<unknown, number>(); let seen = 0;
  const footage = async (f: number) => {
    cuts.forEach((c, i) => { if (!open.has(i) && c.from <= f + fps * 2 && c.from + c.frames > f) open.set(i, c.open()); });
    for (const c of world.clips) if (!clips.has(c)) { clips.set(c, seen); c.reader = open.get(seen++); }
    await Promise.all([...world.clips].map(advance));
    for (const [c, i] of clips) if (!world.clips.has(c as any)) { open.get(i)?.stop(); clips.delete(c); }
  };
  if (wantsStill) {
    for (let f = 0; f <= at!; f++) { go(f); await footage(f); }
    await draw(at!); spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "-", out], { input: await still(target), stdio: ["pipe", "inherit", "inherit"] });
    return `frame ${at} on ${chip}`;
  }
  const DEVICE = process.env.RAEA_VIDEO_DEVICE, silent = `${out}.silent.mp4`;
  const codec = DEVICE ? ["-c:v", "h264_qsv", "-low_power", "1", "-preset", "veryslow", "-g", "60"] : process.platform === "darwin" ? ["-c:v", "h264_videotoolbox"] : ["-c:v", "libx264"];
  const hw = DEVICE ? ["-init_hw_device", `vaapi=va:${DEVICE}`, "-init_hw_device", "qsv=qs@va"] : [];
  const file = spawn("ffmpeg", ["-v", "error", "-y", ...hw, "-f", "rawvideo", "-pix_fmt", "nv12", "-s", `${W}x${H}`, "-r", `${fps}`, "-i", "-", ...codec, "-b:v", "20M", "-maxrate", "30M", "-bufsize", "40M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", silent], { stdio: ["pipe", "inherit", "inherit"] });
  let way: ReturnType<typeof video> | undefined;
  lap("start");
  for (let f = 0; f < frames; f++) {
    go(f); lap("solid"); await footage(f); lap("footage"); await draw(f); lap("draw");
    way ??= video(target, async (planes) => { if (!file.stdin!.write(planes)) await once(file.stdin!, "drain"); });
    await way.frame(); lap("out");
  }
  await way!.done(); file.stdin!.end(); const [code] = await once(file, "close"); lap("finish");
  if (code) throw new Error("the video could not be written");
  const heard = await sound; lap("sound");
  if (heard) writeFileSync(`${out}.wav`, wav(heard));
  const [bad] = await once(spawn("ffmpeg", ["-v", "error", "-y", "-i", silent, ...(heard ? ["-i", `${out}.wav`, "-c:a", "aac", "-b:a", "256k"] : []), "-c:v", "copy", "-movflags", "+faststart", out], { stdio: "inherit" }), "close"); lap("join");
  if (bad) throw new Error("the sound could not be joined");
  rmSync(silent); rmSync(`${out}.wav`, { force: true });
  const s = (performance.now() - t0) / 1000;
  return `${frames} frames in ${s.toFixed(1)} s on ${chip} (${Object.entries(cost).map(([k, v]) => `${k} ${["solid", "footage", "draw", "out"].includes(k) ? `${(v / frames).toFixed(1)} ms` : `${(v / 1000).toFixed(1)} s`}`).join(", ")})`;
}
/** Whether anything in the film is 3D: a flat one needs no smoothed edges. */
function hasDepth(scene: THREE.Scene) { let any = false; scene.traverse((o: any) => { any ||= o.isMesh && !o.userData.surface; }); return any; }
