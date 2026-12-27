// Search: spaces and projects by name, and footage by what's said in it.
import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import { ask, file, here, of, RATE } from "./api.ts";
import { Clip, type Said } from "./files.tsx";
import { logo } from "./main.tsx";
import { clock, Icon, Logo, Sheet } from "./parts.tsx";

export function Search(p: { onOpen: (...to: string[]) => void; onClose: () => void }) {
  const [want, setWant] = createSignal(""),
    [clip, setClip] = createSignal<{ space: string; of: Said; from: number }>(),
    has = (s: string) => s.toLowerCase().includes(want().trim().toLowerCase());
  const places = () =>
    here().spaces.flatMap((s) => [
      ...(has(s.title) ? [{ to: [s.name], name: s.title, in: "", s }] : []),
      ...s.projects.flatMap((x) =>
        has(x.title) ? [{ to: [s.name, x.name], name: x.title, in: s.title, s }] : [],
      ),
    ]);
  const said = createMemo(async () => {
    const text = want().trim();
    if (text.length < 3) return [];
    const all = await Promise.all(
      here().spaces.map(async (s) => {
        const { said } = await ask(s.name, "find", { args: [text] });
        if (!said.length) return [];
        const { sources } = await of(s.name, "find");
        return said.map((hit) => {
          const of = sources.find((c) => c.id === hit.source)!,
            at = of.words.findIndex((w) => w.id === hit.first);
          return {
            space: s.name,
            in: s.title,
            of,
            from: hit.from,
            text: of.words
              .slice(Math.max(0, at - 4), at + 8)
              .map((w) => w.text)
              .join(" "),
          };
        });
      }),
    );
    return all.flat().slice(0, 30);
  });
  return (
    <Show
      when={!clip()}
      fallback={
        <Clip
          space={clip()!.space}
          clip={clip()!.of}
          from={clip()!.from}
          onClose={() => setClip()}
        />
      }
    >
      <Sheet name="Search" class="find" onClose={p.onClose}>
        <div class="search">
          <input
            autofocus
            aria-label="Search"
            placeholder="A space, a project, or something that was said"
            onInput={(e) => setWant(e.currentTarget.value)}
          />
          <Show when={want().trim()}>
            <For each={places()}>
              {(x) => (
                <button
                  type="button"
                  onClick={() => {
                    p.onOpen(...x.to);
                    p.onClose();
                  }}
                >
                  <Logo src={logo(x.s)} name={x.s.title} />
                  <b>{x.name}</b>
                  <small>{x.in}</small>
                </button>
              )}
            </For>
            <Loading>
              <For each={said()}>
                {(x) => (
                  <button
                    type="button"
                    onClick={() => setClip({ space: x.space, of: x.of, from: x.from })}
                  >
                    <Show when={x.of.file} fallback={<Icon name="play" />}>
                      <img
                        src={`${file(x.space, x.of.file!)}?still=${(x.from / RATE).toFixed(1)}`}
                        alt=""
                      />
                    </Show>
                    <span>{x.text}</span>
                    <small>
                      {x.in} {clock(x.from / RATE)}
                    </small>
                  </button>
                )}
              </For>
              <Show when={!places().length && !said().length}>
                <p>Nothing by that name, and nobody says it.</p>
              </Show>
            </Loading>
          </Show>
        </div>
      </Sheet>
    </Show>
  );
}
