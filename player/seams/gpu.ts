// The browser's GPU, and what a frame is drawn into: a ring of pictures, so the engine can be ahead of what's shown.
const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" });
if (!adapter) throw new Error("this browser has no WebGPU, which this film needs");
export const chip = adapter.info.description || adapter.info.device || adapter.info.vendor;
export const device = await adapter.requestDevice();

/** A frame, and when the chip was done with it: until then there's nothing to show. */
export type Drawn = { frame: number; texture: GPUTexture; took?: number };
const shown = document.querySelector("canvas")!,
  format = navigator.gpu.getPreferredCanvasFormat();
let free: GPUTexture[] = [],
  now: GPUTexture | undefined,
  size = [0, 0];

/** What Three.js draws on, as it would on a page's canvas. */
export function canvas(width: number, height: number) {
  const c: any = {
    width,
    height,
    style: {},
    clientWidth: width,
    clientHeight: height,
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    getRootNode: () => c,
  };
  const context = { canvas: c, configure() {}, unconfigure() {}, getCurrentTexture: () => now };
  c.getContext = () => context;
  return c;
}
/** The ring for a film of this size, `deep` pictures of it. */
export function ring(width: number, height: number, deep: number) {
  if (size[0] === width && size[1] === height && size[2] === deep) return;
  for (const t of free) t.destroy();
  size = [width, height, deep];
  shown.width = width;
  shown.height = height;
  (shown.getContext("webgpu") as GPUCanvasContext).configure({
    device,
    format,
    alphaMode: "opaque",
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  free = Array.from({ length: deep }, () =>
    device.createTexture({
      size: [width, height],
      format,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.TEXTURE_BINDING,
    }),
  );
}
export const room = () => free.length > 0;
/** Draws a frame into a free picture of the ring. */
export function drawn(frame: number, draw: () => void): Drawn {
  const began = performance.now(),
    d: Drawn = { frame, texture: (now = free.pop()!) };
  draw();
  void device.queue.onSubmittedWorkDone().then(() => (d.took = performance.now() - began));
  return d;
}
/** Gives a picture back, once it's been shown or passed over. */
export const back = (d: Drawn) => {
  if (d.texture.width === size[0] && d.texture.height === size[1] && free.length < size[2])
    free.push(d.texture);
  else d.texture.destroy();
};
export function show(d: Drawn) {
  const e = device.createCommandEncoder(),
    to = (shown.getContext("webgpu") as GPUCanvasContext).getCurrentTexture();
  e.copyTextureToTexture({ texture: d.texture }, { texture: to }, [size[0], size[1]]);
  device.queue.submit([e.finish()]);
}
/** A picture's pixels, as RGBA. */
export async function pixels({ texture }: Drawn) {
  const { width, height } = texture,
    row = Math.ceil((width * 4) / 256) * 256,
    read = device.createBuffer({
      size: row * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    }),
    e = device.createCommandEncoder();
  e.copyTextureToBuffer({ texture }, { buffer: read, bytesPerRow: row }, [width, height]);
  device.queue.submit([e.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const from = new Uint8Array(read.getMappedRange()),
    to = new Uint8ClampedArray(width * height * 4),
    [r, b] = format === "bgra8unorm" ? [2, 0] : [0, 2];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * row + x * 4,
        o = (y * width + x) * 4;
      to[o] = from[i + r];
      to[o + 1] = from[i + 1];
      to[o + 2] = from[i + b];
      to[o + 3] = 255;
    }
  read.destroy();
  return new ImageData(to, width, height);
}
