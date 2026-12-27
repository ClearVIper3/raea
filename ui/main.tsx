// raea's page. Its address says where you are: #/space/project/video. The rail is always there; the rest is the workspace,
// a space, or a project.
import { render } from "@solidjs/web";
import { createMemo, createSignal, For, Loading, Match, Show, Switch } from "solid-js";
import { anything, file, set, type Space, workspace, write } from "./api.ts";
import { Ask, Icon, Logo } from "./parts.tsx";
import { Project } from "./project.tsx";
import { Search } from "./search.tsx";
import { Projects } from "./space.tsx";

const read = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
const [at, setAt] = createSignal(read());
addEventListener("hashchange", () => setAt(read()));
export const go = (...to: string[]) => {
  location.hash = `/${to.map(encodeURIComponent).join("/")}`;
};
/** A folder's name for what someone called it. */
const folder = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");
const page = (name: string, text: string) => `---\nname: ${name.trim()}\n---\n${text.trim()}\n`;
export const logo = (s: Space) => s.factors.logo && file(s.name, s.factors.logo);

function App() {
  const work = createMemo(async () => {
      anything();
      return workspace();
    }),
    [making, setMaking] = createSignal<"space" | "project" | "search" | "settings">(),
    space = () => work().spaces.find((s) => s.name === at()[0]);
  return (
    <>
      <nav aria-label="Workspace">
        <b>{work().name}</b>
        <button type="button" onClick={() => setMaking("search")}>
          <Icon name="search" />
          Search
        </button>
        <button type="button" class={{ on: !at()[0] }} onClick={() => go("")}>
          <Icon name="layers" />
          All projects
        </button>
        <hr />
        <For each={work().spaces} keyed={(s) => s.name}>
          {(s) => (
            <button type="button" class={{ on: s().name === at()[0] }} onClick={() => go(s().name)}>
              <Logo src={logo(s())} name={s().title} />
              {s().title}
            </button>
          )}
        </For>
        <button type="button" onClick={() => setMaking("space")}>
          <Icon name="plus" />
          New space
        </button>
        <span class="gap" />
        <button type="button" onClick={() => setMaking("settings")}>
          <Icon name="settings" />
          Settings
        </button>
      </nav>
      <main>
        <Switch fallback={<Projects spaces={work().spaces} jobs={work().jobs} onOpen={go} />}>
          <Match when={space() && at()[1]}>
            <Project
              space={space()!}
              name={at()[1]}
              jobs={work().jobs.filter((j) => j.space === at()[0] && j.project === at()[1])}
              video={at()[2]}
              onVideo={(id) => go(at()[0], at()[1], id)}
              onBack={() => go(at()[0])}
            />
          </Match>
          <Match when={space()}>
            <Projects
              spaces={[space()!]}
              one
              jobs={work().jobs.filter((j) => j.space === at()[0])}
              onOpen={go}
              onNew={() => setMaking("project")}
            />
          </Match>
        </Switch>
      </main>
      <Show when={making() === "search"}>
        <Search spaces={work().spaces} onOpen={go} onClose={() => setMaking()} />
      </Show>
      <Show when={making() === "settings"}>
        <Ask
          title="Settings"
          does="Save"
          onClose={() => setMaking()}
          onDo={async ({ name, agent }) => {
            await set("name", name, "workspace.md");
            if (agent) await set("agent", agent, "workspace.md");
          }}
        >
          <label>
            Workspace name
            <input name="name" required value={work().name} />
          </label>
          <Show
            when={work().agents.length}
            fallback={<p>There's no agent on this computer: install Claude Code or Codex.</p>}
          >
            <label>
              Agent
              <select name="agent">
                <For each={work().agents}>
                  {(a) => (
                    <option value={a} selected={a === work().agent}>
                      {a[0].toUpperCase() + a.slice(1)}
                    </option>
                  )}
                </For>
              </select>
            </label>
          </Show>
        </Ask>
      </Show>
      <Show when={making() === "space"}>
        <Ask
          title="New space"
          does="Make it"
          onClose={() => setMaking()}
          onDo={async ({ name, about }) => {
            await write(page(name, about), folder(name), "space.md");
            go(folder(name));
          }}
        >
          <label>
            Name
            <input name="name" required autofocus />
          </label>
          <label>
            What it's for
            <textarea name="about" rows="3" required />
          </label>
        </Ask>
      </Show>
      <Show when={making() === "project"}>
        <Ask
          title="New project"
          does="Start"
          onClose={() => setMaking()}
          onDo={async ({ name, brief }) => {
            if (space()!.projects.some((p) => p.name === folder(name)))
              throw new Error("There's a project by that name already.");
            await write(page(name, brief), space()!.name, folder(name), "brief.md");
            go(space()!.name, folder(name));
          }}
        >
          <label>
            Name
            <input name="name" required autofocus />
          </label>
          <label>
            Brief
            <textarea name="brief" rows="6" required />
          </label>
        </Ask>
      </Show>
    </>
  );
}
render(
  () => (
    <Loading>
      <App />
    </Loading>
  ),
  document.body,
);
