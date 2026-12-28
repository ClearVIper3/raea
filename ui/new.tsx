// A new project: what to make is the big question, and everything else can be left out.
import { createSignal, For, Show } from "solid-js";
import { ask, folder, here, type Space, write } from "./api.ts";
import { spoken } from "./arrange.ts";
import { known } from "./library.tsx";
import { go, logo } from "./main.tsx";
import { act, Icon, IconButton, Logo, tell, Top, yes } from "./parts.tsx";

/** What was picked among a space's files on the way here. */
let carried: string[] = [];
export const carry = (names: string[]) => {
  carried = names;
};
/** What the next project would be, from what a space has learned: a value of each factor, and what it means. */
let suggested: { name: string; value: string; means?: string }[] = [];
export const suggest = (l: typeof suggested) => {
  suggested = l;
};
const SIZES = ["1080x1920", "1080x1350", "1080x1080", "1920x1080"];
export function New(p: { space: Space }) {
  const [clips, setClips] = createSignal(carried),
    [sizes, setSizes] = createSignal<string[]>([]),
    [differs, setDiffers] = createSignal<{ name: string; values: string }[]>(
      suggested.map(({ name, value }) => ({ name, values: value })),
    ),
    means = suggested.flatMap((s) => s.means ?? []).join("\n"),
    [making, setMaking] = createSignal(false);
  carried = [];
  suggested = [];
  const list = (s: string) =>
      s
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    all = () => [
      ...differs().map((d) => ({ name: d.name.trim(), values: list(d.values) })),
      { name: "size", values: sizes() },
    ],
    count = () => all().reduce((n, d) => n * Math.max(1, d.name ? d.values.length : 1), 1);
  const start = async (e: SubmitEvent) => {
    e.preventDefault();
    const given = Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement)) as Record<
        string,
        string
      >,
      brief = given.brief.trim(),
      title =
        given.name.trim() ||
        brief
          .split(/\s+/)
          .slice(0, 4)
          .join(" ")
          .replace(/[.,:]+$/, "");
    let name = folder(title) || "project";
    const taken = (n: string) => p.space.projects.some((x) => x.name === n);
    if (given.name.trim() && taken(name))
      return tell("There’s a project by that name already.", { wrong: true });
    for (let i = 2, first = name; taken(name); i++) name = `${first}-${i}`;
    const head = [
      `name: ${title}`,
      ...(given.identity ? [`identity: ${given.identity}`] : []),
      ...(given.due ? [`due: ${given.due}`] : []),
      ...all().flatMap((d) =>
        !d.name || !d.values.length
          ? []
          : `${d.name}: ${d.values.length > 1 ? `[${d.values.join(", ")}]` : d.values[0]}`,
      ),
    ];
    setMaking(true);
    const ok = await act(
      write(
        `---\n${head.join("\n")}\n---\n${brief}\n${clips().length ? `\nUse this: ${clips().join(", ")}.\n` : ""}`,
        p.space.name,
        name,
        "brief.md",
      ),
    );
    if (ok && here().agent) await act(ask(p.space.name, "work", { project: name }));
    if (ok) go(p.space.name, name);
    else setMaking(false);
  };
  return (
    <form class="scroll making" onSubmit={start}>
      <Top
        title="New project"
        logo={<Logo src={logo(p.space)} name={p.space.title} />}
        onBack={() => go(p.space.name)}
      >
        <button type="submit" class="main" disabled={making()}>
          {count() > 1 ? `Make ${count()} videos` : "Start"}
        </button>
      </Top>
      <div class="page">
        <label>
          <h2>What should raea make?</h2>
          <textarea
            name="brief"
            required
            rows="7"
            value={means}
            ref={(f) => queueMicrotask(() => f.focus())}
            placeholder="Who it’s for, what it should say, and how it should feel"
          />
        </label>
        <Show when={clips().length}>
          <div class="chips">
            <For each={clips()}>
              {(c) => (
                <span class="chip">
                  <Icon name="clip" />
                  {c}
                  <IconButton
                    icon="close"
                    name={`Leave out ${c}`}
                    onClick={() => setClips((l) => l.filter((x) => x !== c))}
                  />
                </span>
              )}
            </For>
          </div>
        </Show>
        <div class="two">
          <label>
            Name
            <input
              name="name"
              autocomplete="off"
              placeholder="From the first words, if left empty"
            />
          </label>
          <label>
            Due
            <input name="due" type="date" />
          </label>
        </div>
        <Show when={known().length}>
          <fieldset class="chips">
            <legend>Who it’s for</legend>
            <For each={known()}>
              {(i) => (
                <label class="chip">
                  <input
                    type="radio"
                    name="identity"
                    value={i.name}
                    checked={i.name === p.space.factors.identity}
                  />
                  {i.title}
                </label>
              )}
            </For>
          </fieldset>
        </Show>
        <fieldset class="chips">
          <legend>Shapes</legend>
          <For each={SIZES}>
            {(s) => (
              <button
                type="button"
                class="chip"
                aria-pressed={yes(sizes().includes(s))}
                onClick={() =>
                  setSizes((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]))
                }
              >
                <i style={{ "aspect-ratio": s.replace("x", " / ") }} />
                {spoken(s)}
              </button>
            )}
          </For>
        </fieldset>
        <fieldset>
          <legend>What differs from one video to the next</legend>
          <For each={differs()} keyed={false}>
            {(d, i) => {
              const put = (x: object) =>
                setDiffers((l) => l.map((y, k) => (k === i ? { ...y, ...x } : y)));
              return (
                <div class={["differs", `t${i % 4}`]}>
                  <input
                    aria-label="What differs"
                    placeholder="Opening"
                    autocomplete="off"
                    value={d().name}
                    onInput={(e) => put({ name: e.currentTarget.value.replace(/[^\w -]/g, "") })}
                  />
                  <input
                    aria-label="Its values, with commas between"
                    placeholder="the price, a vet, a question"
                    autocomplete="off"
                    value={d().values}
                    onInput={(e) => put({ values: e.currentTarget.value })}
                  />
                  <IconButton
                    icon="close"
                    name="Take it out"
                    onClick={() => setDiffers((l) => l.filter((_, k) => k !== i))}
                  />
                </div>
              );
            }}
          </For>
          <button
            type="button"
            class="ghost"
            onClick={() => setDiffers((l) => [...l, { name: "", values: "" }])}
          >
            <Icon name="plus" />
            Add
          </button>
        </fieldset>
      </div>
    </form>
  );
}
