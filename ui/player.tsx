// The one player. It keeps playing, or stays paused, as you go from video to video.
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { clock, Face, Icon, IconButton } from "./parts.tsx";

/** A moment of the video, or the stretch from one to another, in seconds. */
export type Part = [from: number, to: number];
export type Handle = { seek: (s: number) => void; toggle: () => void; pause: () => void };
export function Player(p: {
  src: string;
  poster?: string;
  /** its width over its height, until the video itself says */
  wide: number;
  /** the comments on it, as faces on its timeline */
  marks: { id: number; who: string; at: number; until?: number }[];
  onMark: (id: number) => void;
  now: number;
  onNow: (s: number) => void;
  /** what's being drawn on, if something is */
  part?: Part;
  onPart: (x?: Part) => void;
  onAlone: () => void;
  ref: (h: Handle) => void;
  /** what's over the picture */
  children: (wide: number) => JSX.Element;
}) {
  let video!: HTMLVideoElement,
    want = false,
    from = 0;
  const [length, setLength] = createSignal(0),
    [shape, setShape] = createSignal<number>(),
    [playing, setPlaying] = createSignal(false),
    [quiet, setQuiet] = createSignal(false),
    [gone, setGone] = createSignal(false),
    /** where on the timeline is being pointed at */
    [peek, setPeek] = createSignal<number>();
  let glance!: HTMLVideoElement;
  const seek = (s: number) => {
      video.currentTime = Math.max(0, Math.min((video.duration || 1) - 0.01, s));
      p.onNow(video.currentTime);
    },
    play = () => void video.play().catch(() => {}),
    toggle = () => {
      want = video.paused;
      if (want) play();
      else video.pause();
    },
    pause = () => {
      want = false;
      video.pause();
    },
    tick = () => {
      if (!video.isConnected || video.paused) return;
      p.onNow(video.currentTime);
      requestAnimationFrame(tick);
    };
  p.ref({ seek, toggle, pause });
  const share = (s: number) => `${Math.min(1, s / (length() || 1)) * 100}%`,
    wide = () => shape() ?? p.wide,
    drag = (e: PointerEvent, first = false) => {
      const el = e.currentTarget as Element;
      if (!first && !el.hasPointerCapture(e.pointerId)) return;
      const r = el.getBoundingClientRect(),
        s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * length();
      if (first) {
        el.setPointerCapture(e.pointerId);
        from = s;
      }
      seek(s);
      p.onPart([Math.min(from, s), Math.max(from, s)]);
    };
  return (
    <div class="player stack">
      <div class="picture">
        <div style={{ "--wide": wide() }}>
          <video
            ref={video}
            src={p.src}
            poster={p.poster}
            loop
            playsinline
            muted={quiet()}
            preload="auto"
            onLoadedMetadata={() => {
              setGone(false);
              setLength(video.duration);
              setShape(video.videoWidth / video.videoHeight || undefined);
              if (want) play();
            }}
            // a browser may leave a video black until it's moved
            onLoadedData={() => !want && seek(video.currentTime)}
            onEmptied={() => p.onNow(0)}
            onError={() => setGone(true)}
            onSeeked={() => p.onNow(video.currentTime)}
            onPlay={() => {
              setPlaying(true);
              tick();
            }}
            onPause={() => setPlaying(false)}
          />
          <Show when={!p.part}>
            <button
              type="button"
              class={["play middle", { playing: playing() }]}
              aria-label={playing() ? "Pause" : "Play"}
              onClick={toggle}
              onDblClick={() => p.onAlone()}
            >
              <span class="middle">
                <Icon name={playing() ? "pause" : "play"} />
              </span>
            </button>
          </Show>
          <Show when={gone()}>
            <p>This video didn’t load.</p>
          </Show>
          {p.children(wide())}
        </div>
      </div>
      <div class="controls across">
        <time>{clock(p.now)}</time>
        <span
          class="track across"
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse" || !length()) return;
            const r = e.currentTarget.getBoundingClientRect(),
              s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * length();
            setPeek(s);
            // a frame at a time: the next is asked for once this one's there
            if (glance && !glance.seeking) glance.currentTime = s;
          }}
          onPointerLeave={() => setPeek()}
        >
          <Show when={peek() !== undefined && !p.part}>
            <span class="glance" style={{ left: share(peek()!), "--wide": wide() }}>
              <video
                ref={glance}
                src={p.src}
                muted
                preload="auto"
                onSeeked={() =>
                  Math.abs(glance.currentTime - (peek() ?? 0)) > 0.2 &&
                  (glance.currentTime = peek()!)
                }
              />
              {clock(peek()!)}
            </span>
          </Show>
          <i class="line">
            <i style={{ width: share(p.now) }} />
          </i>
          <For each={p.marks.filter((m) => m.until)} keyed={(m) => m.id}>
            {(m) => (
              <i class="span" style={{ left: share(m().at), width: share(m().until! - m().at) }} />
            )}
          </For>
          <Show
            when={p.part}
            fallback={
              <>
                <input
                  type="range"
                  aria-label="Where it is"
                  min="0"
                  max={length() || 1}
                  step="0.01"
                  value={p.now}
                  onInput={(e) => seek(+e.currentTarget.value)}
                />
                <i class="knob" style={{ left: share(p.now) }} />
                <For each={p.marks} keyed={(m) => m.id}>
                  {(m) => (
                    <button
                      type="button"
                      class="said"
                      aria-label={`Comment at ${clock(m().at)}`}
                      style={{ left: share(m().at) }}
                      onClick={() => p.onMark(m().id)}
                    >
                      <Face who={m().who} />
                    </button>
                  )}
                </For>
              </>
            }
          >
            {(x) => (
              <span
                class="stretch"
                data-tip="Drag to cover a stretch"
                onPointerDown={(e) => drag(e, true)}
                onPointerMove={(e) => drag(e)}
              >
                <i style={{ left: share(x()[0]), width: share(x()[1] - x()[0]) }} />
              </span>
            )}
          </Show>
        </span>
        <time>{clock(length())}</time>
        <IconButton
          icon="pen"
          name={p.part ? "Stop marking" : "Mark up the video"}
          on={!!p.part}
          onClick={() => {
            if (p.part) return p.onPart();
            pause();
            p.onPart([p.now, p.now]);
          }}
        />
        <IconButton
          icon={quiet() ? "mute" : "loud"}
          name={quiet() ? "Sound on" : "Sound off"}
          onClick={() => setQuiet(!quiet())}
        />
        <IconButton
          icon="wide"
          name="Full screen"
          onClick={() => void video.requestFullscreen().catch(() => {})}
        />
      </div>
    </div>
  );
}
