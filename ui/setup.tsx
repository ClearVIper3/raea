// What each layer of a space's matrix needs before it can say anything: who's watched, what counts as working, and where
// its videos run. Each is asked on the layer it's for while there's nothing there, and under a button from then on.
import { createSignal, For, Show } from "solid-js";
import type { Ads } from "../sdk/ads.ts";
import { goalOf, goals, money } from "../sdk/edit/learned.ts";
import { NETWORKS } from "../sdk/market.ts";
import { act as change, ask, busy, here, type Space, set } from "./api.ts";
import { many } from "./arrange.ts";
import { go } from "./main.tsx";
import { act, AppLogo, Button, Chip, Field, IconButton, Part, Row, Say } from "./parts.tsx";
import { Whom } from "./subject.tsx";

const lookUp = (space: Space) =>
  here().jobs.find((j) => j.space === space.name && j.args[0] === "research");
/** Whether what others run is being looked up now. */
export const looking = (space: Space) => busy(lookUp(space));

/** Whose posts and ads are the research. */
export const Watched = (p: { watch: string[]; space: Space }) => {
  const put = (l: string[]) =>
      set("watch", l.length ? `[${l.join(", ")}]` : undefined, p.space.name, "space.md"),
    start = () => ask(p.space.name, "research"),
    named = (link: string) => p.space.watching?.find((w) => w.link === link);
  return (
    <>
      <For each={p.watch}>
        {(w) => (
          <Row
            lead={<Show when={named(w)}>{(is) => <Whom space={p.space} of={is()} />}</Show>}
            title={named(w)?.title ?? w.replace(/^https?:\/\/(www\.)?/, "")}
          >
            <IconButton
              icon="close"
              name={`Stop watching ${w}`}
              onClick={() => void act(put(p.watch.filter((x) => x !== w)))}
            />
          </Row>
        )}
      </For>
      <Say
        name="A competitor’s site or channel"
        does="Watch"
        icon="plus"
        onSay={async (link) => act(put([...new Set([...p.watch, link])]).then(start))}
      />
      <Show when={looking(p.space) || lookUp(p.space)?.state === "failed"}>
        <p role="status">{lookUp(p.space)!.said.split("\n\n").at(-1) || "Starting"}</p>
      </Show>
      <Show when={p.watch.length && !looking(p.space)}>
        <Button kind="ghost" onClick={() => void act(start())}>
          Look again
        </Button>
      </Show>
    </>
  );
};

/** What counts as working here, which every result is judged by: one thing that's counted, and how good is good. */
export const Goal = (p: { goal?: string; space: Space; onSet?: () => void }) => {
  const is = () => goalOf(p.goal),
    [picked, setPicked] = createSignal<string>(),
    name = () => picked() ?? is()?.name,
    // for a cost, less is better
    about = (g: string) => goalOf(`${g} 1`)!;
  return (
    <form
      class="goal"
      onSubmit={(e) => {
        e.preventDefault();
        const at = `${new FormData(e.currentTarget as HTMLFormElement).get("at")}`,
          goal = `${name()} ${at}`;
        void act(set("goal", goalOf(goal) ? goal : undefined, p.space.name, "space.md"));
        p.onSet?.();
      }}
    >
      <div class="chips">
        <For each={goals}>
          {(g) => (
            <Chip on={g === name()} onPick={() => setPicked(g)}>
              {g[0].toUpperCase() + g.slice(1)}
            </Chip>
          )}
        </For>
      </div>
      <Show when={name()}>
        {(g) => (
          <label>
            {about(g()).low ? "It works under" : "It works over"}
            <input
              name="at"
              autocomplete="off"
              inputmode="decimal"
              size={6}
              aria-label="How good is good"
              placeholder={about(g()).low ? "$28" : g() === "return on spend" ? "2" : "1.2%"}
              value={g() === is()?.name ? (/[\d.]+%?$/.exec(p.goal ?? "")?.[0] ?? "") : ""}
            />
            <Button kind="main" submit>
              Set
            </Button>
          </label>
        )}
      </Show>
    </form>
  );
};

/** The accounts this space's videos run on and are posted from, and which video each ad or post is, where nothing says. */
export const Accounts = (p: { is: Ads; space: Space; videos: [file: string, says: string][] }) => {
  const [choices, setChoices] = createSignal<Ads["accounts"]>(),
    networks = () => here().apps!.filter((a) => Object.hasOwn(NETWORKS, a.id)),
    picked = () => p.space.lists.ads ?? [],
    known = (id: string) => [...p.is.accounts, ...(choices() ?? [])].find((a) => a.id === id),
    left = () => (choices() ?? []).filter((a) => !picked().includes(a.id)),
    again = () => change(p.space.name, "ads", { args: ["read"] }),
    put = (l: string[]) =>
      act(
        set("ads", l.length ? `[${l.join(", ")}]` : undefined, p.space.name, "space.md").then(
          again,
        ),
      ),
    on = (id: string) => <AppLogo of={id.split("/")[0]} />;
  return (
    <>
      <Show when={p.is.error}>
        <p role="alert">{p.is.error}</p>
      </Show>
      <For each={picked()}>
        {(a) => (
          <Row
            lead={on(a)}
            title={known(a)?.name ?? a}
            says={
              p.is.read
                ? `Read ${new Date(p.is.read).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}`
                : "Not read yet"
            }
          >
            <IconButton
              icon="close"
              name={`Stop using ${known(a)?.name ?? a}`}
              onClick={() => void put(picked().filter((x) => x !== a))}
            />
          </Row>
        )}
      </For>
      <For each={left()}>
        {(a) => (
          <Row
            lead={on(a.id)}
            title={a.name}
            opens={`Use ${a.name}`}
            onOpen={() => {
              void put([...picked(), a.id]);
              setChoices();
            }}
          />
        )}
      </For>
      <Show when={choices() && !left().length}>
        <p>There are no others to choose.</p>
      </Show>
      <span class="does">
        <Show
          when={networks().length}
          fallback={
            <Button icon="plug" onClick={() => go("~settings", "apps")}>
              Connect where they run
            </Button>
          }
        >
          <Show when={!choices()}>
            <Button
              kind={picked().length ? "ghost" : "solid"}
              icon="plus"
              onClick={() =>
                void act(ask(p.space.name, "ads").then((r) => void setChoices(r.choices)))
              }
            >
              {picked().length ? "Add another" : "Choose the accounts"}
            </Button>
          </Show>
          <Show when={picked().length}>
            <Button kind="ghost" onClick={() => void act(again())}>
              Read again
            </Button>
          </Show>
        </Show>
      </span>
      <Show when={p.is.others.length}>
        <Part title="Which video is it?" n={p.is.others.length}>
          <For each={p.is.others.slice(0, 5)}>
            {(o) => (
              <Field
                name={`${o.name || o.id}, ${
                  o.spend === undefined
                    ? `${many(o.views ?? 0, "view")} on ${here().apps!.find((a) => a.id === o.on)?.name ?? o.on}`
                    : `${money(o.spend, p.is.accounts[0]?.currency)} spent`
                }`}
              >
                <select
                  onChange={(e) => {
                    const v = e.currentTarget.value;
                    if (v)
                      void act(
                        change(p.space.name, "ads", {
                          args: ["is", o.id, ...(v === "none" ? [] : [v])],
                        }),
                      );
                  }}
                >
                  <option value="">Choose</option>
                  <option value="none">None of these</option>
                  <For each={p.videos}>
                    {([file, says]) => <option value={file}>{says}</option>}
                  </For>
                </select>
              </Field>
            )}
          </For>
        </Part>
      </Show>
    </>
  );
};
