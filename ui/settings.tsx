// You first, then the workspace: each line says how things stand, and opens where it is to be changed.
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import { file, folder, here, set, write } from "./api.ts";
import { act, Face, Icon, type IconName, Logo, person, Picture, Top, yes } from "./parts.tsx";

/* what the page looks like is kept in the browser: as the computer has it, until it's chosen here */
const root = document.documentElement;
const wear = (look: string | null) => {
  root.style.colorScheme = look ?? "";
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
export function Settings() {
  const [dark, setDark] = createSignal(
    (localStorage.getItem("look") ?? "") === "dark" ||
      (!localStorage.getItem("look") && matchMedia("(prefers-color-scheme: dark)").matches),
  );
  const others = () => here().people.filter((x) => ![x.name, x.title].includes(here().person));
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
            {(x) => <Who who={x().name} />}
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
        <Line
          icon="start"
          name="AI"
          says={
            here().agent ? `Works with ${BIG(here().agent)}` : "Not signed in, so nothing can start"
          }
        >
          <Show
            when={here().agents.length}
            fallback={<p>There’s no agent on this computer: install Claude Code or Codex.</p>}
          >
            <div class="chips">
              <For each={here().agents}>
                {(a) => (
                  <button
                    type="button"
                    class="chip"
                    aria-pressed={yes(a === here().agent)}
                    onClick={() => void act(set("agent", a, "workspace.md"))}
                  >
                    {BIG(a)}
                  </button>
                )}
              </For>
            </div>
            <p>Everyone in the workspace works with the same sign-in.</p>
          </Show>
        </Line>
      </div>
    </div>
  );
}
