// paint.ts as it is, but a font is taken once, and frames that are only passed on the way to another aren't painted.
import { font as take, paint as real } from "../../sdk/paint.ts";
import type { El } from "../../sdk/scene";
import { passing } from "./footage";

export { families, lines } from "../../sdk/paint.ts";
const fonts = new Map<string, Promise<void>>();
export const font = (file: string) => fonts.get(file) ?? fonts.set(file, take(file)).get(file)!;
export const spent = { painting: 0, paints: 0, worst: 0 };
export async function paint(el: El, scale: number, pixels: boolean): ReturnType<typeof real> {
  if (passing.on) return { box: [0, 0, 0, 0], at: [] };
  const t = performance.now(),
    done = await real(el, scale, pixels),
    took = performance.now() - t;
  spent.painting += took;
  spent.paints++;
  spent.worst = Math.max(spent.worst, took);
  return done;
}
