// The flat player's drawing, in WebGL, which every browser has: pictures one over another, into the same kind of ring.
import type { VideoSample } from "mediabunny";
import type { Look } from "../clips";
import { TURNED } from "../turned";
import type { Clip } from "./footage";
import type { DataTexture } from "./three";

const shown = document.querySelector("canvas")!,
  gl = shown.getContext("webgl2", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  })!;
if (!gl) throw new Error("this browser has no WebGL");
export const chip = `${gl.getParameter(gl.RENDERER)}`;

/** Three.js would draw with it. */
export const device = undefined;

export type Shot = { texture: WebGLTexture; into: WebGLFramebuffer; width: number; height: number };
export type Drawn = { frame: number; texture: Shot; readonly took: number | undefined };
let free: Shot[] = [],
  now: Shot | undefined,
  size = [0, 0, 0];

function shot(width: number, height: number): Shot {
  const texture = gl.createTexture(),
    into = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
  smooth();
  gl.bindFramebuffer(gl.FRAMEBUFFER, into);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return { texture, into, width, height };
}
function smooth() {
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
}
function gone(s: Shot) {
  gl.deleteTexture(s.texture);
  gl.deleteFramebuffer(s.into);
}

export const canvas = (width: number, height: number) => ({ width, height });
/** The ring for a film of this size, `deep` pictures of it. */
export function ring(width: number, height: number, deep: number) {
  if (size[0] === width && size[1] === height && size[2] === deep) return;
  free.forEach(gone);
  size = [width, height, deep];
  shown.width = width;
  shown.height = height;
  free = Array.from({ length: deep }, () => shot(width, height));
}
export const room = () => free.length > 0;
export function drawn(frame: number, drawing: () => void): Drawn {
  const began = performance.now(),
    texture = (now = free.pop()!);
  drawing();
  const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
  gl.flush();
  let took: number | undefined;
  return {
    frame,
    texture,
    // WebGL is asked whether it's done; it doesn't say
    get took() {
      if (!took && gl.getSyncParameter(done, gl.SYNC_STATUS) === gl.SIGNALED) {
        took = performance.now() - began;
        gl.deleteSync(done);
      }
      return took;
    },
  };
}
export const back = ({ texture: t }: Drawn) => {
  if (t.width === size[0] && t.height === size[1] && free.length < size[2]) free.push(t);
  else gone(t);
};
export function show({ texture: { into, width, height } }: Drawn) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, into);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  gl.blitFramebuffer(
    ...[0, 0, width, height],
    ...[0, 0, width, height],
    gl.COLOR_BUFFER_BIT,
    gl.NEAREST,
  );
}
export async function pixels({ texture: { into, width, height } }: Drawn) {
  const from = new Uint8Array(width * height * 4),
    to = new Uint8ClampedArray(from.length);
  gl.bindFramebuffer(gl.FRAMEBUFFER, into);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, from);
  for (let y = 0; y < height; y++)
    to.set(from.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4);
  return new ImageData(to, width, height);
}

function program(corner: string, colour: string) {
  const p = gl.createProgram();
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, corner],
    [gl.FRAGMENT_SHADER, colour],
  ] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, `#version 300 es\nprecision highp float;${code}`);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${gl.getProgramInfoLog(p)}`);
  return { p, at: (name: string) => gl.getUniformLocation(p, name) };
}
/** One part of a decoded picture, small enough: more than one look at it for each pixel where it shrinks. */
const develop = program(
  `out vec2 uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; uv = (p + 1.) / 2.; gl_Position = vec4(p, 0, 1); }`,
  `in vec2 uv; out vec4 c; uniform sampler2D film; uniform vec4 part; uniform vec4 across; uniform vec2 corner; uniform vec2 looks;
void main() {
  vec2 one = fwidth(uv); vec3 sum = vec3(0);
  for (float y = 0.; y < looks.y; y++) for (float x = 0.; x < looks.x; x++) {
    vec2 on = part.xy + part.zw * (uv + one * ((vec2(x, y) + .5) / looks - .5));
    sum += textureLod(film, corner + on.x * across.xy + on.y * across.zw, 0.).rgb;
  }
  c = vec4(sum / (looks.x * looks.y), 1);
}`,
);
/** A picture over what's there: words with their edges already mixed, or a part of a clip. */
const over = program(
  `out vec2 uv; uniform vec2 at; uniform vec2 size; uniform vec2 of; uniform float turn; uniform vec4 part;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = part.xy + part.zw * vec2(q.x, 1. - q.y);
  vec2 p = (q - .5) * size; p = vec2(p.x * cos(turn) - p.y * sin(turn), p.x * sin(turn) + p.y * cos(turn)) + at;
  gl_Position = vec4(p * 2. / of, 0, 1);
}`,
  `in vec2 uv; out vec4 c; uniform sampler2D film; uniform float opacity; void main() { c = texture(film, uv) * opacity; }`,
);
gl.bindVertexArray(gl.createVertexArray());

const spare = new Map<string, Shot[]>(),
  coming = gl.createTexture();
export function give(s: Shot) {
  const key = `${s.width} ${s.height}`,
    kept = spare.get(key) ?? spare.set(key, []).get(key)!;
  if (kept.length < 12) kept.push(s);
  else gone(s);
}
/** A decoded picture as a texture of its own: a decoder has only so many to give. Its first line is at the bottom, as WebGL
 *  has pictures it's given. */
export function taken(s: VideoSample, { part, size: [w, h], of }: Look): Shot {
  const frame = s.toVideoFrame(),
    to = spare.get(`${w} ${h}`)?.pop() ?? shot(w, h),
    [ax, ay, dx, dy, cx, cy] = TURNED[s.rotation],
    looks = [part[2] / w, part[3] / h].map((n) => Math.min(4, Math.max(1, Math.round(n))));
  gl.bindTexture(gl.TEXTURE_2D, coming);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, frame);
  smooth();
  gl.bindFramebuffer(gl.FRAMEBUFFER, to.into);
  gl.viewport(0, 0, w, h);
  gl.disable(gl.BLEND);
  gl.useProgram(develop.p);
  gl.uniform4f(
    develop.at("part"),
    ...([part[0] / of[0], part[1] / of[1], part[2] / of[0], part[3] / of[1]] as const),
  );
  gl.uniform4f(develop.at("across"), ax, ay, dx, dy);
  gl.uniform2f(develop.at("corner"), cx, cy);
  gl.uniform2f(develop.at("looks"), looks[0], looks[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  frame.close();
  return to;
}

type Laid = {
  at: number[];
  size: number[];
  of: number[];
  turn: number;
  opacity: number;
  words?: DataTexture;
  clip?: Clip;
};
const painted = new Map<DataTexture, WebGLTexture>();
export function forget(t: DataTexture) {
  gl.deleteTexture(painted.get(t) ?? null);
  painted.delete(t);
}
export function draw(all: Laid[]) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, now!.into);
  gl.viewport(0, 0, now!.width, now!.height);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(over.p);
  for (const { at, size, of, turn, opacity, words, clip } of all) {
    if (clip ? !clip.shot : !words) continue;
    if (clip) gl.bindTexture(gl.TEXTURE_2D, clip.shot!.texture);
    else {
      const was = painted.get(words!);
      gl.bindTexture(gl.TEXTURE_2D, was ?? painted.set(words!, gl.createTexture()).get(words!)!);
      if (!was || words!.needsUpdate) {
        const { data, width, height } = words!.image;
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          width,
          height,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data,
        );
        smooth();
        words!.needsUpdate = false;
      }
    }
    gl.uniform2f(over.at("at"), at[0], at[1]);
    gl.uniform2f(over.at("size"), size[0], size[1]);
    gl.uniform2f(over.at("of"), of[0], of[1]);
    gl.uniform1f(over.at("turn"), turn);
    gl.uniform1f(over.at("opacity"), opacity);
    gl.uniform4f(over.at("part"), ...(clip?.held ?? ([0, 0, 1, 1] as const)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
