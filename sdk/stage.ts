// A film or a game on its stage, one frame at a time. A render and a live window step it the same way, so they show the same.
import { createSignal, flush } from "solid-js";
import * as THREE from "three/webgpu";
import { convertToTexture, pass, screenUV, vec4 } from "three/tsl";
import { advance, openWhole, plan } from "./footage";
import { canvas, device } from "./gpu";
import { Clock, type Film } from "./index";
import { type Event, forget, take } from "./input";
import { loadModel } from "./model";
import { font } from "./paint";
import type { Picture } from "./shader";
import { createComponent, listen, place, render, repaint, world } from "./scene";

/** The same numbers in the same order, however fast it runs. */
export const seeded =
  (seed = 1) =>
  () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

export function start(film: Film, dry: boolean) {
  Object.assign(world, {
    W: film.width,
    H: film.height,
    fps: film.fps ?? 30,
    dry,
    frame: 0,
    depth: !film.frames,
  });
  for (const s of [world.surfaces, world.clips, world.sounds, world.effects, world.models])
    s.clear();
  world.heard = [];
  world.filmed = [];
  world.ties = [];
  forget();
  const scene = new THREE.Scene(),
    [frame, setFrame] = createSignal(0),
    dice = seeded();
  // while the film's own code runs, chance and the clock are the frame's
  const own = <T>(f: number, run: () => T): T => {
    const { random } = Math,
      { now } = Date,
      clock = performance.now;
    Math.random = dice;
    Date.now = () => (f * 1000) / world.fps;
    performance.now = Date.now;
    try {
      return run();
    } finally {
      Math.random = random;
      Date.now = now;
      performance.now = clock;
    }
  };
  const end = own(0, () => {
    const e = render(
      () =>
        createComponent(Clock as any, {
          value: frame,
          get children() {
            return createComponent(film.view as any, {});
          },
        }),
      scene,
    );
    flush();
    return e;
  });
  return {
    scene,
    end,
    go: (f: number, events: Event[] = []) => {
      world.frame = f;
      own(f, () => {
        setFrame(f);
        flush();
        take(f, events, scene);
        flush();
      });
      listen();
    },
  };
}
/** What has to be there before the first frame: its fonts and models. */
export const prepare = (film: Film, models: string[]) =>
  Promise.all([...(film.fonts ?? []).map(font), ...models.map(loadModel)]);
export type Cuts = Awaited<ReturnType<typeof plan>>;

/** Something in the scene is tied to what has been cut. */
export class Lost extends Error {
  name = "Lost";
}
/** Runs a film once with nothing painted, for its cuts and sounds. */
export async function rehearse(film: Film, each?: () => Promise<void>) {
  const dry = start(film, true);
  for (let f = 0; f < film.frames!; f++) {
    dry.go(f);
    for (const c of world.clips)
      c.parts.push({
        position: c.props.position,
        zoom: c.props.zoom,
        origin: c.props.origin,
      } as any);
    await each?.();
  }
  const lost = world.ties.filter((t) => t.lost);
  if (lost.length) throw new Lost(lost.map((t) => t.lost).join("\n"));
  const heard = world.heard,
    cuts = await plan(world.filmed),
    depth = world.depth;
  dry.end();
  return { cuts, heard, depth };
}

export async function stage(film: Film, cuts?: Cuts, depth = true) {
  const { width: W, height: H } = film,
    fps = film.fps ?? 30,
    target = canvas(W, H),
    { scene, go, end } = start(film, false);
  const gl = new THREE.WebGPURenderer({ canvas: target, device, antialias: depth } as any);
  await gl.init();
  gl.setPixelRatio(1);
  gl.setSize(W, H, false);
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.setClearColor(0, 1);
  gl.shadowMap.enabled = true;
  const plain = new THREE.PerspectiveCamera(45, W / H, 0.1, 100);
  plain.position.z = 5;
  const open = new Map<number, ReturnType<Cuts[number]["open"]>>(),
    clips = new Set<any>();
  let seen = 0,
    pipeline: any,
    effects = "",
    named = 0;
  /** Everything a frame needs but the drawing: the scene moved, clips on their picture, pages painted and in place. */
  const step = async (f: number, events?: Event[]) => {
    go(f, events);
    cuts?.forEach((c, i) => {
      if (!open.has(i) && c.from <= f + fps * 2 && c.from + c.frames > f) open.set(i, c.open());
    });
    for (const c of world.clips)
      if (!clips.has(c)) {
        clips.add(c);
        c.reader = cuts ? open.get(seen++) : await openWhole(c);
      }
    await Promise.all([...world.clips].map(advance));
    for (const c of clips)
      if (!world.clips.has(c)) {
        c.reader?.stop();
        clips.delete(c);
      }
    await repaint();
    const camera = (world.camera = (scene.children.find((o: any) => o.isPerspectiveCamera) ??
      plain) as THREE.PerspectiveCamera);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    place(scene, camera);
    scene.updateMatrixWorld();
  };
  const draw = (f: number) => {
    const camera = world.camera!,
      now = [...world.effects];
    Object.assign((gl as any)._nodes.nodeFrame, {
      frameId: f + 1,
      time: f / fps,
      deltaTime: 1 / fps,
    });
    if (!now.length) return gl.render(scene, camera);
    if (effects !== (effects = now.map((l: any) => (l.n ??= ++named)).join())) {
      pipeline = new (THREE as any).RenderPipeline(gl);
      pipeline.outputColorTransform = false;
      const seen = (t: any): Picture => ({
        uv: screenUV,
        rgb: t.rgb,
        sample: (p) => t.sample(p).rgb,
      });
      pipeline.outputNode = now.reduce((t: any, l) => {
        const c = vec4(l.props.shader!(seen(t), l.values!.all), 1);
        return l === now.at(-1) ? c : convertToTexture(c);
      }, pass(scene, camera, { samples: depth ? 4 : 0 }).getTextureNode());
    }
    pipeline.render();
  };
  return { target, step, draw, end };
}
