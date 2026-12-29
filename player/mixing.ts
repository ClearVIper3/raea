// A film's whole sound, mixed on a thread of its own: it takes most of a second, and the picture goes on meanwhile.
import { type Heard } from "../sdk/scene";
import { mix } from "../sdk/sound";
import { got } from "./seams/mixed";

export type Mixing = { job: number; heard: Heard[]; fps: number; frames: number; lufs?: number };
onmessage = async ({ data }: MessageEvent<Mixing | { id: number; sound: Float32Array }>) => {
  if ("id" in data) return got(data.id, data.sound);
  const { job, heard, fps, frames, lufs } = data;
  try {
    const made = await mix(heard, fps, frames, lufs);
    postMessage({ job, made }, { transfer: made.map((c) => c.buffer) });
  } catch (e: any) {
    postMessage({ job, error: `${e.message}` });
  }
};
