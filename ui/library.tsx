// What a workspace keeps: who it works for, every space's files, and what every agent here is told. And a page about one of
// them: an identity, or a space.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Identity } from "../sdk/edit/project.ts";
import {
  changed,
  face,
  file,
  folder,
  here,
  load,
  of,
  say,
  set,
  type Space,
  still,
  type Written,
  write,
} from "./api.ts";
import { Comment } from "./comment.tsx";
import { go, logo } from "./main.tsx";
import { act, Ask, Icon, IconButton, Logo, Picture, Sheet, tell, Top } from "./parts.tsx";
import { Head } from "./space.tsx";

const KINDS = { identities: "Identities", files: "Files", skills: "Skills" } as const;
type Kind = keyof typeof KINDS;
export const mark = (i: Identity) => (typeof i.logo === "string" ? file(i.logo) : undefined);
/** Writes a picture beside a page, and names it there. */
const picture = async (f: File, as: string, ...page: string[]) => {
  const name = `${as}${/\.\w+$/.exec(f.name)?.[0] ?? ".png"}`;
  await write(f, ...page.slice(0, -1), name);
  await set(as === "logo" ? "logo" : "photo", name, ...page);
};
const Page = (p: { text: string }) => <span class="sheet">{p.text}</span>;

export function Library(p: { kind?: Kind }) {
  const [making, setMaking] = createSignal<"identity" | "skill">(),
    [skill, setSkill] = createSignal<Written>(),
    [q, setQ] = createSignal(""),
    has = (s: string) => s.toLowerCase().includes(q().trim().toLowerCase()),
    pics = createMemo(async () =>
      (await load(here().spaces)).flatMap((l) => still(l, face(l)) ?? []),
    );
  const Identities = () => (
    <For
      each={here().identities.filter((i) => has(i.title))}
      keyed={(i) => i.name}
      fallback={<p class="none">Nobody yet. An identity is who the work is for.</p>}
    >
      {(i) => (
        <button type="button" onClick={() => go("~library", "identities", i().name)}>
          <span class="art">
            <Logo src={mark(i())} name={i().title} />
          </span>
          <b>{i().title}</b>
        </button>
      )}
    </For>
  );
  const Skills = () => (
    <For
      each={here().skills.filter((s) => has(`${s.title} ${s.text}`))}
      keyed={(s) => s.name}
      fallback={<p class="none">Nothing yet. A skill is something every agent here should know.</p>}
    >
      {(s) => (
        <button type="button" onClick={() => setSkill(s())}>
          <span class="art">
            <Page text={s().text} />
          </span>
          <b>{s().title}</b>
        </button>
      )}
    </For>
  );
  const Spaces = () => (
    <For each={here().spaces.filter((s) => has(s.title))} keyed={(s) => s.name}>
      {(s) => <Kept space={s()} />}
    </For>
  );
  return (
    <div class="scroll">
      <Top
        title={p.kind ? KINDS[p.kind] : "Library"}
        onBack={p.kind ? () => go("~library") : undefined}
      >
        <Show when={p.kind !== "files"}>
          <Show when={p.kind !== "skills"}>
            <button
              type="button"
              class={p.kind ? "main" : "solid"}
              onClick={() => setMaking("identity")}
            >
              <Icon name="plus" />
              New identity
            </button>
          </Show>
          <Show when={p.kind !== "identities"}>
            <button
              type="button"
              class={p.kind ? "main" : "solid"}
              onClick={() => setSkill({ name: "", title: "", text: "" })}
            >
              <Icon name="plus" />
              New skill
            </button>
          </Show>
        </Show>
      </Top>
      <div class="page">
        <label class="search">
          <Icon name="search" />
          <input
            aria-label="Search the library"
            placeholder={p.kind ? `Search ${KINDS[p.kind].toLowerCase()}` : "Search the library"}
            autocomplete="off"
            onInput={(e) => setQ(e.currentTarget.value)}
          />
        </label>
        <Show
          when={p.kind || q().trim()}
          fallback={
            <div class="cards kinds">
              <button type="button" onClick={() => go("~library", "identities")}>
                <span class="art logos">
                  <For each={here().identities.slice(0, 8)} fallback={<Icon name="user" />}>
                    {(i) => <Logo src={mark(i)} name={i.title} />}
                  </For>
                </span>
                <b>
                  Identities <small>{here().identities.length}</small>
                </b>
              </button>
              <button type="button" onClick={() => go("~library", "files")}>
                <span class="art row">
                  <For each={pics().slice(0, 4)} fallback={<Icon name="file" />}>
                    {(s) => <img src={s} alt="" />}
                  </For>
                </span>
                <b>Files</b>
              </button>
              <button type="button" onClick={() => go("~library", "skills")}>
                <span class="art">
                  <Show when={here().skills[0]} fallback={<Icon name="file" />}>
                    <Page text={here().skills[0].text} />
                  </Show>
                </span>
                <b>
                  Skills <small>{here().skills.length}</small>
                </b>
              </button>
            </div>
          }
        >
          <div class="cards">
            <Show when={!p.kind || p.kind === "identities"}>
              <Show when={p.kind || here().identities.some((i) => has(i.title))}>
                <Identities />
              </Show>
            </Show>
            <Show when={!p.kind || p.kind === "skills"}>
              <Show when={p.kind || here().skills.some((s) => has(`${s.title} ${s.text}`))}>
                <Skills />
              </Show>
            </Show>
            <Show when={!p.kind || p.kind === "files"}>
              <Spaces />
            </Show>
          </div>
        </Show>
      </div>
      <Show when={making() === "identity"}>
        <NewIdentity onClose={() => setMaking()} />
      </Show>
      <Show when={skill()} keyed>
        {(s) => (
          <Sheet name={s.title || "New skill"} class="wide" onClose={() => setSkill()}>
            <form
              class="ask skill"
              onSubmit={async (e) => {
                e.preventDefault();
                const { title, text } = Object.fromEntries(
                    new FormData(e.currentTarget as HTMLFormElement),
                  ) as Record<string, string>,
                  name = s.name || folder(title);
                if (!s.name && here().skills.some((x) => x.name === name))
                  return tell("There’s a skill by that name already.", { wrong: true });
                if (
                  await act(
                    write(
                      `---\nname: ${title.trim()}\n---\n${text.trim()}\n`,
                      "skills",
                      `${name}.md`,
                    ),
                    "Saved",
                  )
                )
                  setSkill();
              }}
            >
              <input name="title" required aria-label="Name" placeholder="Name" value={s.title} />
              <textarea
                name="text"
                required
                rows="12"
                aria-label="What raea should know"
                placeholder="What raea should know, in your words"
              >
                {s.text}
              </textarea>
              <button type="submit" class="main">
                Save
              </button>
            </form>
          </Sheet>
        )}
      </Show>
    </div>
  );
}
/** A space's files, by what's in them. */
function Kept(p: { space: Space }) {
  const clips = createMemo(async () => (await of(p.space.name, "find")).sources);
  return (
    <button type="button" onClick={() => go(p.space.name, "~assets")}>
      <span class="art row">
        <For
          each={clips()
            .filter((c) => c.file)
            .slice(0, 4)}
          fallback={<Icon name="folder" />}
        >
          {(c) => <img src={`${file(p.space.name, c.file!)}?still=1`} alt="" />}
        </For>
      </span>
      <b>
        <Logo src={logo(p.space)} name={p.space.title} />
        {p.space.title} <small>{clips().length}</small>
      </b>
    </button>
  );
}
export const NewIdentity = (p: { onClose: () => void }) => (
  <Ask
    title="New identity"
    does="Save"
    onClose={p.onClose}
    onDo={async ({ name, about }, { picture: f }) => {
      const at = folder(name);
      if (here().identities.some((i) => i.name === at))
        throw new Error("There’s an identity by that name already.");
      await write(
        `---\nname: ${name.trim()}\n---\n${about.trim()}\n`,
        "identities",
        at,
        "identity.md",
      );
      if (f?.size) await picture(f, "logo", "identities", at, "identity.md");
      go("~library", "identities", at);
    }}
  >
    <div class="named">
      <Picture name="Logo" />
      <input
        name="name"
        autofocus
        required
        aria-label="Name"
        placeholder="Name"
        autocomplete="off"
      />
    </div>
    <textarea
      name="about"
      rows="3"
      aria-label="What they do"
      placeholder="What they do, in a sentence"
    />
  </Ask>
);

/** Who an identity or a space is: its logo, its colours, what raea should know of it, and its work. */
export function About(p: { space?: Space; identity?: Identity }) {
  const at = () =>
      p.space ? [p.space.name, "space.md"] : ["identities", p.identity!.name, "identity.md"],
    is = () =>
      p.space
        ? { title: p.space.title, text: p.space.text, logo: logo(p.space) }
        : { title: p.identity!.title, text: p.identity!.about, logo: mark(p.identity!) },
    // what's told of it is a list under what it is, in the same page that agents read
    lines = () => is().text.split("\n"),
    facts = () => lines().flatMap((l) => (l.startsWith("- ") ? l.slice(2) : [])),
    rest = () =>
      lines()
        .filter((l) => !l.startsWith("- "))
        .join("\n")
        .trim(),
    keep = (text: string, l: string[]) =>
      act(say([text, l.map((f) => `- ${f}`).join("\n")].filter(Boolean).join("\n\n"), ...at())),
    colours = () => {
      const c = p.identity?.colors ?? p.identity?.colours ?? [];
      return [c].flat();
    },
    paint = (l: string[]) =>
      act(set("colors", l.length ? `[${l.join(", ")}]` : undefined, ...at())),
    work = createMemo(async () => {
      // read before anything's waited for: after that, it's as it was on the page before
      const { space, identity } = p;
      return (await load(space ? [space] : here().spaces)).filter(
        (l) =>
          still(l, face(l)) &&
          (space || (l.project.factors.identity ?? l.space.factors.identity) === identity!.name),
      );
    });
  return (
    <div class="scroll">
      <Top
        title={p.space ? "Space" : "Identity"}
        onBack={() => (p.space ? go(p.space.name) : go("~library", "identities"))}
      />
      <div class="page about">
        <header>
          <Picture
            name="Change the logo"
            src={is().logo}
            onPick={(f) => void act(picture(f, "logo", ...at()))}
          >
            {is().title[0]?.toUpperCase()}
          </Picture>
          <div>
            <input
              class="title"
              aria-label="Name"
              value={is().title}
              onChange={(e) =>
                e.currentTarget.value.trim() &&
                void act(set("name", e.currentTarget.value, ...at()))
              }
            />
            <textarea
              aria-label="What it’s about"
              placeholder="What they do, in a sentence"
              rows="2"
              value={rest()}
              onChange={(e) => void keep(e.currentTarget.value.trim(), facts())}
            />
            <Show when={p.identity}>
              <fieldset class="colours" aria-label="Colours">
                <For each={colours()}>
                  {(c, i) => (
                    <label style={{ background: c }} data-tip={c}>
                      <input
                        type="color"
                        aria-label={`Colour ${c}`}
                        value={c}
                        onChange={(e) => {
                          const to = e.currentTarget.value;
                          void paint(colours().map((x, k) => (k === i() ? to : x)));
                        }}
                      />
                    </label>
                  )}
                </For>
                <button
                  type="button"
                  aria-label="Add a colour"
                  data-tip="Add a colour"
                  onClick={() => void paint([...colours(), "#888888"])}
                >
                  <Icon name="plus" />
                </button>
              </fieldset>
            </Show>
          </div>
        </header>
        <section>
          <h2>What raea should know about {is().title}</h2>
          <form
            class="field"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget as HTMLFormElement,
                text = `${new FormData(form).get("fact")}`.trim();
              if (text && (await keep(rest(), [text, ...facts()]))) form.reset();
            }}
          >
            <input
              name="fact"
              autocomplete="off"
              aria-label="Tell it something"
              placeholder="Tell it something"
            />
            <button type="submit" class="go" aria-label="Add">
              <Icon name="send" />
            </button>
          </form>
          <ul class="facts">
            <For each={facts()}>
              {(f) => (
                <li>
                  <span>{f}</span>
                  <IconButton
                    icon="close"
                    name="Forget this"
                    onClick={() =>
                      void keep(
                        rest(),
                        facts().filter((x) => x !== f),
                      )
                    }
                  />
                </li>
              )}
            </For>
          </ul>
        </section>
        <Show when={work().length}>
          <section>
            <h2>Work</h2>
            <div class="works">
              <For each={work()} keyed={(l) => l.id}>
                {(l) => (
                  <button type="button" onClick={() => go(l().space.name, l().project.name)}>
                    <img src={still(l(), face(l()))} alt="" />
                    <b>{l().project.title}</b>
                  </button>
                )}
              </For>
            </div>
          </section>
        </Show>
      </div>
    </div>
  );
}

/** What people asked for in a space and what was done about it, which every new project there starts from. */
export function Learning(p: { space: Space }) {
  const all = createMemo(async () => {
    changed(p.space.name);
    const { examples } = await of(p.space.name, "brief");
    return [...examples].sort((a, b) => b.times - a.times || b.id - a.id);
  });
  const pic = (e: { id: number; project: string; pictures: string[] }, w: "before" | "after") =>
    e.pictures.some((f) => f.endsWith(`-${w}.jpg`)) &&
    file(
      p.space.name,
      ...(e.project === p.space.name ? [] : [e.project]),
      "notes",
      `${e.id}-${w}.jpg`,
    );
  return (
    <div class="scroll">
      <Head space={p.space} tab="~learning" />
      <div class="page learned">
        <For
          each={all()}
          keyed={(e) => e.id}
          fallback={
            <p class="none">
              Nothing yet. Every comment that’s answered is kept here, and new projects start from
              it.
            </p>
          }
        >
          {(e) => (
            <article>
              <span class="shots">
                <For each={["before", "after"] as const}>
                  {(w) => (
                    <Show when={pic(e(), w)}>
                      <figure>
                        <img src={pic(e(), w) || ""} alt="" />
                        <figcaption>{w === "before" ? "Before" : "After"}</figcaption>
                      </figure>
                    </Show>
                  )}
                </For>
              </span>
              <div>
                <Comment who={e().who} text={e().text} />
                <p>{e().did.at(-1)}</p>
                <small>
                  {[
                    p.space.projects.find((x) => x.name === e().project)?.title,
                    e().times > 1 && `Said ${e().times} times`,
                    e().approved && "Then approved",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
            </article>
          )}
        </For>
      </div>
    </div>
  );
}
