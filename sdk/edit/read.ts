// Reads a file once: what it is, how loud it is every 5 ms, where its shots change and who and what is in it, and its words.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { promisify } from "node:util";
import { RATE } from "./cut.ts";
import { lookThrough, NOTHING } from "./look.ts";

/** Something asked for that can't be done, said in words for whoever asked. */
export class Refused extends Error {}
const run = promisify(execFile), big = { maxBuffer: 1 << 30, encoding: "buffer" as const };
export async function hashOf(path: string) { const h = createHash("sha256"); for await (const b of createReadStream(path, { highWaterMark: 1 << 22 })) h.update(b); return h.digest("hex"); }
export type Told = { text: string; from: number; to: number };

export async function readFile(path: string, { words, shots = true }: { words?: string; shots?: boolean } = {}) {
  if (!existsSync(path)) throw new Refused(`there's no file ${path}`);
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate,duration:stream_side_data=rotation:format=duration", "-of", "json", path]).catch(() => { throw new Refused(`${path} isn't a video or a sound FFmpeg can read`); });
  const probed = JSON.parse(stdout), video = probed.streams.find((s: any) => s.codec_type === "video"), hears = probed.streams.some((s: any) => s.codec_type === "audio"), seconds = +(video?.duration ?? probed.format.duration);
  if (!(seconds > 0)) throw new Refused(`${path} isn't a video or a sound, or isn't whole: it has no length`);
  const [a, b] = (video?.avg_frame_rate ?? "0/1").split("/").map(Number), length = Math.floor(seconds * RATE);
  // a phone held upright writes its picture on its side, and says so
  const turned = Math.abs(video?.side_data_list?.find((d: any) => d.rotation !== undefined)?.rotation ?? 0) % 180 === 90, [width, height] = turned ? [video.height, video.width] : [video?.width ?? 0, video?.height ?? 0];
  const [hash, level, looked] = await Promise.all([hashOf(path), hears ? levels(path, length) : new Int8Array(Math.ceil(length / 240)).fill(-99), video && shots ? lookThrough(path, width, height, length) : { shots: [], seen: NOTHING }]);
  const beside = words ?? path.replace(/\.[^.]+$/, ".words.json");
  const told = existsSync(beside) ? transcript(JSON.parse(readFileSync(beside, "utf8")), length, level) : words ? fail(`there's no file ${words}`) : undefined;
  return { hash, size: statSync(path).size, length, fps: b ? a / b : 0, width, height, level, ...looked, words: told?.words ?? [], fixed: told?.fixed ?? [], transcribed: !!told };
}
const fail = (m: string): never => { throw new Refused(m); };

async function levels(path: string, length: number) {
  const { stdout: b } = await run("ffmpeg", ["-v", "error", "-i", path, "-vn", "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", `${RATE}`, "-f", "s16le", "-"], big), n = b.length >> 1, out = new Int8Array(Math.ceil(length / 240)).fill(-99);
  for (let h = 0; h < out.length; h++) { let p = 0; const end = Math.min(n, (h + 1) * 240); for (let i = h * 240; i < end; i++) { const v = b.readInt16LE(i * 2) / 32768; p += v * v; } out[h] = Math.max(-99, Math.round(10 * Math.log10(p / 240 + 1e-12))); }
  return out;
}
/** A transcript as it should have been: in order, inside the file, no word on another or without length. Which words
 *  needed that is told, not hidden. Times are taken as seconds, or as milliseconds where they're named so. */
export function transcript(raw: any, length: number, level: Int8Array): { words: Told[]; fixed: string[] } {
  const list: any[] = Array.isArray(raw) ? raw : raw?.words; if (!Array.isArray(list)) throw new Refused("a transcript is a list of { text, from, to }, in seconds");
  const fixed: string[] = [], put = (text: string, at: number) => fixed.push(`"${text}" ${(at / RATE).toFixed(2)}`); const words: Told[] = [];
  for (const w of list) {
    const text = `${w?.text ?? w?.word ?? ""}`.trim(), k = "start_ms" in Object(w) ? RATE / 1000 : RATE; let from = Math.round((w?.start_ms ?? w?.from ?? w?.start) * k), to = Math.round((w?.end_ms ?? w?.to ?? w?.end) * k);
    if (!text || !Number.isFinite(from) || !Number.isFinite(to) || from >= length || to <= 0) { put(text, from || 0); continue; }
    if (from < 0 || to > length || to <= from) { put(text, from); from = Math.max(0, from); to = Math.min(length, Math.max(to, from + RATE / 50)); }
    // two people at once are told in the order that reads, their times crossing: only one far out of place is moved
    let i = words.length; while (i && words[i - 1].from - from > RATE) i--; if (i < words.length) put(text, from);
    words.splice(i, 0, { text, from, to });
  }
  for (let i = 1; i < words.length; i++) {
    const a = words[i - 1], b = words[i]; if (b.from >= a.to) continue;
    put(b.text, b.from); const middle = Math.round((Math.max(a.from, b.from) + Math.min(a.to, b.to)) / 2); a.to = Math.max(a.from + 1, middle); b.from = a.to; b.to = Math.max(b.to, b.from + 1);
  }
  // a word is often given the silence beside it: an eighth of a second or more of that goes back to being a pause
  for (const w of words) {
    const a = Math.floor(w.from / 240), b = Math.ceil(w.to / 240), top = Math.max(...level.subarray(a, b)), loud = (i: number) => level[i] > top - 22;
    let x = a, y = b - 1; while (x < y && !loud(x)) x++; while (y > x && !loud(y)) y--;
    const from = x - a > 25 ? (x - 4) * 240 : w.from, to = b - y > 30 ? (y + 9) * 240 : w.to; if (from > w.from || to < w.to) { put(w.text, w.from); w.from = from; w.to = Math.max(to, from + 240); }
  }
  return { words: words.filter((w) => w.to > w.from && w.to <= length), fixed };
}
