// A Mac's own ray tracing (deploy/engine/rays.mm), where it's beside raea's other libraries.
import { dlopen, type Pointer, ptr, toArrayBuffer } from "bun:ffi";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import code from "./rays.metal" with { type: "text" };

const shapes = {
  rays_begin: { args: ["cstring"], returns: "i32" },
  rays_wrong: { args: [], returns: "cstring" },
  rays_put: { args: ["i32", "ptr", "u64"], returns: "void" },
  rays_shapes: { args: ["ptr", "i32"], returns: "void" },
  rays_trace: { args: ["ptr", "u64", "i32", "i32"], returns: "ptr" },
  rays_done: { args: [], returns: "i32" },
} as const;

export type Chip = {
  put(which: number, what: Float32Array | Uint32Array): void;
  shapes(of: Uint32Array): void;
  /** What each dot of a frame is, as `Dot` in rays.slang has it. */
  trace(job: Uint32Array, w: number, h: number): Promise<ArrayBuffer>;
};
let c: Chip | undefined | null = null;
export const chip = (): Chip | undefined => (c === null ? (c = begin()) : c);
function begin(): Chip | undefined {
  const at =
    process.platform === "darwin" &&
    process.env.RAEA_RAYS !== "any" &&
    (process.env.PATH ?? "")
      .split(delimiter)
      .map((d) => join(d, "rays.dylib"))
      .find(existsSync);
  if (!at) return;
  const { symbols: lib } = dlopen(at, shapes);
  if (!lib.rays_begin(Buffer.from(`${code}\0`))) return;
  return {
    put: (which, what) => lib.rays_put(which, ptr(what), BigInt(what.byteLength)),
    shapes: (of) => lib.rays_shapes(ptr(of), of.length / 2),
    async trace(job, w, h) {
      const dots = lib.rays_trace(ptr(job), BigInt(job.byteLength), w, h) as Pointer;
      let done = 0;
      while (!(done = lib.rays_done())) await new Promise((r) => setImmediate(r));
      if (done < 0)
        throw new Error(`the graphics chip couldn't trace a frame: ${lib.rays_wrong()}`);
      return toArrayBuffer(dots, 0, w * h * 32);
    },
  };
}
