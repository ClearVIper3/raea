// Search: spaces and projects by name, and footage by what's said in it.
import { createMemo, createSignal, For, Loading, onCleanup, Show } from "solid-js";
import { ask, file, here, of, RATE } from "./api.ts";
import { Clip, type Said } from "./files.tsx";
import { logo } from "./main.tsx";
import { clock, Logo, Row, Sheet, Thumb } from "./parts.tsx";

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
  // what's like it but doesn't say those words. It takes longer, so it waits for the typing to stop
  const [still, setStill] = createSignal("");
  let soon: ReturnType<typeof setTimeout>;
  const type = (w: string) => {
    setWant(w);
    clearTimeout(soon);
    soon = setTimeout(() => setStill(w.trim()), 400);
  };
  onCleanup(() => clearTimeout(soon));
  const near = createMemo(async () => {
    const text = still();
    if (text.length < 3) return [];
    const all = await Promise.all(
      here().spaces.map(async (s) => {
        const like = (on: string) =>
            ask(s.name, "alike", { args: [text], on })
              .then((x) => x.posts)
              .catch(() => []),
          [made, moments] = await Promise.all([like("made"), like("footage")]),
          { sources } = moments.length ? await of(s.name, "find") : { sources: [] };
        return [
          ...made.slice(0, 4).map((id) => {
            const [project, ...rest] = id.split("/");
            return {
              to: [s.name, project],
              src: `${file(s.name, project, ...rest)}?still=0.3`,
              title: s.projects.find((x) => x.name === project)?.title ?? project,
              says: `Video, ${s.title}`,
            };
          }),
          ...moments.slice(0, 6).flatMap((id) => {
            const [, n, at] = /^s(\d+)@(\d+)$/.exec(id) ?? [],
              clip = sources.find((c) => c.id === +n);
            if (!clip?.file) return [];
            const said = clip.words
              .filter((w) => w.from >= +at * RATE && w.from < (+at + 10) * RATE)
              .slice(0, 10)
              .map((w) => w.text)
              .join(" ");
            return {
              clip: { space: s.name, of: clip, from: +at * RATE },
              src: `${file(s.name, clip.file)}?still=${+at + 5}`,
              title: said || clip.name,
              says: `${s.title} ${clock(+at)}`,
            };
          }),
        ];
      }),
    );
    return all.flat();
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
        <div>
          <input
            autofocus
            aria-label="Search"
            placeholder="A space, a project, or what’s said or seen in a video"
            onInput={(e) => type(e.currentTarget.value)}
          />
          <Show when={want().trim()}>
            <For each={places()}>
              {(x) => (
                <Row
                  lead={<Logo src={logo(x.s)} name={x.s.title} />}
                  title={x.name}
                  says={x.in}
                  opens={`Open ${x.name}`}
                  onOpen={() => {
                    p.onOpen(...x.to);
                    p.onClose();
                  }}
                />
              )}
            </For>
            <Loading>
              <For each={said()}>
                {(x) => (
                  <Row
                    lead={
                      <Thumb
                        icon="play"
                        src={
                          x.of.file &&
                          `${file(x.space, x.of.file)}?still=${(x.from / RATE).toFixed(1)}`
                        }
                      />
                    }
                    title={x.text}
                    says={`${x.in} ${clock(x.from / RATE)}`}
                    opens={`Play “${x.text}”`}
                    onOpen={() => setClip({ space: x.space, of: x.of, from: x.from })}
                  />
                )}
              </For>
            </Loading>
            <Loading>
              <Show when={near().length}>
                <h3>Looks like it</h3>
              </Show>
              <For each={near()}>
                {(x) => (
                  <Row
                    lead={<Thumb icon="play" src={x.src} />}
                    title={x.title}
                    says={x.says}
                    opens={`Open ${x.title}`}
                    onOpen={() => {
                      if ("clip" in x) return setClip(x.clip);
                      p.onOpen(...x.to);
                      p.onClose();
                    }}
                  />
                )}
              </For>
              <Show when={!places().length && !said().length && !near().length}>
                <p>Nothing by that name, and nothing like it.</p>
              </Show>
            </Loading>
          </Show>
        </div>
      </Sheet>
    </Show>
  );
}
