// What a workspace keeps: who it works for, every space's files, and what every agent here is told. And a page about one of
// them: an identity, or a space.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Identity } from "../sdk/edit/project.ts";
import {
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
  whose,
  type Written,
  write,
} from "./api.ts";
import { Findings, forWhom, Kit, Looking, More, NewIdentity } from "./identity.tsx";
import { go, logo } from "./main.tsx";
import {
  None,
  act,
  Button,
  choices,
  Find,
  Icon,
  IconButton,
  Logo,
  Part,
  Picture,
  Say,
  Sheet,
  tell,
  Top,
  Row,
} from "./parts.tsx";

const KINDS = { identities: "Identities", files: "Files", skills: "Skills" } as const;
type Kind = keyof typeof KINDS;
/** The identities there are, less those put away. */
export const known = () => here().identities.filter((i) => !i.archived);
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
      each={known().filter((i) => has(i.title))}
      keyed={(i) => i.name}
      fallback={
        <None>
          {q().trim()
            ? `Nobody found for “${q().trim()}”.`
            : "Nobody yet. An identity is who the work is for: their logo, colours, voice and what they sell."}
        </None>
      }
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
      fallback={
        <None>
          {q().trim()
            ? `Nothing found for “${q().trim()}”.`
            : "Nothing yet. A skill is something every agent here should know, in your words."}
        </None>
      }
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
    <For
      each={here().spaces.filter((s) => has(s.title))}
      keyed={(s) => s.name}
      fallback={
        <Show when={p.kind}>
          <None>
            {q().trim()
              ? `Nothing found for “${q().trim()}”.`
              : "Nothing yet. Each space keeps its own files, and they’re all here."}
          </None>
        </Show>
      }
    >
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
            <Button
              kind={p.kind ? "main" : "solid"}
              icon="plus"
              onClick={() => setMaking("identity")}
            >
              New identity
            </Button>
          </Show>
          <Show when={p.kind !== "identities"}>
            <Button
              kind={p.kind ? "main" : "solid"}
              icon="plus"
              onClick={() => setSkill({ name: "", title: "", text: "" })}
            >
              New skill
            </Button>
          </Show>
        </Show>
      </Top>
      <div class="page">
        <Find
          name="Search the library"
          placeholder={p.kind && `Search ${KINDS[p.kind].toLowerCase()}`}
          onText={setQ}
        />
        <Show
          when={p.kind || q().trim()}
          fallback={
            <div class="cards kinds">
              <button type="button" onClick={() => go("~library", "identities")}>
                <span class="art logos">
                  <For each={known().slice(0, 8)} fallback={<Icon name="user" />}>
                    {(i) => <Logo src={mark(i)} name={i.title} />}
                  </For>
                </span>
                <b>
                  Identities <small>{known().length}</small>
                </b>
              </button>
              <button type="button" onClick={() => go("~library", "files")}>
                <span class="art strip">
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
              <Show when={p.kind || known().some((i) => has(i.title))}>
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
              <Button kind="main" submit>
                Save
              </Button>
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
      <span class="art strip">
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
/** The identities a space is for, to add to and take from. */
function Whom(p: { space: Space }) {
  const [making, setMaking] = createSignal(false),
    is = () => whose(p.space),
    put = (l: string[]) => act(set("identity", forWhom(l), p.space.name, "space.md"));
  return (
    <Part title="Who it’s for">
      <div class="rows">
        <For
          each={known().filter((i) => is().includes(i.name))}
          keyed={(i) => i.name}
          fallback={
            <Row title="Nobody yet" says="An identity gives raea their logo, colours and voice" />
          }
        >
          {(i) => (
            <Row
              lead={<Logo src={mark(i())} name={i().title} />}
              title={i().title}
              opens={`Open ${i().title}`}
              onOpen={() => go("~library", "identities", i().name)}
            >
              <IconButton
                icon="close"
                name={`Take ${i().title} out`}
                onClick={() => void put(is().filter((x) => x !== i().name))}
              />
            </Row>
          )}
        </For>
      </div>
      <Button
        icon="plus"
        onClick={(e) =>
          choices(e, [
            known()
              .filter((i) => !is().includes(i.name))
              .map((i) => ({
                name: i.title,
                logo: { src: mark(i), name: i.title },
                run: () => void put([...is(), i.name]),
              })),
            [{ name: "Somebody new", icon: "plus", run: () => setMaking(true) }],
          ])
        }
      >
        Add an identity
      </Button>
      <Show when={making()}>
        <NewIdentity onClose={() => setMaking(false)} onMade={(n) => put([...is(), n])} />
      </Show>
    </Part>
  );
}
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
          (space ||
            (l.project.factors.identity ? [l.project.factors.identity] : whose(l.space)).includes(
              identity!.name,
            )),
      );
    });
  return (
    <div class="scroll">
      <Top
        title={p.space ? "Space" : "Identity"}
        onBack={() => (p.space ? go(p.space.name) : go("~library", "identities"))}
      >
        <Show when={p.identity}>{(i) => <More identity={i()} />}</Show>
      </Top>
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
        <Show when={p.identity}>{(i) => <Looking identity={i()} />}</Show>
        <Show when={p.space}>{(s) => <Whom space={s()} />}</Show>
        <Part title={`What raea should know about ${is().title}`}>
          <Say
            name="Tell it something"
            does="Add"
            icon="plus"
            onSay={(text) => keep(rest(), [text, ...facts()])}
          />
          <Show when={facts().length}>
            <div class="rows">
              <For each={facts()}>
                {(f) => (
                  <Row title={f}>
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
                  </Row>
                )}
              </For>
            </div>
          </Show>
        </Part>
        <Show when={work().length}>
          <Part title="Work">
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
          </Part>
        </Show>
        <Show when={p.identity}>
          {(i) => (
            <>
              <Findings identity={i()} />
              <Kit identity={i()} />
            </>
          )}
        </Show>
      </div>
    </div>
  );
}
