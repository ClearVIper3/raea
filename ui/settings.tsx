// You first, then the workspace: each line says how things stand, and opens where it is to be changed.
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { file, folder, here, set, setUnsigned, signIn, unsigned, write } from "./api.ts";
import {
  act,
  Face,
  Icon,
  IconButton,
  type IconName,
  Logo,
  person,
  Picture,
  Top,
  yes,
} from "./parts.tsx";

/* what the page looks like is kept in the browser: as the computer has it, until it's chosen here */
const root = document.documentElement;
const wear = (look: string | null) => {
  root.style.colorScheme = `only ${look ?? "light dark"}`;
};
wear(localStorage.getItem("look"));
const BIG = (s: string) => s[0].toUpperCase() + s.slice(1);

const Line = (p: {
  icon?: IconName;
  face?: JSX.Element;
  name: string;
  says: string;
  children: JSX.Element;
}) => (
  <details name="settings">
    <summary>
      <span class="round">
        <Show when={p.icon} fallback={p.face}>
          <Icon name={p.icon!} />
        </Show>
      </span>
      <span>
        <b>{p.name}</b>
        <small>{p.says}</small>
      </span>
      <Icon name="chevron" />
    </summary>
    <div>{p.children}</div>
  </details>
);
/** Someone's photo and name, which everything they say here goes by. */
const Who = (p: { who: string }) => {
  const at = () => [
    "people",
    `${here().people.find((x) => [x.name, x.title].includes(p.who))?.name ?? folder(p.who)}.md`,
  ];
  return (
    <div class="named">
      <Picture
        name="Change photo"
        class="round"
        src={person(p.who).photo}
        onPick={(f) =>
          void act(
            (async () => {
              const [, page] = at(),
                name = page.replace(/\.md$/, /\.\w+$/.exec(f.name)?.[0] ?? ".jpg");
              await write(f, "people", name);
              await set("photo", name, ...at());
            })(),
          )
        }
      >
        <Icon name="user" />
      </Picture>
      <input
        aria-label="Name"
        value={person(p.who).name}
        onChange={(e) =>
          e.currentTarget.value.trim() && void act(set("name", e.currentTarget.value, ...at()))
        }
      />
    </div>
  );
};
const dollars = (n: number) => `$${n.toFixed(n && n < 1 ? 2 : 0)}`;
/** Which agents there are to work with, each on the sign-in everyone here shares. */
function Ai() {
  const [open, setOpen] = createSignal<{ agent: string; link: string; code?: string }>(),
    signed = () => Object.keys(here().accounts),
    begin = (agent: string) =>
      act(
        (async () => {
          setUnsigned();
          setOpen({ agent, ...(await signIn(agent)) });
        })(),
      );
  return (
    <Line
      icon="start"
      name="AI"
      says={
        signed().length
          ? `Works with ${BIG(signed().includes(here().agent) ? here().agent : signed()[0])}`
          : "Not signed in, so nothing can start"
      }
    >
      <For
        each={here().agents}
        fallback={<p>There’s no agent on this computer: install Claude Code or Codex.</p>}
      >
        {(a) => (
          <div class="row agent">
            <span>
              <b>{BIG(a)}</b>
              <small>
                {a in here().accounts ? here().accounts[a] || "Signed in" : "Not signed in"}
              </small>
            </span>
            <Show
              when={a in here().accounts}
              fallback={
                <button type="button" class="solid" onClick={() => void begin(a)}>
                  Sign in
                </button>
              }
            >
              <Show when={signed().length > 1}>
                <button
                  type="button"
                  class="chip"
                  aria-pressed={yes(a === here().agent)}
                  onClick={() => void act(set("agent", a, "workspace.md"))}
                >
                  {a === here().agent ? "In use" : "Use"}
                </button>
              </Show>
            </Show>
            <Show when={!(a in here().accounts) && open()?.agent === a && open()}>
              {(o) => (
                <form
                  class="signin"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = `${new FormData(e.currentTarget as HTMLFormElement).get("code")}`;
                    void act(signIn(a, code), "Signing in");
                  }}
                >
                  <a class="solid" href={o().link} target="_blank" rel="noreferrer">
                    Open {BIG(a)}’s page
                    <Icon name="arrow" />
                  </a>
                  <Show
                    when={o().code}
                    fallback={
                      <span class="field">
                        <input
                          name="code"
                          required
                          autocomplete="off"
                          aria-label="The code it shows"
                          placeholder="Then paste the code it shows"
                        />
                        <button type="submit" class="go" aria-label="Sign in">
                          <Icon name="check" />
                        </button>
                      </span>
                    }
                  >
                    <p>
                      Then type <code>{o().code}</code> there.
                    </p>
                  </Show>
                </form>
              )}
            </Show>
            <Show when={unsigned()?.signin === a && !(a in here().accounts) && unsigned()}>
              {(u) => <p role="alert">{u().wrong}</p>}
            </Show>
          </div>
        )}
      </For>
      <Show when={signed().length}>
        <p>Everyone in the workspace works with the same sign-in.</p>
      </Show>
    </Line>
  );
}
export function Settings() {
  const total = () => Object.values(here().spent).reduce((a, b) => a + b, 0),
    waiting = () => here().jobs.filter((j) => j.state === "waiting").length;
  const [dark, setDark] = createSignal(
    (localStorage.getItem("look") ?? "") === "dark" ||
      (!localStorage.getItem("look") && matchMedia("(prefers-color-scheme: dark)").matches),
  );
  const others = () =>
    here().people.filter((x) => !x.archived && ![x.name, x.title].includes(here().person));
  return (
    <div class="scroll">
      <Top title="Settings" />
      <div class="page settings">
        <Line
          face={<Face who={here().person} />}
          name={person(here().person).name}
          says="Your photo and your name"
        >
          <Who who={here().person} />
        </Line>
        <label class="line">
          <span class="round">
            <Icon name={dark() ? "moon" : "sun"} />
          </span>
          <b>Dark mode</b>
          <input
            type="checkbox"
            role="switch"
            checked={dark()}
            onChange={(e) => {
              const look = e.currentTarget.checked ? "dark" : "light";
              setDark(look === "dark");
              localStorage.setItem("look", look);
              wear(look);
            }}
          />
        </label>
        <h2>
          <Logo src={here().logo && file(here().logo!)} name={here().name} />
          {here().name}
        </h2>
        <Line icon="layers" name="Workspace" says={here().name}>
          <div class="named">
            <Picture
              name="Change the logo"
              src={here().logo && file(here().logo!)}
              onPick={(f) =>
                void act(
                  (async () => {
                    const name = `logo${/\.\w+$/.exec(f.name)?.[0] ?? ".png"}`;
                    await write(f, name);
                    await set("logo", name, "workspace.md");
                  })(),
                )
              }
            />
            <input
              aria-label="Workspace name"
              value={here().name}
              onChange={(e) =>
                e.currentTarget.value.trim() &&
                void act(set("name", e.currentTarget.value, "workspace.md"))
              }
            />
          </div>
        </Line>
        <Line
          icon="user"
          name="People"
          says={[here().person, ...others().map((x) => x.name)]
            .map((w) => person(w).name)
            .join(", ")}
        >
          <For each={others()} keyed={(x) => x.name}>
            {(x) => (
              <div class="row">
                <Who who={x().name} />
                <IconButton
                  icon="close"
                  name={`Remove ${x().title}`}
                  onClick={() => {
                    const { name, title } = x(),
                      away = (is: boolean) =>
                        set("archived", is ? "yes" : undefined, "people", `${name}.md`);
                    void act(away(true), `${title} was removed`, () => void act(away(false)));
                  }}
                />
              </div>
            )}
          </For>
          <form
            class="field"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget as HTMLFormElement,
                name = `${new FormData(form).get("name")}`.trim();
              if (name && (await act(set("name", name, "people", `${folder(name)}.md`))))
                form.reset();
            }}
          >
            <input
              name="name"
              autocomplete="off"
              aria-label="Add someone"
              placeholder="Add someone by name"
            />
            <button type="submit" class="go" aria-label="Add">
              <Icon name="plus" />
            </button>
          </form>
        </Line>
        <Ai />
        <Line
          icon="money"
          name="Spending"
          says={`${dollars(total())} this month${here().limit ? `. Stops at $${here().limit}.` : ", with no limit"}`}
        >
          <label class="stop">
            Stop everything each month at
            <span>
              $
              <input
                inputmode="numeric"
                placeholder="No limit"
                value={here().limit ?? ""}
                onChange={(e) =>
                  void act(
                    set("limit", e.currentTarget.value.replace(/[^\d.]/g, ""), "workspace.md"),
                  )
                }
              />
            </span>
          </label>
          <ul class="spent">
            <For each={Object.entries(here().spent).sort((a, b) => b[1] - a[1])}>
              {([who, usd]) => (
                <li>
                  <span>{here().identities.find((i) => i.name === who)?.title ?? who}</span>
                  {dollars(usd)}
                </li>
              )}
            </For>
          </ul>
          <p>
            {here().lookups
              ? "Looking up brands, posts and ads costs a few cents each time. Claude and Codex are on their own subscriptions."
              : "Nothing here costs anything yet. With a Monid key, raea can also look up brands, posts and ads."}
          </p>
        </Line>
        <Line
          icon={here().paused ? "pause" : "play"}
          name="Work"
          says={here().paused ? "Paused. Nothing new starts." : "Running"}
        >
          <label class="stop">
            Start new work
            <input
              type="checkbox"
              role="switch"
              checked={!here().paused}
              onChange={(e) =>
                void act(set("paused", e.currentTarget.checked ? undefined : "yes", "workspace.md"))
              }
            />
          </label>
          <Show when={waiting()}>
            <p>{waiting() === 1 ? "One thing is" : `${waiting()} things are`} waiting to start.</p>
          </Show>
        </Line>
      </div>
    </div>
  );
}
