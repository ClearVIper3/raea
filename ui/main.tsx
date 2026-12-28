// raea's page. Its address says where you are: #/space/project/video, or a page of the space's or the workspace's own, whose
// name begins with ~. The rail is always there.
import { render } from "@solidjs/web";
import { createMemo, createSignal, For, Loading, Match, Show, Switch } from "solid-js";
import {
  anything,
  call,
  called,
  file,
  folder,
  here,
  hold,
  newWorkspace,
  type Space,
  set,
  workspace,
  write,
} from "./api.ts";
import { Workflow } from "./flow.tsx";
import { Files } from "./files.tsx";
import { Learning } from "./learning.tsx";
import { About, Library } from "./library.tsx";
import { Fill, New } from "./new.tsx";
import {
  Ask,
  Button,
  choices,
  Icon,
  IconButton,
  type IconName,
  Logo,
  None,
  Picture,
  Said,
  Tips,
} from "./parts.tsx";
import { Project } from "./project.tsx";
import { Search } from "./search.tsx";
import { Settings } from "./settings.tsx";
import { Projects, Waits } from "./space.tsx";

const read = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
const [at, setAt] = createSignal(read());
addEventListener("hashchange", () => setAt(read()));
export const go = (...to: string[]) => {
  location.hash = `/${to.map(encodeURIComponent).join("/")}`;
};
/** A space's own logo, or the one of who it's for. */
export const logo = (s: Space) => {
  if (s.factors.logo) return file(s.name, s.factors.logo);
  const whose = here().identities.find((i) => i.name === s.factors.identity)?.logo;
  return typeof whose === "string" ? file(whose) : undefined;
};

function Rail(p: { onFind: () => void; onSpace: () => void; onWorkspace: () => void }) {
  const inside = () => !!at()[1] && !at()[1].startsWith("~") && !at()[0].startsWith("~"),
    [wide, setWide] = createSignal<boolean>(),
    // folded inside a project, which wants the room, until it's opened there
    open = () => wide() ?? !inside(),
    Line = (l: { name: string; icon: IconName; on?: boolean; go: () => void }) => (
      <button
        type="button"
        aria-label={l.name}
        aria-current={l.on ? "page" : undefined}
        data-tip={open() ? undefined : l.name}
        onClick={() => l.go()}
      >
        <span>
          <Icon name={l.icon} />
        </span>
        <b>{l.name}</b>
      </button>
    );
  return (
    <nav class={["rail", { open: open() }]} aria-label="Workspace">
      <header>
        <button
          type="button"
          class="workspace"
          aria-label={`Workspace: ${here().name}`}
          onClick={(e) =>
            choices(e, [
              here().workspaces.map((w) => ({
                name: w.name,
                logo: { src: w.logo, name: w.name },
                hint: w.here ? "✓" : undefined,
                run: () => {
                  if (!w.here) location.href = w.at;
                },
              })),
              [
                here().workspaces.length > 0 && {
                  name: "New workspace",
                  icon: "plus",
                  run: p.onWorkspace,
                },
              ],
            ])
          }
        >
          <Logo src={here().logo && file(here().logo!)} name={here().name} />
          <b>{here().name}</b>
          <Icon name="chevron" />
        </button>
        <IconButton
          icon={open() ? "fold" : "unfold"}
          name={open() ? "Close the sidebar" : "Open the sidebar"}
          onClick={() => setWide(!open())}
        />
      </header>
      <Line name="Search" icon="search" go={p.onFind} />
      <Line name="All projects" icon="layers" on={!at()[0]} go={() => go("")} />
      <div>
        <For each={here().spaces.filter((s) => !s.archived)} keyed={(s) => s.name}>
          {(s) => (
            <button
              type="button"
              aria-label={s().title}
              aria-current={s().name === at()[0] ? "page" : undefined}
              data-tip={open() ? undefined : s().title}
              onClick={() => go(s().name)}
            >
              <span>
                <Logo src={logo(s())} name={s().title} />
              </span>
              <b>{s().title}</b>
              <Waits space={s()} />
            </button>
          )}
        </For>
        <Line name="New space" icon="plus" go={p.onSpace} />
      </div>
      <Line name="Workflow" icon="flow" on={at()[0] === "~workflow"} go={() => go("~workflow")} />
      <Line name="Library" icon="library" on={at()[0] === "~library"} go={() => go("~library")} />
      <Line
        name="Settings"
        icon="settings"
        on={at()[0] === "~settings"}
        go={() => go("~settings")}
      />
    </nav>
  );
}
/** What's on its way out still asks what it was about, once more, after the address has changed. */
const last = <T,>(is: () => T | undefined) => createMemo<T | undefined>((was) => is() ?? was);
function App() {
  const work = createMemo(async () => {
    anything();
    return workspace();
  });
  hold(work);
  return (
    <Switch fallback={<Inside />}>
      <Match when={here().form}>{(f) => <Asked title={f().title} />}</Match>
      <Match when={here().guest}>
        <Guest />
      </Match>
    </Switch>
  );
}
/** A form, for somebody who has the link to it. */
function Asked(p: { title: string }) {
  const [sent, setSent] = createSignal(false);
  document.title = p.title;
  return (
    <>
      <main class="guest">
        <Show
          when={!sent()}
          fallback={
            <None>
              Sent. {here().name} has it, and will be in touch if anything’s missing.{" "}
              <Button onClick={() => setSent(false)}>Send another</Button>
            </None>
          }
        >
          <Fill
            space={here().spaces[0]}
            product={here().products[0]}
            title={p.title}
            onDone={() => setSent(true)}
          />
        </Show>
      </main>
      <Said />
      <Tips />
    </>
  );
}
/** One project, for whoever it was made for. */
function Guest() {
  const space = () => here().spaces[0],
    [video, setVideo] = createSignal<string>();
  document.title = space().projects[0].title;
  return (
    <>
      <main class="guest">
        <Loading>
          <Project
            space={space()}
            name={space().projects[0].name}
            video={video()}
            onVideo={setVideo}
            onBack={() => {}}
          />
        </Loading>
      </main>
      <Show when={!called()}>
        <Ask
          title="What’s your name?"
          does="Watch"
          onClose={() => called() || call("Guest")}
          onDo={async ({ name }) => {
            localStorage.setItem("called", name.trim());
            call(name.trim());
          }}
        >
          <p>So {here().name} knows who’s talking.</p>
          <input
            name="name"
            autofocus
            required
            maxlength="40"
            aria-label="Name"
            placeholder="Name"
            autocomplete="name"
          />
        </Ask>
      </Show>
      <Said />
      <Tips />
    </>
  );
}
function Inside() {
  const [making, setMaking] = createSignal<"space" | "search" | "workspace">(),
    space = () => here().spaces.find((s) => s.name === at()[0]),
    project = () => space()?.projects.find((x) => x.name === at()[1])?.name,
    identity = () =>
      at()[1] === "identities" ? here().identities.find((i) => i.name === at()[2]) : undefined,
    lastSpace = last(space),
    lastIdentity = last(identity);
  addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key !== "k" || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    setMaking("search");
  });
  return (
    <>
      <Rail
        onFind={() => setMaking("search")}
        onSpace={() => setMaking("space")}
        onWorkspace={() => setMaking("workspace")}
      />
      <main>
        <Loading>
          <Switch fallback={<Projects spaces={here().spaces} />}>
            <Match when={at()[0] === "~settings"}>
              <Settings />
            </Match>
            <Match when={at()[0] === "~workflow"}>
              <Workflow fresh={at()[1] === "~new"} />
            </Match>
            <Match when={identity()}>
              <About identity={lastIdentity()} />
            </Match>
            <Match when={at()[0] === "~library"}>
              <Library kind={(at()[1] || undefined) as "files" | undefined} />
            </Match>
            <Match when={space() && at()[1] === "~about"}>
              <About space={lastSpace()} />
            </Match>
            <Match when={space() && at()[1] === "~new"}>
              <New space={lastSpace()!} product={at()[2]} />
            </Match>
            <Match when={space() && at()[1] === "~assets"}>
              <Files space={lastSpace()!} />
            </Match>
            <Match when={space() && at()[1] === "~learning"}>
              <Learning space={lastSpace()!} />
            </Match>
            <Match when={project()} keyed>
              {(name) => (
                <Project
                  space={lastSpace()!}
                  name={name}
                  video={at()[2]}
                  onVideo={(id) => go(at()[0], name, id)}
                  onBack={() => go(at()[0])}
                />
              )}
            </Match>
            <Match when={space()}>
              <Projects spaces={[lastSpace()!]} one />
            </Match>
          </Switch>
        </Loading>
      </main>
      <Show when={making() === "search"}>
        <Search onOpen={go} onClose={() => setMaking()} />
      </Show>
      <Show when={making() === "workspace"}>
        <Ask
          title="New workspace"
          does="Create"
          onClose={() => setMaking()}
          onDo={({ name }) => newWorkspace(name)}
        >
          <input
            name="name"
            autofocus
            required
            aria-label="Name"
            placeholder="Name"
            autocomplete="off"
          />
        </Ask>
      </Show>
      <Show when={making() === "space"}>
        <Ask
          title="New space"
          does="Make it"
          onClose={() => setMaking()}
          onDo={async ({ name, about }, { picture }) => {
            const to = folder(name);
            if (here().spaces.some((s) => s.name === to))
              throw new Error("There’s a space by that name already.");
            await write(`---\nname: ${name.trim()}\n---\n${about.trim()}\n`, to, "space.md");
            if (picture?.size) {
              const as = `logo${/\.\w+$/.exec(picture.name)?.[0] ?? ".png"}`;
              await write(picture, to, as);
              await set("logo", as, to, "space.md");
            }
            go(to);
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
            required
            aria-label="What it’s for"
            placeholder="What it’s for"
          />
        </Ask>
      </Show>
      <Said />
      <Tips />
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
