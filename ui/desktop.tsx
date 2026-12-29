// What there is only in the app (the branch desktop-app): the folder it works in, and the raea that's ready to go in.
import { createMemo, createSignal, For, Show } from "solid-js";
import { account, give, here, oldVideo, raea1, set } from "./api.ts";
import { agent } from "./ai.tsx";
import { many, named } from "./arrange.ts";
import { go } from "./main.tsx";
import { act, Button, choices, Icon, IconButton, Part, tell, Top } from "./parts.tsx";
import { bytes } from "./share.tsx";

type Tauri = {
  core: { invoke: <T>(name: string, args?: object) => Promise<T> };
  event: { listen: (name: string, does: (e: { payload: string }) => void) => Promise<unknown> };
};
const app = (globalThis as { __TAURI__?: Tauri }).__TAURI__;
const [newer, setNewer] = createSignal<string | null>(null),
  [folder, setFolder] = createSignal("");
if (app) {
  void app.event.listen("newer", (e) => setNewer(e.payload));
  void app.core.invoke<string | null>("update").then(setNewer);
  void app.core.invoke<string>("folder", { pick: false }).then(setFolder);
}
const restart = () => void act(app!.core.invoke("restart"));

/** At the foot of the sidebar, once there's a newer one. */
export const Newer = () => (
  <Show when={newer()}>
    {(v) => (
      <button type="button" aria-label="Restart to update" onClick={restart}>
        <span>
          <Icon name="rise" />
        </span>
        <b>Restart for raea {v()}</b>
      </button>
    )}
  </Show>
);

type Copies = { list: string; name: string; at: number; bytes: number }[];
const month = (n: number) => (n > 1e5 ? "any amount of" : n);
/** The account at raea, for whoever wants what a plan has: everything on this computer works without one. */
function Mine() {
  const [code, setCode] = createSignal<string>(),
    is = () => here().account!,
    has = () => is().has,
    begin = async (by: string) => {
      const o = await account<{ link: string; code?: string }>("begin", { by });
      setCode(o.code);
      window.open(o.link, "_blank");
    },
    back = async (e: MouseEvent) => {
      const all = await account<Copies>("computers");
      if (!all.length) return tell("There’s no copy of anything yet.");
      choices(
        e,
        [
          all.map((c) => ({
            name: `${c.name}, ${named(c.at).toLowerCase()}`,
            icon: "back" as const,
            run: () =>
              void act(
                account<{ files: number }>("restore", { list: c.list }).then(({ files }) =>
                  tell(files ? `${many(files, "file")} came back` : "Everything in it is here"),
                ),
              ),
          })),
        ],
        "Bring back what isn’t here",
      );
    };
  return (
    <Part title="Your account">
      <Show
        when={is().user}
        fallback={
          <div class="rows">
            <div class="row">
              <span class="round">
                <Icon name="user" />
              </span>
              <div>
                <b>Sign in to raea</b>
                <small>
                  {code()
                    ? `Type ${code()} on GitHub’s page`
                    : "For links others can comment on, posting, lookups, and a copy kept online"}
                </small>
              </div>
              <For each={["Google", "Apple", "GitHub"]}>
                {(by) => <Button onClick={() => void act(begin(by.toLowerCase()))}>{by}</Button>}
              </For>
            </div>
          </div>
        }
      >
        {(user) => (
          <div class="rows">
            <div class="row">
              <span class="round">
                <Icon name="user" />
              </span>
              <div>
                <b>{user().email}</b>
                <small>
                  {!has()
                    ? "Asking what your plan has"
                    : has()!.plan === "Free"
                      ? "Free. Links, posting, lookups and copies come with Pro"
                      : `${has()!.plan}${has()!.voice ? `, with ${month(has()!.voice)} minutes of talking a month` : ". Talking out loud with Ideate comes with Studio"}`}
                </small>
              </div>
              <Button onClick={() => window.open(is().plans, "_blank")}>
                {has()?.plan === "Free" ? "See plans" : "Your plan"}
              </Button>
              <IconButton
                icon="more"
                name="More"
                onClick={(e) =>
                  choices(e, [
                    [
                      {
                        name: "Ask again what it has",
                        icon: "undo",
                        run: () => void act(account("look")),
                      },
                      {
                        name: "Sign out",
                        icon: "close",
                        danger: true,
                        run: () => void act(account("leave"), "You’re signed out"),
                      },
                    ],
                  ])
                }
              />
            </div>
            <Show when={has()?.bytes}>
              <div class="row">
                <span class="round">
                  <Icon name="upload" />
                </span>
                <div>
                  <b>Keep a copy online</b>
                  <small>
                    {is().copying
                      ? "Sending what’s new"
                      : (is().copied.wrong ??
                        (is().copied.at
                          ? `Last made ${named(is().copied.at!).toLowerCase()}. `
                          : "Once a day. ") +
                          `${has()!.used ? bytes(has()!.used) : "Nothing"} of ${Math.round(has()!.bytes / 2 ** 30)} GB is taken`)}
                  </small>
                </div>
                <Button onClick={(e) => void act(back(e))}>Bring back</Button>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Keep a copy online"
                  checked={!!here().copies}
                  onChange={(e) => {
                    const on = e.currentTarget.checked;
                    void act(
                      set("copies", on ? "yes" : undefined, "workspace.md").then(() => {
                        if (on) void account("copy").catch(() => {});
                      }),
                    );
                  }}
                />
              </div>
            </Show>
          </div>
        )}
      </Show>
    </Part>
  );
}
/** What was made in raea 1, to watch: it stays where it is, as it was. */
export function Olds() {
  const olds = createMemo(() => raea1());
  return (
    <div class="scroll">
      <Top title="Made in raea 1" onBack={() => go("~settings")}>
        <Button onClick={() => window.open(olds().at, "_blank")}>Get raea 1</Button>
      </Top>
      <div class="page">
        <For each={olds().projects}>
          {(p) => (
            <Part title={p.name}>
              <div class="olds">
                <For each={p.videos}>
                  {(v) => (
                    <figure>
                      <video
                        src={`${oldVideo(v.id)}#t=0.5`}
                        controls
                        playsinline
                        preload="metadata"
                      />
                      <figcaption>{v.name}</figcaption>
                    </figure>
                  )}
                </For>
              </div>
            </Part>
          )}
        </For>
      </div>
    </div>
  );
}
/** What the settings have only in the app. */
export const Desktop = () => (
  <Show when={here().account}>
    <Its />
  </Show>
);
function Its() {
  const olds = createMemo(() => raea1());
  return (
    <>
      <Mine />
      <Part title="This computer">
        <div class="rows">
          <div class="row">
            <span class="round">
              <Icon name="plug" />
            </span>
            <div>
              <b>Work on it from elsewhere</b>
              <small>Claude Code, Codex or Cursor can edit here, and you watch it happen</small>
            </div>
            <For each={here().agents.filter((a) => a === "claude" || a === "codex")}>
              {(a) => (
                <Button
                  onClick={() =>
                    void act(give(a), `${agent(a).name} has raea, the next time it starts`)
                  }
                >
                  Add to {a === "claude" ? "Claude Code" : "Codex"}
                </Button>
              )}
            </For>
            <IconButton
              icon="copy"
              name="Copy it for another"
              onClick={() =>
                void act(
                  give("config").then((is) => navigator.clipboard.writeText(is!)),
                  "Copied. Paste it where the other keeps its MCP servers",
                )
              }
            />
          </div>
          <Show when={olds().projects.length}>
            <button type="button" class="row" onClick={() => go("~settings", "raea-1")}>
              <span class="round">
                <Icon name="play" />
              </span>
              <div>
                <b>Made in raea 1</b>
                <small>{many(olds().projects.length, "project")}, as you left them</small>
              </div>
              <Icon name="next" />
            </button>
          </Show>
          <Show when={app}>
            <div class="row">
              <span class="round">
                <Icon name="folder" />
              </span>
              <div>
                <b>Everything is kept in</b>
                <small>{folder()}</small>
              </div>
              <Button onClick={() => void act(app!.core.invoke("folder", { pick: true }))}>
                Change
              </Button>
            </div>
          </Show>
        </div>
      </Part>
    </>
  );
}
