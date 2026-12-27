// What Three.js needs of a browser: a GPU, and a canvas that hands out one texture. And the way out: a frame as the two
// planes a video codec takes, or as RGBA for a still.
import { create, globals } from "webgpu";
Object.assign(globalThis, globals);
Object.defineProperty(globalThis, "navigator", { value: { gpu: create([]), userAgent: "raea" }, configurable: true });
Object.assign(globalThis, { self: globalThis, window: globalThis, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
if (!adapter) throw new Error("no graphics chip WebGPU can use");
export const chip = adapter.info.description || adapter.info.device;
export const device = await adapter.requestDevice();

export function canvas(width: number, height: number) {
  let texture: GPUTexture;
  const c: any = { width, height, style: {}, clientWidth: width, clientHeight: height, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getRootNode: () => c };
  const context = { canvas: c, unconfigure() {}, getCurrentTexture: () => texture, configure: (o: any) => { texture ??= device.createTexture({ size: [width, height], format: o.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING }); } };
  c.getContext = () => context;
  return c;
}

const NV12 = /* wgsl */ `
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> out: array<u32>;
fn at(x: u32, y: u32) -> vec3f { return textureLoad(picture, vec2u(x, y), 0).rgb; }
fn luma(c: vec3f) -> u32 { return u32(round(16 + 219 * dot(c, vec3f(0.2126, 0.7152, 0.0722)))); }
@compute @workgroup_size(8, 8) fn planes(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(picture); let x = id.x * 4; let y = id.y * 2;
  if (x >= size.x || y >= size.y) { return; }
  let row = size.x / 4; var both: array<vec3f, 2>;
  for (var j = 0u; j < 2; j++) {
    var word = 0u;
    for (var i = 0u; i < 4; i++) { let c = at(x + i, y + j); word |= luma(c) << (i * 8); both[i / 2] += c / 4; }
    out[(y + j) * row + id.x] = word;
  }
  var word = 0u;
  for (var i = 0u; i < 2; i++) {
    let c = both[i]; let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
    word |= u32(round(128 + 224 * (c.b - l) / 1.8556)) << (i * 16); word |= u32(round(128 + 224 * (c.r - l) / 1.5748)) << (i * 16 + 8);
  }
  out[size.y * row + id.y * row + id.x] = word;
}`;
/** Hands each frame to `take` in order. The chip works on the next while the last few are still on their way. */
export function video(source: any, take: (planes: Buffer) => Promise<void> | void, deep = 3) {
  const { width, height } = source, size = (width * height * 3) / 2, module = device.createShaderModule({ code: NV12 });
  const pipeline = device.createComputePipeline({ layout: "auto", compute: { module } });
  const slots = Array.from({ length: deep }, () => {
    const made = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), read = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: source.getContext().getCurrentTexture().createView() }, { binding: 1, resource: { buffer: made } }] });
    return { made, read, group, free: Promise.resolve() };
  });
  let last = Promise.resolve(), n = 0;
  return {
    async frame() {
      const s = slots[n++ % deep]; await s.free;
      const e = device.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(pipeline); p.setBindGroup(0, s.group); p.dispatchWorkgroups(Math.ceil(width / 32), Math.ceil(height / 16)); p.end();
      e.copyBufferToBuffer(s.made, 0, s.read, 0, size); device.queue.submit([e.finish()]);
      const mapped = s.read.mapAsync(GPUMapMode.READ);
      last = s.free = Promise.all([mapped, last]).then(async () => { const bytes = Buffer.from(new Uint8Array(s.read.getMappedRange())); s.read.unmap(); await take(bytes); });
    },
    done: () => last,
  };
}
export async function still(source: any): Promise<Buffer> {
  const { width, height } = source, row = Math.ceil((width * 4) / 256) * 256, texture = source.getContext().getCurrentTexture(), read = device.createBuffer({ size: row * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const e = device.createCommandEncoder(); e.copyTextureToBuffer({ texture }, { buffer: read, bytesPerRow: row }, [width, height]); device.queue.submit([e.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const from = new Uint8Array(read.getMappedRange()), to = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = y * row + x * 4, o = (y * width + x) * 4; to[o] = from[i + 2]; to[o + 1] = from[i + 1]; to[o + 2] = from[i]; to[o + 3] = 255; }
  read.destroy(); return to;
}
