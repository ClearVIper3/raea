// What raea needs to know before it goes on: each question with answers to tap and room for another, sent together.
import { createSignal, For, Show } from "solid-js";
import type { Stage } from "../sdk/edit/steps.ts";
import { act as change } from "./api.ts";
import { act, Button, Chip, Words } from "./parts.tsx";

type Ask = Stage["asks"][number];
export function Questions(p: { of: Ask[]; space: string; project: string; name: string }) {
  const [picked, setPicked] = createSignal<Record<number, string[]>>({}),
    [typed, setTyped] = createSignal<Record<number, string>>({}),
    mine = (a: Ask) => picked()[a.id] ?? [],
    pick = (a: Ask, x: string) =>
      setPicked((all) => {
        const had = all[a.id] ?? [],
          rest = had.filter((y) => y !== x);
        // several can be looked at, and of anything else one is meant
        return { ...all, [a.id]: had.includes(x) ? rest : a.accounts ? [...had, x] : [x] };
      }),
    answer = (a: Ask) =>
      [...mine(a), typed()[a.id]?.trim()].filter(Boolean).join(a.accounts ? ", " : ". ");
  return (
    <form
      class="questions"
      onSubmit={(e) => {
        e.preventDefault();
        void act(
          (async () => {
            for (const a of p.of)
              await change(p.space, "answer", {
                project: p.project,
                args: [`${a.id}`, answer(a)],
              });
          })(),
          `${p.name} goes on with it`,
        );
      }}
    >
      <For each={p.of} keyed={(a) => a.id}>
        {(a) => (
          <fieldset>
            <legend>
              <Words of={a().text} />
            </legend>
            <Show when={a().why}>
              <small>{a().why}</small>
            </Show>
            <Show when={a().picks}>
              {(all) => (
                <div class="chips">
                  <For each={all()}>
                    {(x) => (
                      <Chip on={mine(a()).includes(x)} onPick={() => pick(a(), x)}>
                        {x.replace(/^https?:\/\/(www\.)?|\/$/g, "")}
                      </Chip>
                    )}
                  </For>
                </div>
              )}
            </Show>
            <input
              aria-label={`Your answer: ${a().text}`}
              autocomplete="off"
              placeholder={
                a().accounts
                  ? "Add links to others"
                  : a().picks
                    ? "Or say it yourself"
                    : "Your answer"
              }
              value={typed()[a().id] ?? ""}
              onInput={(e) => {
                const text = e.currentTarget.value;
                setTyped((all) => ({ ...all, [a().id]: text }));
              }}
            />
          </fieldset>
        )}
      </For>
      <Button kind="main" submit off={!p.of.every(answer)}>
        {p.of.length > 1 ? "Send answers" : "Answer"}
      </Button>
    </form>
  );
}
