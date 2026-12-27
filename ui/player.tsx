// The one player. A box drawn on the picture is where a comment is about; dots under it are the comments there are.
import { createSignal, For, onCleanup, Show } from "solid-js";
import type { Box } from "../sdk/edit/cut.ts";
import { clock, IconButton } from "./parts.tsx";

export type Handle = { seek: (s: number) => void; toggle: () => void; pause: () => void };
export function Player(p: {
  src: string;
  marks: { id: number; at: number; box?: Box }[];
  box?: Box;
  onBox: (b?: Box) => void;
  now: number;
  onNow: (s: number) => void;
  ref: (h: Handle) => void;
}) {
  let video!: HTMLVideoElement, from: [number, number] | undefined;
  const [length, setLength] = createSignal(0),
    [playing, setPlaying] = createSignal(false),
    [quiet, setQuiet] = createSignal(false);
  const seek = (s: number) => {
      video.currentTime = Math.max(0, Math.min(length() - 0.01, s));
      p.onNow(video.currentTime);
    },
    toggle = () => void (video.paused ? video.play().catch(() => {}) : video.pause());
  p.ref({ seek, toggle, pause: () => video.pause() });
  const where = (e: PointerEvent): [number, number] => {
    const r = video.getBoundingClientRect(),
      share = (n: number) => Math.max(0, Math.min(1, n));
    return [share((e.clientX - r.left) / r.width), share((e.clientY - r.top) / r.height)];
  };
  // the space bar plays and pauses, and the arrows go a second either way, unless something is being typed or pressed
  const keys = (e: KeyboardEvent) => {
    if ((e.target as Element).closest("input, textarea, button, dialog")) return;
    if (e.key === " ") toggle();
    else if (e.key === "ArrowLeft") seek(p.now - 1);
    else if (e.key === "ArrowRight") seek(p.now + 1);
    else return;
    e.preventDefault();
  };
  addEventListener("keydown", keys);
  onCleanup(() => removeEventListener("keydown", keys));
  /** the box being drawn, or the one of a comment made at this moment */
  const shown = () => p.box ?? p.marks.find((m) => m.box && Math.abs(m.at - p.now) < 0.15)?.box;
  return (
    <div class="player">
      <div class="picture">
        <div
          onPointerDown={(e) => {
            from = where(e);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!from) return;
            const [x, y] = where(e),
              box: Box = [
                Math.min(x, from[0]),
                Math.min(y, from[1]),
                Math.abs(x - from[0]),
                Math.abs(y - from[1]),
              ];
            if (box[2] > 0.02 && box[3] > 0.02) {
              video.pause();
              p.onBox(box.map((n) => +n.toFixed(3)) as Box);
            }
          }}
          onPointerUp={(e) => {
            const [x, y] = where(e);
            // a press that didn't go anywhere plays or pauses
            if (from && Math.hypot(x - from[0], y - from[1]) < 0.02)
              p.box ? p.onBox(undefined) : toggle();
            from = undefined;
          }}
        >
          <video
            ref={video}
            src={p.src}
            autoplay
            loop
            playsinline
            muted={quiet()}
            onLoadedMetadata={() => setLength(video.duration)}
            onTimeUpdate={() => p.onNow(video.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
          <Show when={shown()}>
            {(b) => (
              <span
                class="box"
                style={{
                  left: `${b()[0] * 100}%`,
                  top: `${b()[1] * 100}%`,
                  width: `${b()[2] * 100}%`,
                  height: `${b()[3] * 100}%`,
                }}
              />
            )}
          </Show>
        </div>
      </div>
      <div class="controls">
        <IconButton
          icon={playing() ? "pause" : "play"}
          name={playing() ? "Pause" : "Play"}
          onClick={toggle}
        />
        <span class="track">
          <input
            type="range"
            aria-label="Where it is"
            min="0"
            max={length()}
            step="0.01"
            value={p.now}
            onInput={(e) => seek(+e.currentTarget.value)}
          />
          <For each={p.marks}>
            {(m) => <i style={{ left: `${(m.at / (length() || 1)) * 100}%` }} />}
          </For>
        </span>
        <time>
          {clock(p.now)} / {clock(length())}
        </time>
        <IconButton
          icon={quiet() ? "mute" : "loud"}
          name={quiet() ? "Sound on" : "Sound off"}
          onClick={() => setQuiet(!quiet())}
        />
        <IconButton icon="wide" name="Full screen" onClick={() => void video.requestFullscreen()} />
      </div>
    </div>
  );
}
