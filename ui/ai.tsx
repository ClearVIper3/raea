// The agents that do the work, each on a subscription everyone here shares: signing one in, choosing which works, and
// whether it has been working.
import { createSignal, For, Show } from "solid-js";
import { fetchAgent, here, picture, set, setUnsigned, signIn, signOut, unsigned } from "./api.ts";
import { go } from "./main.tsx";
import {
  act,
  AppLogo,
  Button,
  Cat,
  Chip,
  choices,
  Glow,
  Icon,
  IconButton,
  None,
  Part,
  Row,
  Say,
  Top,
} from "./parts.tsx";

/** Whose plan each is on, and the logo it goes by. */
const OF: Record<string, { name: string; by: string; logo: string; free?: boolean }> = {
  claude: { name: "Claude", by: "Claude", logo: "claude" },
  codex: { name: "Codex", by: "ChatGPT", logo: "openai" },
  opencode: { name: "OpenCode", by: "OpenCode", logo: "opencode", free: true },
  gemini: { name: "Gemini", by: "Google AI", logo: "gemini" },
  kimi: { name: "Kimi", by: "Kimi", logo: "kimi" },
  qwen: { name: "Qwen", by: "Qwen", logo: "qwen", free: true },
};
export const agent = (a: string): (typeof OF)[string] => OF[a] ?? { name: a, by: "", logo: a };
export const signedIn = (a: string) => a in here().accounts;
/** Who does the work: the one that was chosen, or else the one that's signed in. */
export const works = () =>
  signedIn(here().agent) ? here().agent : Object.keys(here().accounts)[0];

type Open = { link: string; code?: string };
function Card(p: { of: string }) {
  const [open, setOpen] = createSignal<Open>(),
    is = () => agent(p.of),
    wrong = () => unsigned()?.signin === p.of && !signedIn(p.of) && unsigned()!.wrong,
    begin = () =>
      act(
        (async () => {
          setUnsigned();
          setOpen(await signIn(p.of));
        })(),
      );
  return (
    <article class={{ on: signedIn(p.of) }}>
      <header>
        <Glow src={picture(is().logo)} />
        <AppLogo of={is().logo} />
      </header>
      <div class="says">
        <div>
          <b>{is().name}</b>
          <small>
            {is().free
              ? "Free models, no sign-in"
              : signedIn(p.of)
                ? here().accounts[p.of] || "Signed in"
                : `Your ${is().by} subscription`}
          </small>
        </div>
        <Show when={signedIn(p.of)}>
          <Chip on={p.of === works()} onPick={() => void act(set("agent", p.of, "workspace.md"))}>
            {p.of === works() ? "In use" : "Use"}
          </Chip>
          <Show when={here().admin && !is().free}>
            <IconButton
              icon="more"
              name="More"
              onClick={(e) =>
                choices(e, [
                  [
                    {
                      name: "Sign out",
                      icon: "close",
                      danger: true,
                      run: () => {
                        setOpen();
                        void act(signOut(p.of), `${is().name} is signed out`);
                      },
                    },
                  ],
                ])
              }
            />
          </Show>
        </Show>
      </div>
      <Show when={!signedIn(p.of)}>
        <Show
          when={open()}
          fallback={
            <Show
              when={here().admin}
              fallback={<p>Somebody who runs the workspace signs it in.</p>}
            >
              <Button kind="main" onClick={() => void begin()}>
                Sign in to {is().name}
              </Button>
            </Show>
          }
        >
          {(o) => (
            <ol>
              <li>
                <a class="solid" href={o().link} target="_blank" rel="noreferrer">
                  Open {is().name}’s page
                  <Icon name="arrow" />
                </a>
              </li>
              <li>
                <Show
                  when={o().code}
                  fallback={
                    <Say
                      name="The code it shows"
                      placeholder="Paste the code it shows"
                      does="Sign in"
                      icon="check"
                      onSay={(code) => void act(signIn(p.of, code), "Signing in")}
                    />
                  }
                >
                  <p>
                    Type <code>{o().code}</code> there
                  </p>
                </Show>
              </li>
            </ol>
          )}
        </Show>
        <Show when={wrong()}>
          <p role="alert">{wrong()}</p>
        </Show>
      </Show>
    </article>
  );
}
/** One that isn't on this computer, and could be. */
const Could = (p: { of: string }) => (
  <article>
    <header>
      <AppLogo of={agent(p.of).logo} />
    </header>
    <div class="says">
      <div>
        <b>{agent(p.of).name}</b>
        <small>
          {agent(p.of).free ? "Free models, no sign-in" : `Your ${agent(p.of).by} subscription`}
        </small>
      </div>
    </div>
    <Button onClick={() => act(fetchAgent(p.of), `${agent(p.of).name} is here`)}>
      <Icon name="download" />
      Get {agent(p.of).name}
    </Button>
  </article>
);
const STATE: Record<string, string> = {
  waiting: "Waiting to start",
  running: "Working",
  done: "Done",
  stopped: "Stopped",
};
export function Ai() {
  // what they were asked lately, in a project that's still there
  const did = () =>
    here()
      .jobs.filter((j) => j.args[0] === "work")
      .flatMap((j) => {
        const space = here().spaces.find((s) => s.name === j.space),
          project = space?.projects.find((x) => x.name === j.project);
        return project ? [{ j, id: j.id, space: space!, project }] : [];
      })
      .slice(0, 6);
  return (
    <div class="scroll">
      <Top title="AI" onBack={() => go("~settings")} />
      <div class="page tiled">
        <div class="agents">
          <For
            each={here().agents}
            fallback={
              <Show when={!here().fetched.length}>
                <None>
                  There’s no agent on this computer: install Claude Code, Codex or OpenCode.
                </None>
              </Show>
            }
          >
            {(a) => <Card of={a} />}
          </For>
          <For each={here().fetched}>{(a) => <Could of={a} />}</For>
        </div>
        <div class="rows">
          <label class="row">
            <span class="round">
              <Icon name={here().paused ? "pause" : "play"} />
            </span>
            <div>
              <b>Start new work</b>
              <small>
                {here().paused
                  ? "Paused. What’s asked for waits."
                  : here().account
                    ? "What’s asked for starts by itself"
                    : "Everyone here works on the same sign-in"}
              </small>
            </div>
            <input
              type="checkbox"
              role="switch"
              disabled={!here().admin}
              checked={!here().paused}
              onChange={(e) =>
                void act(set("paused", e.currentTarget.checked ? undefined : "yes", "workspace.md"))
              }
            />
          </label>
        </div>
        <Show when={did().length}>
          <Part title="Lately">
            <div class="rows">
              <For each={did()} keyed={(x) => x.id}>
                {(x) => (
                  <Row
                    lead={<Cat of={x().project.name} live={x().j.state === "running"} />}
                    title={x().project.title}
                    says={x().j.state === "failed" ? x().j.said : STATE[x().j.state]}
                    opens={`Open ${x().project.title}`}
                    onOpen={() => go(x().space.name, x().project.name)}
                  >
                    <AppLogo of={agent(x().j.args[1]).logo} />
                  </Row>
                )}
              </For>
            </div>
          </Part>
        </Show>
      </div>
    </div>
  );
}
