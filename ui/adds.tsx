// All that research found, to look through and pick from: what's added goes on the space's matrix, and what isn't is cleared
// away in time. The values it's sorted by come along, and any of them can be left out.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Research } from "../sdk/edit/learned.ts";
import { here, type Space } from "./api.ts";
import { axes, many, spoken, tone } from "./arrange.ts";
import { act, Button, Chip, Icon, Seg, Sheet, yes } from "./parts.tsx";
import { decide, everyone, type Found, found, Post, Viewer, waiting } from "./posts.tsx";

/** What's waiting, where a space's matrix is. */
export function Adds(p: { space: Space }) {
  const known = found(p.space),
    values = () => Object.values(known().proposed.meanings).flatMap((l) => Object.keys(l)).length,
    [open, setOpen] = createSignal(false),
    [at, setAt] = createSignal<{ of: Research[]; at: Research }>(),
    says = () =>
      [
        known().proposed.research.length && many(known().proposed.research.length, "post"),
        values() && many(values(), "new value"),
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
        <Sheet name="What research found" class="archive" onClose={() => setOpen(false)}>
          <Everything
            space={p.space}
            known={known()}
            onOpen={(of, one) => setAt({ of, at: one })}
          />
          <Show when={at()}>
            <Viewer
              space={p.space}
              of={at()!.of}
              at={at()!.at}
              all={everyone(known())}
              known={known()}
              onAt={(one) => setAt({ of: at()!.of, at: one })}
              onClose={() => setAt()}
            />
          </Show>
        </Sheet>
      </Show>
    </Show>
  );
}
export function Everything(p: {
  space: Space;
  known: Found;
  ref?: (e: HTMLElement) => void;
  onOpen: (of: Research[], at: Research) => void;
}) {
  const waits = () => p.known.proposed.research,
    all = createMemo(() => everyone(p.known)),
    [picked, setPicked] = createSignal<string[]>([]),
    [out, setOut] = createSignal<string[]>([]),
    [who, setWho] = createSignal<string>(),
    [words, setWords] = createSignal(""),
    [which, setWhich] = createSignal<"all" | "waits" | "on">("all"),
    brands = () => [...new Set(all().map((r) => r.who))],
    /** every word that's typed is somewhere in it: what it says, whose it is, or what it's sorted as */
    seen = createMemo(() => {
      const l = words().toLowerCase().split(/\s+/).filter(Boolean);
      return all()
        .filter((r) => !who() || r.who === who())
        .filter((r) => which() === "all" || (which() === "waits") === waiting(p.known, r))
        .filter((r) => {
          const has = [r.text, r.who, r.says, r.id, ...Object.values(r.factors)]
            .join(" ")
            .toLowerCase();
          return l.every((w) => has.includes(w));
        })
        .sort((a, b) => +!!b.picture - +!!a.picture || (b.score ?? 0) - (a.score ?? 0));
    }),
    turn = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]),
    uses = (k: string, v: string) => waits().filter((r) => r.factors[k] === v).length,
    add = async (rest: boolean) => {
      // a value that's left out goes first, or the posts would bring it
      if (out().length) await decide(p.space, "leave", out());
      await decide(p.space, "add", picked().length ? picked() : ["all"]);
      if (rest) await decide(p.space, "leave", ["all"]);
      setPicked([]);
      setOut([]);
    };
  return (
    <section class="everything" ref={p.ref}>
      <header>
        <h2>Everything it found</h2>
        <Show when={waits().length && waits().length < all().length}>
          <Seg
            name="Which"
            at={which()}
            onPick={setWhich}
            of={[
              { is: "all", says: "All" },
              { is: "waits", says: "To add", n: waits().length },
              { is: "on", says: "On the matrix", n: p.known.research.length },
            ]}
          />
        </Show>
      </header>
      <label class="seek">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search the posts"
          placeholder="Search by what they say, a brand or a factor"
          value={words()}
          onInput={(e) => setWords(e.currentTarget.value)}
        />
      </label>
      <div class="chips">
        <Chip on={!who()} onPick={() => setWho()}>
          Everyone <small>{all().length}</small>
        </Chip>
        <For each={brands()}>
          {(b) => (
            <Chip on={who() === b} onPick={() => setWho(b)}>
              {b} <small>{all().filter((r) => r.who === b).length}</small>
            </Chip>
          )}
        </For>
      </div>
      <Show when={Object.keys(p.known.proposed.meanings).length}>
        <details class="fresh">
          <summary>
            <Icon name="chevron" />
            <b>New to the matrix</b>
            <small>
              {many(
                Object.values(p.known.proposed.meanings).flatMap((l) => Object.keys(l)).length -
                  out().length,
                "value",
              )}{" "}
              will come along
            </small>
          </summary>
          <For each={Object.entries(p.known.proposed.meanings)}>
            {([k, l]) => (
              <div class={["values", tone(axes(all()), k)]}>
                <b>
                  {spoken(k)}
                  <Show when={!p.known.meanings[k]}>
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
        </details>
      </Show>
      <div class="posts">
        <For each={seen()} keyed={(r) => r.id} fallback={<p>Nothing like that was found.</p>}>
          {(r) => (
            <Post
              space={p.space}
              of={r()}
              all={all()}
              sorted
              onOpen={() => p.onOpen(seen(), r())}
              on={picked().includes(r().id)}
              onPick={waiting(p.known, r()) ? () => setPicked((l) => turn(l, r().id)) : undefined}
            />
          )}
        </For>
      </div>
      <Show when={waits().length}>
        <footer>
          <Show
            when={picked().length}
            fallback={<p>Tap + on the ones that matter, or add them all</p>}
          >
            <p />
            <Button onClick={() => void act(add(true), "Added")}>
              Add {picked().length}, drop the rest
            </Button>
          </Show>
          <Button kind="main" onClick={() => void act(add(false), "Added")}>
            Add {picked().length || `all ${waits().length}`}
          </Button>
        </footer>
      </Show>
    </section>
  );
}
