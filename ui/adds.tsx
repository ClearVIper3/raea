// What research found and nobody has said yes or no to: all of it at once, or gone through. What's added goes on the
// space's matrix; the values it's sorted by come along, and any of them can be left out.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Research } from "../sdk/edit/learned.ts";
import { here, type Space } from "./api.ts";
import { axes, many, spoken, tone } from "./arrange.ts";
import { act, Button, Chip, Icon, Sheet, yes } from "./parts.tsx";
import { decide, type Found, found, Post } from "./report.tsx";

export function Adds(p: { space: Space }) {
  const known = found(p.space),
    waits = () => known().proposed,
    values = () =>
      Object.entries(waits().meanings).flatMap(([k, l]) => Object.keys(l).map((v) => [k, v])),
    [open, setOpen] = createSignal(false),
    says = () =>
      [
        waits().research.length && many(waits().research.length, "post"),
        values().length && many(values().length, "new value"),
      ]
        .filter(Boolean)
        .join(" and ");
  return (
    <Show when={!here().guest && says()}>
      <div class="adds">
        <Icon name="learn" />
        <p>
          <b>{says()} to add</b>
          <small>Added, they’re part of what {p.space.title} learns from</small>
        </p>
        <Button onClick={() => setOpen(true)}>Look through</Button>
        <Button kind="main" onClick={() => void act(decide(p.space, "add", ["all"]), "All added")}>
          Add all
        </Button>
      </div>
      <Show when={open()}>
        <Through space={p.space} known={known()} onClose={() => setOpen(false)} />
      </Show>
    </Show>
  );
}
function Through(p: { space: Space; known: Found; onClose: () => void }) {
  const known = () => p.known,
    posts = () => known().proposed.research,
    all = createMemo(() => [...posts(), ...known().research]),
    [picked, setPicked] = createSignal<string[]>([]),
    [out, setOut] = createSignal<string[]>([]),
    [who, setWho] = createSignal<string>(),
    brands = () => [...new Set(posts().map((r) => r.who))],
    seen = () =>
      posts()
        .filter((r) => !who() || r.who === who())
        .sort((a, b) => +!!b.picture - +!!a.picture || (b.score ?? 0) - (a.score ?? 0)),
    turn = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]),
    uses = (k: string, v: string) => posts().filter((r: Research) => r.factors[k] === v).length,
    add = async (rest: boolean) => {
      // a value that's left out goes first, or the posts would bring it
      if (out().length) await decide(p.space, "leave", out());
      await decide(p.space, "add", picked().length ? picked() : ["all"]);
      if (rest && picked().length) await decide(p.space, "leave", ["all"]);
      p.onClose();
    };
  return (
    <Sheet name="What research found" class="archive through" onClose={p.onClose}>
      <header>
        <h2>What research found</h2>
      </header>
      <Show when={Object.keys(known().proposed.meanings).length}>
        <section>
          <h3>New to the matrix</h3>
          <For each={Object.entries(known().proposed.meanings)}>
            {([k, l]) => (
              <div class={["values", tone(axes(all()), k)]}>
                <b>
                  {spoken(k)}
                  <Show when={!known().meanings[k]}>
                    <small>New factor</small>
                  </Show>
                </b>
                <span>
                  <For each={Object.entries(l)}>
                    {([v, { means }]) => (
                      <button
                        type="button"
                        class="value"
                        aria-pressed={yes(!out().includes(`${k}=${v}`))}
                        data-tip={means}
                        onClick={() => setOut((o) => turn(o, `${k}=${v}`))}
                      >
                        <Icon name={out().includes(`${k}=${v}`) ? "minus" : "check"} />
                        {spoken(v)} <Show when={uses(k, v)}>{(n) => <small>{n()}</small>}</Show>
                      </button>
                    )}
                  </For>
                </span>
              </div>
            )}
          </For>
        </section>
      </Show>
      <section>
        <h3>Posts and ads</h3>
        <div class="chips">
          <Chip on={!who()} onPick={() => setWho()}>
            Everyone <small>{posts().length}</small>
          </Chip>
          <For each={brands()}>
            {(b) => (
              <Chip on={who() === b} onPick={() => setWho(b)}>
                {b} <small>{posts().filter((r) => r.who === b).length}</small>
              </Chip>
            )}
          </For>
        </div>
        <div class="posts">
          <For each={seen()} keyed={(r) => r.id}>
            {(r) => (
              <Post
                space={p.space}
                of={r()}
                all={all()}
                on={picked().includes(r().id)}
                onPick={() => setPicked((l) => turn(l, r().id))}
              />
            )}
          </For>
        </div>
      </section>
      <footer>
        <Show when={picked().length} fallback={<p>Pick the ones that matter, or add them all</p>}>
          <Button onClick={() => setPicked([])}>Pick none</Button>
          <p />
          <Button onClick={() => void act(add(true), "Added")}>
            Add {picked().length}, leave out the rest
          </Button>
        </Show>
        <Button kind="main" onClick={() => void act(add(false), "Added")}>
          Add {picked().length || `all ${posts().length}`}
        </Button>
      </footer>
    </Sheet>
  );
}
