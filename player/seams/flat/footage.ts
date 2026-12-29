// Footage for the flat player: each clip has the picture that's on now, and the part of it that shows.
import type { Style, VideoProps } from "../../../sdk/scene";
import { type Clip as Read, current, living, passing } from "../clips";
import type { Shot } from "./gpu";

export { openWhole, plan } from "../clips";
export type Clip = Read & {
  shot?: Shot;
  held?: readonly [number, number, number, number];
  show?: (rgb: unknown) => void;
};
export const clip = (props: VideoProps, box?: Style): Clip => ({ props, box, from: 0, parts: [] });
export const lit = (rgb: unknown) => rgb;
export async function advance(c: Clip) {
  if (passing.on) return;
  const { shot, held } = await current(c);
  c.shot = (shot as Shot | undefined) ?? c.shot;
  c.held = held;
  living.set(c, () => {});
}
