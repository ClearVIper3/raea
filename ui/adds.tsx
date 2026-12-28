// All that research found, to look through. All of it is for the space's matrix unless somebody leaves some out, and it's
// there once a person has said so.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Research } from "../sdk/edit/learned.ts";
import type { Meaning } from "../sdk/edit/learned.ts";
import { here, type Space } from "./api.ts";
import { axes, many, spoken, tone } from "./arrange.ts";
import { act, Button, Chip, Icon, Seg, Sheet, Tag, yes } from "./parts.tsx";
import { decide, everyone, type Found, found, Post, Viewer } from "./posts.tsx";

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
          <div class="with-keep">
            <Everything
              space={p.space}
              known={known()}
              onOpen={(of, one) => setAt({ of, at: one })}
            />
            <Keep space={p.space} known={known()} />
          </div>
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
/** What comes along, beside what it was found in: every factor and its values, any of which can be left out. */
export type Review = {
  approved: boolean;
  back: boolean;
  onApprove: () => Promise<unknown> | void;
  onBack: () => void;
};
export function Keep(p: {
  space: Space;
  known: Found;
  /** the report it's beside, which adding all of it approves */
  review?: Review;
}) {
  const had = new Map<string, number>(),
    waits = () => p.known.proposed.research.length,
    all = createMemo(() => [...everyone(p.known), ...p.known.left.research]),
    is = createMemo(() => {
      const out = new Map<string, { v: string; means?: string; left: boolean; new: boolean }[]>(),
        put = (from: Record<string, Meaning>, left: boolean, fresh: boolean) => {
          for (const [k, l] of Object.entries(from))
            for (const [v, { means }] of Object.entries(l))
              out.set(k, [...(out.get(k) ?? []), { v, means, left, new: fresh }]);
        };
      put(p.known.meanings, false, false);
      put(p.known.proposed.meanings, false, true);
      put(p.known.left.meanings, true, false);
      // what's just been left out stays where it was, so it can be put back with the same tap
      const uses = (k: string, v: string) => {
        const n = all().filter((r) => r.factors[k] === v).length;
        if (n) had.set(`${k}=${v}`, n);
        return n || had.get(`${k}=${v}`) || 0;
      };
      return [...out].map(([name, l]) => ({
        name,
        new: !p.known.meanings[name] && !!p.known.proposed.meanings[name],
        values: l
          .map((x) => ({ ...x, n: uses(name, x.v) }))
          .sort((a, b) => b.n - a.n || a.v.localeCompare(b.v)),
      }));
    }),
    any = () => waits() || Object.keys(p.known.proposed.meanings).length;
  return (
    <aside class="keep" aria-label="Research data">
      <header>
        <h2>{any() ? "Add to research" : "In your research"}</h2>
        <p>Tap anything that shouldn’t be in it.</p>
      </header>
      <div>
        <For each={is()} keyed={(f) => f.name}>
          {(f) => (
            <section class={tone(axes(all()), f().name)}>
              <h3>
                <i />
                {spoken(f().name)}
                <Show when={f().new && Object.keys(p.known.meanings).length}>
                  <Tag tone="soon">New</Tag>
                </Show>
              </h3>
              <span>
                <For each={f().values} keyed={(x) => x.v}>
                  {(x) => (
                    <button
                      type="button"
                      aria-pressed={yes(!x().left)}
                      data-tip={x().left ? "Left out. Tap to put it back" : x().means}
                      onClick={() =>
                        void act(
                          decide(p.space, x().left ? "back" : "leave", [`${f().name}=${x().v}`]),
                        )
                      }
                    >
                      {spoken(x().v)}
                      <Show when={x().n}>
                        <small>{x().n}</small>
                      </Show>
                    </button>
                  )}
                </For>
              </span>
            </section>
          )}
        </For>
      </div>
      <footer>
        <p>
          {many(p.known.research.length + waits(), "post")}
          <Show when={p.known.left.research.length}>, {p.known.left.research.length} left out</Show>
        </p>
        <Show
          when={any()}
          fallback={
            <Show when={p.review}>
              {(r) => (
                <Button icon="check" class="yes" on={r().approved} onClick={() => r().onApprove()}>
                  {r().approved ? "Approved" : "Approve"}
                </Button>
              )}
            </Show>
          }
        >
          <Button
            kind="main"
            onClick={async () => {
              const ok = await act(decide(p.space, "add", ["all"]), "Added to research");
              if (ok && p.review && !p.review.approved) await p.review.onApprove();
            }}
          >
            Add to research
          </Button>
        </Show>
        <Show when={p.review}>
          {(r) => (
            <Button icon="undo" on={r().back} onClick={() => r().onBack()}>
              Needs changes
            </Button>
          )}
        </Show>
      </footer>
    </aside>
  );
}
export function Everything(p: {
  space: Space;
  known: Found;
  ref?: (e: HTMLElement) => void;
  onOpen: (of: Research[], at: Research) => void;
}) {
  const all = createMemo(() => everyone(p.known)),
    out = () => p.known.left.research,
    [who, setWho] = createSignal<string>(),
    [words, setWords] = createSignal(""),
    [which, setWhich] = createSignal<"in" | "out">("in"),
    of = () => (which() === "out" && out().length ? out() : all()),
    brands = () => [...new Set(all().map((r) => r.who))],
    /** every word that's typed is somewhere in it: what it says, whose it is, or what it's sorted as */
    seen = createMemo(() => {
      const l = words().toLowerCase().split(/\s+/).filter(Boolean);
      return of()
        .filter((r) => !who() || r.who === who())
        .filter((r) => {
          const has = [r.text, r.who, r.says, r.id, ...Object.values(r.factors)]
            .join(" ")
            .toLowerCase();
          return l.every((w) => has.includes(w));
        })
        .sort((a, b) => +!!b.picture - +!!a.picture || (b.score ?? 0) - (a.score ?? 0));
    });
  return (
    <section class="everything" ref={p.ref}>
      <header>
        <h2>Everything it found</h2>
        <Show when={out().length}>
          <Seg
            name="Which"
            at={which()}
            onPick={setWhich}
            of={[
              { is: "in", says: "In", n: all().length },
              { is: "out", says: "Left out", n: out().length },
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
          Everyone <small>{of().length}</small>
        </Chip>
        <For each={brands()}>
          {(b) => (
            <Chip on={who() === b} onPick={() => setWho(b)}>
              {b} <small>{of().filter((r) => r.who === b).length}</small>
            </Chip>
          )}
        </For>
      </div>
      <div class="posts">
        <For each={seen()} keyed={(r) => r.id} fallback={<p>Nothing like that was found.</p>}>
          {(r) => (
            <Post
              space={p.space}
              of={r()}
              all={all()}
              sorted
              onOpen={() => p.onOpen(seen(), r())}
              out={which() === "out"}
              onKeep={
                here().guest
                  ? undefined
                  : (on) => void act(decide(p.space, on ? "back" : "leave", [r().id]))
              }
            />
          )}
        </For>
      </div>
    </section>
  );
}
