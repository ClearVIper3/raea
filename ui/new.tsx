// A new project: which of the things that are made here, and that one's own form. What to make is the big question, and
// everything that can be left out says what happens then.
import { createSignal, For, Match, Show, Switch } from "solid-js";
import type { Product } from "../sdk/edit/steps.ts";
import { ANYTHING, lacks, type Question, SIZES } from "../sdk/edit/form.ts";
import { begin, type Behind, here, type Space } from "./api.ts";
import { many } from "./arrange.ts";
import { bring } from "./files.tsx";
import { ByLink, bytes } from "./share.tsx";
import { cover, hue, KINDS } from "./flow.tsx";
import { Ideate } from "./ideate.tsx";
import { known } from "./library.tsx";
import { go, logo } from "./main.tsx";
import { act, Button, Chip, Field, Icon, IconButton, Logo, tell, Top } from "./parts.tsx";
import { inOrder } from "./tree.ts";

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
/** What's asked where a workspace hasn't said what it makes. */
const ANY: Omit<Product, "name"> = {
  title: "New project",
  text: "",
  group: "",
  makes: "",
  path: [],
  differs: ["opening"],
  form: ANYTHING,
};
const offered = () => inOrder(here().products.filter((x) => !x.archived));

export function New(p: { space: Space; product?: string }) {
  const product = () => offered().find((x) => x.name === p.product),
    // with nothing made here yet, what was brought along goes straight to a form that takes it
    brought = carried.length + suggested.length > 0;
  return (
    <Switch fallback={<Choose space={p.space} />}>
      <Match when={p.product === "~ideate"}>
        <Ideate space={p.space} />
      </Match>
      <Match when={product() || (brought && !offered().length)}>
        <Fill space={p.space} product={product()} />
      </Match>
    </Switch>
  );
}
function Choose(p: { space: Space }) {
  const n = () => offered().length;
  return (
    <div class="scroll choosing">
      <Top
        title="New project"
        logo={<Logo src={logo(p.space)} name={p.space.title} />}
        onBack={() => go(p.space.name)}
      />
      <div class="page">
        <h2>What should raea make?</h2>
        <Show when={n()}>
          {/* rows that come out even: two and two, not three and one */}
          <div
            class={["offers", { lots: n() > 4 }]}
            style={{ "--across": n() === 4 ? 2 : n() < 7 || n() === 9 ? 3 : 4 }}
          >
            <For each={offered()} keyed={(x) => x.name}>
              {(x) => <Offer of={x()} onPick={() => go(p.space.name, "~new", x().name)} />}
            </For>
          </div>
        </Show>
        <div class="ways">
          <button type="button" onClick={() => go(p.space.name, "~new", "~ideate")}>
            <span>
              <b>Ideate</b>
              Talk it through with raea, or type. It writes the brief with you, then makes it.
            </span>
            <span class="wave" aria-hidden="true">
              <For each={Array(24)}>{() => <i />}</For>
            </span>
          </button>
          <button type="button" onClick={() => go("~workflow", "~new")}>
            <span>
              <b>New workflow</b>
              {n()
                ? "None of these fit? Design one that does."
                : "For what you make again and again."}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
/** One of the things made here. Pointed at, it opens up: what it asks for, and the way it goes. */
const Offer = (p: { of: Product; onPick: () => void }) => {
  const path = () => p.of.path.flatMap((n) => here().steps.find((s) => s.name === n)?.title ?? []);
  return (
    <div style={{ "--hue": hue(p.of) }}>
      <button type="button" onClick={() => p.onPick()}>
        <span class="picture">
          <Show when={cover(p.of)} fallback={<Icon name="clapper" />}>
            {(src) => <img src={src()} alt="" />}
          </Show>
        </span>
        <b>{p.of.title}</b>
        <small>{p.of.makes}</small>
        <span class="opened">
          <span>
            <For each={p.of.form.filter((q) => q.needed)}>
              {(q) => (
                <small>
                  <Icon name={KINDS[q.kind][1]} />
                  {q.name}
                </small>
              )}
            </For>
            <Show when={path().length > 1}>
              <small>
                <Icon name="flow" />
                {many(path().length, "step")}, from “{path()[0]}” to “{path().at(-1)}”
              </small>
            </Show>
          </span>
        </span>
      </button>
    </div>
  );
};
/** A product's form. Somebody outside has it by a link: they give links to files, and see nothing that's here. */
export function Fill(p: { space: Space; product?: Product; title?: string; onDone?: () => void }) {
  const is = p.product ?? ANY,
    [main, ...rest] = is.form.length ? is.form : ANYTHING,
    [clips, setClips] = createSignal(carried),
    [given, setGiven] = createSignal<Record<string, string>>(
      Object.fromEntries(is.form.flatMap((q) => (q.usual ? [[q.name, q.usual]] : []))),
    ),
    [differs, setDiffers] = createSignal<{ name: string; values: string }[]>(
      suggested.length
        ? suggested.map(({ name, value }) => ({ name, values: value }))
        : is.differs.map((name) => ({ name, values: "" })),
    ),
    [linked, setLinked] = createSignal<(Behind & { link: string })[]>([]),
    means = suggested.flatMap((s) => s.means ?? []).join("\n"),
    [making, setMaking] = createSignal(false);
  carried = [];
  suggested = [];
  const parts = (s: string) =>
      s
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    all = () =>
      differs().flatMap((d) => {
        const values = parts(d.values),
          name = d.name.trim();
        return name && values.length ? [{ name, values }] : [];
      }),
    count = () => all().reduce((n, d) => n * d.values.length, 1);
  const start = async (e: SubmitEvent) => {
    e.preventDefault();
    const {
        "~name": name,
        "~identity": identity,
        ...typed
      } = Object.fromEntries(
        [...new FormData(e.currentTarget as HTMLFormElement)].map(([k, v]) => [k, `${v}`.trim()]),
      ) as Record<string, string>,
      wants = {
        product: p.product?.name,
        name,
        identity,
        said: { ...given(), ...typed },
        differs: Object.fromEntries(all().map((d) => [d.name, d.values])),
        files: clips(),
        links: linked().map((l) => l.link),
      },
      missing = lacks([main, ...rest], wants);
    if (missing) return tell(`It needs an answer first: ${missing.name}`, { wrong: true });
    setMaking(true);
    const made = begin(p.space.name, wants);
    if (await act(made)) p.onDone ? p.onDone() : go(p.space.name, await made);
    else setMaking(false);
  };
  const One = (o: { q: Question }) => (
    <fieldset class="chips">
      <legend>{o.q.name}</legend>
      <For each={o.q.of}>
        {(v) => (
          <Chip
            on={given()[o.q.name] === v}
            onPick={() =>
              setGiven((g) => ({
                ...g,
                [o.q.name]: g[o.q.name] === v ? (o.q.usual ?? "") : v,
              }))
            }
          >
            <Show when={SIZES[v]}>
              <i style={{ "aspect-ratio": v.replace(":", " / ") }} />
            </Show>
            {v}
          </Chip>
        )}
      </For>
      <Show when={o.q.says}>
        <small>{o.q.says}</small>
      </Show>
    </fieldset>
  );
  const Footage = (o: { q: Question }) => (
    <fieldset class="chips">
      <legend>
        {o.q.name}
        <Show when={o.q.needed}>
          <small>Must have</small>
        </Show>
      </legend>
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
      <label class="chip">
        <Icon name="plus" />
        Add files
        <input
          type="file"
          multiple
          onChange={async (e) => {
            const l = [...(e.currentTarget.files ?? [])];
            if (await act(bring(p.space.name, l))) setClips((x) => [...x, ...l.map((f) => f.name)]);
          }}
        />
      </label>
      <For each={linked()}>
        {(l) => (
          <span class="chip">
            <Icon name="folder" />
            {l.name}
            <small>
              {many(l.files.length, "file")}, {bytes(l.size)}
            </small>
            <IconButton
              icon="close"
              name={`Leave out ${l.name}`}
              onClick={() => setLinked((x) => x.filter((y) => y !== l))}
            />
          </span>
        )}
      </For>
      <Show when={here().apps}>
        <ByLink onLink={(l) => setLinked((x) => [...x.filter((y) => y.link !== l.link), l])} />
      </Show>
      <Show when={o.q.says}>
        <small>{o.q.says}</small>
      </Show>
    </fieldset>
  );
  return (
    <form
      class="scroll making"
      onSubmit={start}
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        e.preventDefault();
        const l = [...(e.dataTransfer?.files ?? [])];
        if (l.length && !p.onDone && (await act(bring(p.space.name, l))))
          setClips((x) => [...x, ...l.map((f) => f.name)]);
      }}
    >
      <Top
        title={p.title ?? is.title}
        logo={<Logo src={logo(p.space)} name={p.space.title} />}
        onBack={
          p.onDone
            ? undefined
            : () => (offered().length ? go(p.space.name, "~new") : go(p.space.name))
        }
      >
        <Button kind="main" submit off={making()}>
          {p.onDone ? "Send" : count() > 1 ? `Make ${count()} videos` : "Start"}
        </Button>
      </Top>
      <div class="page">
        <Field name={main.name} must>
          <textarea
            name={main.name}
            required
            rows="7"
            value={means}
            ref={(f) => queueMicrotask(() => f.focus())}
            placeholder={main.says}
          />
        </Field>
        <For each={rest}>
          {(q) =>
            q.kind === "one" ? (
              <One q={q} />
            ) : q.kind === "files" && !p.onDone ? (
              <Footage q={q} />
            ) : (
              <Field name={q.name} must={q.needed}>
                {q.kind === "date" ? (
                  <input name={q.name} type="date" />
                ) : q.kind === "short" || q.kind === "files" ? (
                  <input
                    name={q.name}
                    autocomplete="off"
                    placeholder={q.kind === "files" ? "A link to the folder" : q.says}
                    required={q.needed}
                  />
                ) : (
                  <textarea name={q.name} rows="3" placeholder={q.says} required={q.needed} />
                )}
              </Field>
            )
          }
        </For>
        <Field name="Name">
          <input
            name="~name"
            autocomplete="off"
            placeholder={p.onDone ? "What to call it" : "From the first words, if left empty"}
          />
        </Field>
        <Show when={known().length > 1 && !p.space.factors.identity}>
          <fieldset class="chips">
            <legend>Who it’s for</legend>
            <For each={known()}>
              {(i) => (
                <label class="chip">
                  <input type="radio" name="~identity" value={i.name} />
                  {i.title}
                </label>
              )}
            </For>
          </fieldset>
        </Show>
        <Show when={is.differs.length}>
          <fieldset>
            <legend>To test more than one, say what differs</legend>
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
            <Button
              kind="ghost"
              icon="plus"
              onClick={() => setDiffers((l) => [...l, { name: "", values: "" }])}
            >
              Add
            </Button>
          </fieldset>
        </Show>
      </div>
    </form>
  );
}
