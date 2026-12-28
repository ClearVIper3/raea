// What answers a form's questions: the same on a product's own form and beside the brief in Ideate.
import { For, Show } from "solid-js";
import { type Draft, type Question, SIZES } from "../sdk/edit/form.ts";
import { here, type Space } from "./api.ts";
import { many } from "./arrange.ts";
import { bring } from "./files.tsx";
import { known } from "./library.tsx";
import { act, Chip, Field, Held, Icon } from "./parts.tsx";
import { ByLink, bytes } from "./share.tsx";
import { inOrder } from "./tree.ts";

/** The things made here, in the order they're shown everywhere. */
export const offered = () => inOrder(here().products.filter((x) => !x.archived));

/** What's been answered so far, and what changes it. */
export type Given = Pick<Draft, "said" | "files" | "links" | "identity">;
type Of = { of: Given; space: string; onPut: (x: Partial<Given>) => void };

export const AddFiles = (p: Of) => (
  <label class="chip">
    <Icon name="plus" />
    Add files
    <input
      type="file"
      multiple
      onChange={async (e) => {
        const l = [...(e.currentTarget.files ?? [])];
        if (await act(bring(p.space, l)))
          p.onPut({ files: [...p.of.files, ...l.map((f) => f.name)] });
      }}
    />
  </label>
);
/** The files and links that go with it, and the ways to add more unless they're somewhere else already. */
export const Footage = (p: Of & { only?: boolean }) => (
  <>
    <For each={p.of.files}>
      {(f) => (
        <Held
          icon="clip"
          name={f}
          onOut={() => p.onPut({ files: p.of.files.filter((x) => x !== f) })}
        />
      )}
    </For>
    <For each={p.of.links}>
      {(l) => (
        <Held
          icon="folder"
          name={l.name}
          says={l.says}
          onOut={() => p.onPut({ links: p.of.links.filter((x) => x !== l) })}
        />
      )}
    </For>
    <Show when={!p.only}>
      <AddFiles {...p} />
      <Show when={here().apps}>
        <ByLink
          onLink={({ name, link, files, size }) =>
            p.onPut({
              links: [
                ...p.of.links.filter((x) => x.link !== link),
                { name, link, says: `${many(files.length, "file")}, ${bytes(size)}` },
              ],
            })
          }
        />
      </Show>
    </Show>
  </>
);
/** Whether it has to be said who something is for: there's more than one, and the space isn't one's own. */
export const asksWho = (space: Space) => known().length > 1 && !space.factors.identity;
export const Who = (p: Of) => (
  <fieldset class="chips">
    <legend>Who it’s for</legend>
    <For each={known()}>
      {(i) => (
        <Chip on={p.of.identity === i.name} onPick={() => p.onPut({ identity: i.name })}>
          {i.title}
        </Chip>
      )}
    </For>
  </fieldset>
);
/** What answers one question, by its kind. Somebody outside gives a link to their files, since they've no space here. */
export function Answer(p: Of & { q: Question; guest?: boolean }) {
  const { q } = p,
    is = () => p.of.said[q.name] ?? q.usual ?? "",
    put = (v: string) => p.onPut({ said: { ...p.of.said, [q.name]: v } }),
    lines = {
      autocomplete: "off",
      required: q.needed,
      onInput: (e: { currentTarget: { value: string } }) => put(e.currentTarget.value),
    } as const;
  if (q.kind === "one" || (q.kind === "files" && !p.guest))
    return (
      <fieldset class="chips">
        <legend>
          {q.name}
          <Show when={q.needed}>
            <small>Must have</small>
          </Show>
        </legend>
        <Show when={q.kind === "one"} fallback={<Footage {...p} />}>
          <For each={q.of}>
            {(v) => (
              <Chip on={is() === v} onPick={() => put(is() === v ? (q.usual ?? "") : v)}>
                <Show when={SIZES[v]}>
                  <i style={{ "aspect-ratio": v.replace(":", " / ") }} />
                </Show>
                {v}
              </Chip>
            )}
          </For>
        </Show>
        <Show when={q.says}>
          <small>{q.says}</small>
        </Show>
      </fieldset>
    );
  return (
    <Field name={q.name} must={q.needed}>
      {q.kind === "date" ? (
        <input {...lines} type="date" value={is()} />
      ) : q.kind === "short" || q.kind === "files" ? (
        <input
          {...lines}
          placeholder={q.kind === "files" ? "A link to the folder" : q.says}
          value={is()}
        />
      ) : (
        <textarea {...lines} rows="3" placeholder={q.says} value={is()} />
      )}
    </Field>
  );
}
