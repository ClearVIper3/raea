// A space's footage: every clip with what's said in it. Clips dropped on the space are read, and their words are here once
// they have been.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Job } from "../sdk/serve.ts";
import { ask, changed, file, RATE, type Space, write } from "./api.ts";
import { clock, Icon, Sheet } from "./parts.tsx";

export function Footage(p: { space: Space; jobs: Job[] }) {
  const clips = createMemo(async () => {
      changed(p.space.name);
      return (await ask(p.space.name, "find")).sources;
    }),
    [open, setOpen] = createSignal<number>(),
    [over, setOver] = createSignal(false),
    [sending, setSending] = createSignal(0),
    [wrong, setWrong] = createSignal("");
  const reading = () => p.jobs.find((j) => j.args[0] === "add"),
    busy = () => ["waiting", "running"].includes(reading()?.state ?? "");
  const add = async (files: File[]) => {
    setWrong("");
    try {
      const names: string[] = [];
      for (const [i, f] of files.entries()) {
        setSending(files.length - i);
        if (clips().some((c) => c.file === `clips/${f.name}`))
          throw new Error(`There's a clip called ${f.name} already.`);
        await write(f, p.space.name, "clips", f.name);
        names.push(`clips/${f.name}`);
      }
      if (names.length) await ask(p.space.name, "add", { args: names });
    } catch (e) {
      setWrong((e as Error).message);
    }
    setSending(0);
  };
  return (
    <section
      class={["footage", { over: over() }]}
      aria-label="Footage"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void add([...e.dataTransfer!.files]);
      }}
    >
      <h2>Footage</h2>
      <div>
        <For each={clips()} keyed={(c) => c.id}>
          {(c) => (
            <button type="button" onClick={() => setOpen(c().id)} title={c().name}>
              <Show when={c().file}>
                <video src={`${file(p.space.name, c().file!)}#t=1`} muted preload="metadata" />
              </Show>
              <small>{clock(c().length / RATE)}</small>
            </button>
          )}
        </For>
        <label class="add">
          <Icon name="plus" />
          Add clips
          <input
            type="file"
            multiple
            accept="video/*,audio/*"
            onChange={(e) => void add([...e.currentTarget.files!])}
          />
        </label>
      </div>
      <Show when={sending() || busy()}>
        <p aria-live="polite">
          {sending() ? `Sending ${sending()} more` : "Reading what's said and seen"}
        </p>
      </Show>
      <Show when={wrong() || reading()?.state === "failed"}>
        <p class="wrong" role="alert">
          {wrong() || reading()!.said}
        </p>
      </Show>
      <Show when={clips().find((c) => c.id === open())}>
        {(c) => <Clip space={p.space.name} clip={c()} onClose={() => setOpen()} />}
      </Show>
    </section>
  );
}

export type Said = {
  name: string;
  file?: string;
  words: { id: number; text: string; from: number; to: number; voice?: string }[];
};
/** A clip and its words: press one to hear it. */
export function Clip(p: { space: string; clip: Said; from?: number; onClose: () => void }) {
  let video!: HTMLVideoElement;
  const [now, setNow] = createSignal((p.from ?? 0) / RATE);
  return (
    <Sheet name={p.clip.name} onClose={p.onClose}>
      <div class="clip">
        <Show when={p.clip.file} fallback={<p>This clip is somewhere the page can't reach.</p>}>
          <video
            ref={video}
            src={`${file(p.space, p.clip.file!)}#t=${now()}`}
            controls
            onTimeUpdate={() => setNow(video.currentTime)}
          />
        </Show>
        <p>
          <For each={p.clip.words} fallback="Nothing is said in it.">
            {(w, i) => (
              <>
                <Show when={i() && w.voice !== p.clip.words[i() - 1].voice}>
                  <br />
                </Show>
                <button
                  type="button"
                  class={{ on: now() * RATE >= w.from && now() * RATE < w.to }}
                  onClick={() => {
                    video.currentTime = w.from / RATE;
                    void video.play();
                  }}
                >
                  {w.text}
                </button>{" "}
              </>
            )}
          </For>
        </p>
      </div>
    </Sheet>
  );
}
