// A space's files: folders first, then what's in them. Footage can be searched by what's said in it, and what's picked goes
// into a new project.
import { createMemo, createSignal, For, Show } from "solid-js";
import {
  ask,
  busy,
  changed,
  file,
  here,
  list,
  load,
  newest,
  of,
  RATE,
  type Space,
  still,
  write,
} from "./api.ts";
import { axes, called, many, spoken } from "./arrange.ts";
import { go } from "./main.tsx";
import { carry } from "./new.tsx";
import { None, act, Button, clock, Find, Icon, IconButton, Row, Sheet, yes } from "./parts.tsx";
import { ByLink } from "./share.tsx";
import { Head } from "./space.tsx";

type Item = {
  id: string;
  name: string;
  folder: "Footage" | "Finished" | "Brand" | "Briefs" | "Files";
  pic?: string;
  src?: string;
  text?: string;
  /** how long it is, in seconds */
  length?: number;
  /** a clip's words */
  clip?: Said;
};
const PIC = /\.(png|jpe?g|webp|gif|svg|avif)$/i,
  FILM = /\.(mp4|mov|webm|mkv|m4v)$/i;

/** Puts files in a space, and has raea read the ones with something to see or hear. */
export async function bring(space: string, files: File[], left: (n: number) => void = () => {}) {
  const clips: string[] = [];
  try {
    for (const [i, f] of files.entries()) {
      left(files.length - i);
      const film = /^(video|audio)/.test(f.type),
        to = film ? "clips" : "files";
      if ((await list(space, to)).includes(f.name))
        throw new Error(`There’s a file called ${f.name} already.`);
      await write(f, space, to, f.name);
      if (film) clips.push(`clips/${f.name}`);
    }
  } finally {
    if (clips.length) await ask(space, "add", { args: clips });
  }
}
export function Files(p: { space: Space }) {
  const [q, setQ] = createSignal(""),
    [at, setAt] = createSignal<Item["folder"]>(),
    [picks, setPicks] = createSignal<string[]>([]),
    [open, setOpen] = createSignal<string>(),
    [over, setOver] = createSignal(false),
    [sending, setSending] = createSignal(0);
  const items = createMemo(async (): Promise<Item[]> => {
    changed(p.space.name);
    // read before anything's waited for: after that, it's as it was on the page before
    const { space } = p,
      s = space.name,
      brands = [...new Set([space, ...space.projects].flatMap((x) => x.factors.identity ?? []))],
      [found, all, loose, ...marks] = await Promise.all([
        of(s, "find"),
        load([space]),
        list(s, "files"),
        ...brands.map((b) => list("identities", b)),
      ]);
    const other = (path: string[], name: string, folder: Item["folder"]): Item => {
      const src = file(...path, name);
      return {
        id: src,
        name,
        folder,
        src,
        pic: PIC.test(name) ? src : FILM.test(name) ? `${src}?still=1` : undefined,
      };
    };
    return [
      ...found.sources.map((c): Item => {
        const src = c.file && file(s, c.file);
        return {
          id: `clip${c.id}`,
          name: c.name,
          folder: "Footage",
          src,
          pic: src && FILM.test(c.file!) ? `${src}?still=1` : undefined,
          length: c.length / RATE,
          clip: c,
        };
      }),
      ...all.flatMap((l) =>
        l.videos
          .filter((v) => v.standing === "approved" && newest(v))
          .map((v): Item => {
            const r = newest(v)!;
            return {
              id: `made${l.id}${r.id}`,
              name: [
                l.project.title,
                ...called(v.factors, axes(l.videos)).map((x) => spoken(x.value)),
              ].join(", "),
              folder: "Finished",
              src: file(s, l.project.name, r.file),
              pic: still(l, v),
              length: r.length / RATE,
            };
          }),
      ),
      ...marks.flatMap((names, i) =>
        names.filter((n) => PIC.test(n)).map((n) => other(["identities", brands[i]], n, "Brand")),
      ),
      ...loose.map((n) => other([s, "files"], n, "Files")),
      ...space.projects.map(
        (x): Item => ({
          id: `brief${x.name}`,
          name: `${x.title} brief`,
          folder: "Briefs",
          text: x.text,
        }),
      ),
    ];
  });
  const folders = () => [...new Set(items().map((i) => i.folder))],
    shown = () => {
      const want = q().trim().toLowerCase();
      return items().filter(
        (i) =>
          (!at() || i.folder === at()) &&
          `${i.name} ${i.text ?? ""} ${i.clip?.words.map((w) => w.text).join(" ") ?? ""}`
            .toLowerCase()
            .includes(want),
      );
    },
    flip = (id: string) =>
      setPicks((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])),
    use = (ids: string[]) => {
      carry(items().flatMap((i) => (ids.includes(i.id) ? i.name : [])));
      go(p.space.name, "~new");
    };
  const reading = () => here().jobs.find((j) => j.space === p.space.name && j.args[0] === "add");
  const add = async (files: File[]) => {
    await act(bring(p.space.name, files, setSending));
    setSending(0);
  };
  return (
    <div
      class={["scroll", { dropping: over() }]}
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
      <Head space={p.space} tab="~assets">
        <Show
          when={picks().length}
          fallback={
            <label class="main">
              <Icon name="plus" />
              Add
              <input
                type="file"
                multiple
                aria-label="Add files"
                onChange={(e) => void add([...e.currentTarget.files!])}
              />
            </label>
          }
        >
          <Button kind="ghost" onClick={() => setPicks([])}>
            Clear
          </Button>
          <Button kind="main" onClick={() => use(picks())}>
            New project with {picks().length}
          </Button>
        </Show>
      </Head>
      <div class="page">
        <div class="bar">
          <Show when={at()}>
            <IconButton icon="back" name="All assets" onClick={() => setAt()} />
            <h2>{at()}</h2>
          </Show>
          <Find name="Search files" placeholder="Search by name, or by what’s said" onText={setQ} />
          <Show when={here().apps}>
            <ByLink onLink={({ link }) => ask(p.space.name, "add", { args: [link] })} />
          </Show>
        </div>
        <Show when={sending() || busy(reading())}>
          <p class="line" aria-live="polite">
            {sending()
              ? `Sending ${sending()} more`
              : reading()?.said.split("\n\n\n").at(-1) || "Reading what’s said and seen"}
          </p>
        </Show>
        <Show when={reading()?.state === "failed"}>
          <p class="wrong" role="alert">
            {reading()!.said}
          </p>
        </Show>
        <Show when={!at() && !q().trim()}>
          <div class="folders">
            <For each={folders()}>
              {(f) => (
                <Row
                  lead={<Icon name="folder" />}
                  title={f}
                  says={many(items().filter((i) => i.folder === f).length, "file")}
                  opens={`Open ${f}`}
                  onOpen={() => setAt(f)}
                />
              )}
            </For>
          </div>
        </Show>
        <div class="files">
          <For
            each={shown()}
            keyed={(i) => i.id}
            fallback={
              <None>
                {q().trim()
                  ? `Nothing found for “${q().trim()}”.`
                  : "Nothing here yet. Drop files in to add them."}
              </None>
            }
          >
            {(i) => (
              <div class={{ on: picks().includes(i().id) }}>
                <button
                  type="button"
                  onClick={() => (picks().length ? flip(i().id) : setOpen(i().id))}
                >
                  <span>
                    <Show when={i().pic} fallback={i().text ?? <Icon name="file" />}>
                      <img src={i().pic} alt="" class={{ whole: PIC.test(i().name) }} />
                    </Show>
                    <Show when={i().length}>
                      <small>{clock(i().length!)}</small>
                    </Show>
                  </span>
                  {i().name}
                </button>
                <button
                  type="button"
                  class="tick"
                  role="checkbox"
                  aria-checked={yes(picks().includes(i().id))}
                  aria-label={`Pick ${i().name}`}
                  onClick={() => flip(i().id)}
                >
                  <span>
                    <Icon name="check" />
                  </span>
                </button>
              </div>
            )}
          </For>
        </div>
      </div>
      <Show when={items().find((i) => i.id === open())}>
        {(i) => (
          <Show
            when={i().clip}
            fallback={
              <Sheet name={i().name} onClose={() => setOpen()}>
                <div class="seen">
                  <h2>{i().name}</h2>
                  <Show when={i().src} fallback={<p>{i().text}</p>}>
                    <Show
                      when={PIC.test(i().src!)}
                      fallback={
                        <Show
                          when={FILM.test(i().src!)}
                          fallback={
                            <a class="solid" href={i().src} download={i().name}>
                              <Icon name="download" />
                              Download
                            </a>
                          }
                        >
                          <video src={i().src} poster={i().pic} controls playsinline />
                        </Show>
                      }
                    >
                      <img src={i().src} alt="" />
                    </Show>
                  </Show>
                </div>
              </Sheet>
            }
          >
            <Clip space={p.space.name} clip={i().clip!} onClose={() => setOpen()} />
          </Show>
        )}
      </Show>
    </div>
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
    <Sheet name={p.clip.name} class="wide" onClose={p.onClose}>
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
