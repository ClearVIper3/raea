// Music written in code, with Tone.js, turned into sound before the film starts. Tone.js runs straight on a Web Audio engine
// for Node; the layer it brings for browsers' differences is swapped for tone-host.ts.
import { seeded } from "./stage";

const RATE = 48000;
export type Music = {
  seconds: number;
  write: (tone: typeof import("tone")) => unknown;
  sound?: Promise<Float32Array>;
};
/** A piece this long: `write` gets Tone.js, makes its instruments and schedules them. `transport` is already going. */
export const music = (seconds: number, write: Music["write"]): Music => ({ seconds, write });

async function play({ seconds, write }: Music) {
  const Tone = await import("tone"),
    { random } = Math;
  Math.random = seeded();
  try {
    const b = await Tone.Offline(
        async ({ transport }) => {
          transport.start(0);
          await write(Tone);
        },
        seconds,
        2,
        RATE,
      ),
      [l, r] = [0, 1].map((c) => Float32Array.from(b.getChannelData(c)));
    const out = new Float32Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      out[i * 2] = l[i];
      out[i * 2 + 1] = r[i];
    }
    return out;
  } finally {
    Math.random = random;
  }
}
/** Its samples, left and right in turn. One piece at a time, after a silent one that builds Tone's noises, so each is the same
 *  every time. */
export const played = (m: Music) => (m.sound ??= next(() => play(m)));
const noises: Music = {
  seconds: 0.05,
  write: (T) => {
    for (const n of ["white", "pink", "brown"] as const) new T.Noise(n).toDestination().start(0);
  },
};
let line: Promise<unknown> | undefined;
function next<T>(run: () => Promise<T>): Promise<T> {
  const mine = (line ??= play(noises)).then(run);
  line = mine.catch(() => {});
  return mine;
}
