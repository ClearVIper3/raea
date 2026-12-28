// A new project: which of the things that are made here, and that one's own form. What to make is the big question, and
// everything that can be left out says what happens then.
import { createSignal, For, Show } from "solid-js";
import type { Product, Question } from "../sdk/edit/steps.ts";
import { ask, type Behind, folder, here, set, type Space, write } from "./api.ts";
import { many } from "./arrange.ts";
import { bring } from "./files.tsx";
import { ByLink, bytes } from "./share.tsx";
import { cover, hue } from "./flow.tsx";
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
const ANYTHING: Omit<Product, "name"> = {
  title: "New project",
  text: "",
  group: "",
  makes: "",
  path: [],
  differs: ["opening"],
  form: [
    {
      name: "What should raea make?",
      kind: "long",
      of: [],
      needed: true,
      says: "Who it’s for, what it should say, and how it should feel",
    },
    { name: "Footage", kind: "files", of: [], needed: false },
    { name: "Size", kind: "one", of: ["9:16", "4:5", "1:1", "16:9"], needed: false },
    { name: "Due", kind: "date", of: [], needed: false },
  ],
};
/** A shape, as the size it's made in. */
const SIZES: Record<string, string> = {
  "9:16": "1080x1920",
  "4:5": "1080x1350",
  "1:1": "1080x1080",
  "16:9": "1920x1080",
};
const offered = () => inOrder(here().products.filter((x) => !x.archived));

export function New(p: { space: Space; product?: string }) {
  const product = () => offered().find((x) => x.name === p.product);
  return (
    <Show
      when={product() || !offered().length || p.product === "~other"}
      fallback={<Choose space={p.space} />}
    >
      <Fill space={p.space} product={product()} />
    </Show>
  );
}
function Choose(p: { space: Space }) {
  return (
    <div class="scroll choosing">
      <Top
        title="New project"
        logo={<Logo src={logo(p.space)} name={p.space.title} />}
        onBack={() => go(p.space.name)}
      />
      <div class="page">
        <h1>What should raea make?</h1>
        <div class="cards">
          <For each={offered()}>
            {(x) => (
              <button
                type="button"
                style={{ "--hue": hue(x) }}
                onClick={() => go(p.space.name, "~new", x.name)}
              >
                <span class="art">
                  <Show when={cover(x)} fallback={<Icon name="clapper" />}>
                    {(src) => <img src={src()} alt="" />}
                  </Show>
                </span>
                <b>{x.title}</b>
                <small>{x.makes}</small>
              </button>
            )}
          </For>
          <button type="button" onClick={() => go(p.space.name, "~new", "~other")}>
            <span class="art">
              <Icon name="start" />
            </span>
            <b>Something else</b>
            <small>Describe it, and raea makes it</small>
          </button>
        </div>
      </div>
    </div>
  );
}
function Fill(p: { space: Space; product?: Product }) {
  const is = p.product ?? ANYTHING,
    [main, ...rest] = is.form.length ? is.form : ANYTHING.form,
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
    count = () => all().reduce((n, d) => n * d.values.length, 1),
    /** what a question's answer is called on the matrix, where it can be one */
    factor = (q: Question) => q.name.toLowerCase().replace(/[^\w -]/g, "");
  const start = async (e: SubmitEvent) => {
    e.preventDefault();
    const said = {
        ...given(),
        ...(Object.fromEntries(
          [...new FormData(e.currentTarget as HTMLFormElement)].map(([k, v]) => [k, `${v}`.trim()]),
        ) as Record<string, string>),
      },
      brief = said[main.name],
      lacks = rest.find(
        (q) =>
          q.needed &&
          (q.kind === "files" ? !clips().length && !linked().length : !said[q.name]?.trim()),
      );
    if (lacks) return tell(`It needs an answer first: ${lacks.name}`, { wrong: true });
    const title =
      said["~name"] ||
      brief
        .split(/\s+/)
        .slice(0, 4)
        .join(" ")
        .replace(/[.,:]+$/, "");
    let name = folder(title) || "project";
    const taken = (n: string) => p.space.projects.some((x) => x.name === n);
    if (said["~name"] && taken(name))
      return tell("There’s a project by that name already.", { wrong: true });
    for (let i = 2, first = name; taken(name); i++) name = `${first}-${i}`;
    const head = [`name: ${title}`],
      body = [brief];
    if (p.product) head.push(`product: ${p.product.name}`);
    if (said["~identity"]) head.push(`identity: ${said["~identity"]}`);
    for (const q of rest) {
      const a = said[q.name];
      if (!a || q.kind === "files") continue;
      if (q.kind === "date" && /^due/i.test(q.name)) head.push(`due: ${a}`);
      else if (SIZES[a]) head.push(`size: ${SIZES[a]}`);
      else if (q.kind === "one") head.push(`${factor(q)}: ${a}`);
      else body.push(`${q.name.replace(/[?:]$/, "")}: ${a}`);
    }
    for (const d of all())
      head.push(`${d.name}: ${d.values.length > 1 ? `[${d.values.join(", ")}]` : d.values[0]}`);
    head.push(`by: ${here().person}`);
    const use = [...clips(), ...linked().flatMap((l) => l.files)];
    if (use.length) body.push(`Use this: ${use.join(", ")}.`);
    setMaking(true);
    const watch = rest.find((q) => q.kind === "accounts"),
      ok = await act(
        (async () => {
          if (watch && said[watch.name]) await look(said[watch.name]);
          await write(
            `---\n${head.join("\n")}\n---\n${body.join("\n\n")}\n`,
            p.space.name,
            name,
            "brief.md",
          );
        })(),
      );
    // it's read, and brought here first, before anything is made of it
    if (ok && linked().length)
      await act(ask(p.space.name, "add", { args: linked().map((l) => l.link) }));
    if (ok && here().agent) await act(ask(p.space.name, "work", { project: name }));
    if (ok) go(p.space.name, name);
    else setMaking(false);
  };
  /** The space watches them from now on, so what's found about them is there for the next one too. */
  const look = async (text: string) => {
    const links = text
        .split(/[\s,]+/)
        .filter((s) => s.includes("."))
        .map((s) => (/^https?:/.test(s) ? s : `https://${s}`)),
      had = p.space.lists.watch ?? [];
    await set(
      "watch",
      `[${[...new Set([...had, ...links])].join(", ")}]`,
      p.space.name,
      "space.md",
    );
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
        if (l.length && (await act(bring(p.space.name, l))))
          setClips((x) => [...x, ...l.map((f) => f.name)]);
      }}
    >
      <Top
        title={is.title}
        logo={<Logo src={logo(p.space)} name={p.space.title} />}
        onBack={() => (offered().length ? go(p.space.name, "~new") : go(p.space.name))}
      >
        <Button kind="main" submit off={making()}>
          {count() > 1 ? `Make ${count()} videos` : "Start"}
        </Button>
      </Top>
      <div class="page">
        <label>
          <h1>{main.name}</h1>
          <textarea
            name={main.name}
            required
            rows="7"
            value={means}
            ref={(f) => queueMicrotask(() => f.focus())}
            placeholder={main.says}
          />
        </label>
        <For each={rest}>
          {(q) =>
            q.kind === "one" ? (
              <One q={q} />
            ) : q.kind === "files" ? (
              <Footage q={q} />
            ) : (
              <Field name={q.name}>
                {q.kind === "date" ? (
                  <input name={q.name} type="date" />
                ) : q.kind === "short" ? (
                  <input
                    name={q.name}
                    autocomplete="off"
                    placeholder={q.says}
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
            placeholder="From the first words, if left empty"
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
