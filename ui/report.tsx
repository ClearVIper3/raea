// A report as it's shown: its words, and the posts and videos it's about where it speaks of them, with all that was found
// after it. The posts are the ones that were looked up, so their pictures and numbers are theirs and not the writer's.
import { createMemo, createSignal, For, Show } from "solid-js";
import { compared, type Does, type Research } from "../sdk/edit/learned.ts";
import { type Block, finder } from "../sdk/edit/report.ts";
import { Everything } from "./adds.tsx";
import { here, type Space } from "./api.ts";
import { axes, called, many, spoken, tone } from "./arrange.ts";
import { go } from "./main.tsx";
import { suggest } from "./new.tsx";
import { Button, Icon, Names, Words } from "./parts.tsx";
import { everyone, found, Group, pic, place, Viewer } from "./posts.tsx";

export function Report(p: { space: Space; text: string }) {
  let rest!: HTMLElement;
  const known = found(p.space),
    all = createMemo(() => everyone(known())),
    find = createMemo(() => finder(all())),
    [open, setOpen] = createSignal<{ of: Research[]; at: Research }>(),
    named = (l: string[]) => l.flatMap((x) => find()(x) ?? []),
    fits = (r: Research, where: Record<string, string>) =>
      Object.entries(where).every(([k, v]) => r.factors[k] === v),
    Posts = (x: { of: Research[]; title?: string }) => (
      <Group
        space={p.space}
        title={x.title}
        of={x.of}
        all={all()}
        onOpen={(at) => setOpen({ of: x.of, at })}
      />
    );
  const piece = (b: Block) => {
    if (b.is === "posts")
      return (
        <Posts
          title={b.title}
          of={
            b.of.length
              ? named(b.of)
              : all()
                  .filter((r) => fits(r, b.where))
                  .sort((x, y) => +!!y.picture - +!!x.picture || (y.score ?? 0) - (x.score ?? 0))
                  .slice(0, b.most)
          }
        />
      );
    if (b.is === "compare")
      return (
        <Compare space={p.space} all={all()} by={b.by} onOpen={(of, at) => setOpen({ of, at })} />
      );
    if (b.is === "idea")
      return (
        <section class="idea">
          <header>
            <h3>{b.title}</h3>
            <Show when={!here().guest}>
              <Button
                onClick={() => {
                  suggest(
                    Object.entries(b.where).map(([name, value]) => ({
                      name,
                      value,
                      means: `${b.title}. ${b.text}`,
                    })),
                  );
                  go(p.space.name, "~new");
                }}
              >
                Make this
              </Button>
            </Show>
          </header>
          <span class="tags">
            <Names of={called(b.where, axes(all()))} all={axes(all())} />
          </span>
          <Words of={b.text} link={link} />
          <Show when={named(b.of).length}>
            <Posts of={named(b.of)} />
          </Show>
        </section>
      );
  };
  const link = (to: string, says?: string) => {
    const r = find()(to);
    return (
      r && (
        <button
          type="button"
          class="cited"
          data-tip={[r.who, r.says].filter(Boolean).join(" · ")}
          data-pic={pic(p.space, r)}
          data-tags={JSON.stringify(
            called(r.factors, axes(all())).map((x) => [
              tone(axes(all()), x.name),
              spoken(x.name),
              spoken(x.value),
            ]),
          )}
          onClick={() => setOpen({ of: [r], at: r })}
        >
          <Show when={pic(p.space, r)}>{(src) => <img src={src()} alt="" loading="lazy" />}</Show>
          {says && !/^\d+$/.test(says) ? says : r.who}
        </button>
      )
    );
  };
  return (
    <>
      <div class="report">
        <Words of={p.text} link={link} piece={piece} />
        <Show when={all().length}>
          <button
            type="button"
            class="jump"
            onClick={() => rest.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <Icon name="search" />
            <span>
              Look through all {all().length}
              <Show when={known().proposed.research.length}>
                <small>{known().proposed.research.length} to add</small>
              </Show>
            </span>
            <Icon name="chevron" />
          </button>
        </Show>
      </div>
      <Show when={all().length}>
        <Everything
          ref={(e) => (rest = e)}
          space={p.space}
          known={known()}
          onOpen={(of, at) => setOpen({ of, at })}
        />
      </Show>
      <Show when={open()}>
        <Viewer
          space={p.space}
          of={open()!.of}
          at={open()!.at}
          all={all()}
          known={known()}
          onAt={(at) => setOpen({ of: open()!.of, at })}
          onClose={() => setOpen()}
        />
      </Show>
    </>
  );
}
/** What each value of a factor does against each account's own usual, which is the line it starts from. */
function Compare(p: {
  space: Space;
  all: Research[];
  by: string;
  onOpen: (of: Research[], at: Research) => void;
}) {
  // a value with a post or two says little, so it comes last and is dimmed
  const few = (x: Does) => x.posts < 3,
    rows = () => compared(p.all, p.by).sort((a, b) => +few(a) - +few(b)),
    most = () => Math.max(...rows().map((x) => Math.min(16, x.times))),
    // one runaway would leave the rest too small to tell apart
    far = (n: number) => Math.min(1, Math.log2(1 + n) / Math.log2(1 + most())),
    best = (value: string) =>
      p.all
        .filter((r) => r.factors[p.by] === value && r.picture && place(r) !== "ads")
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .slice(0, 3);
  return (
    <Show when={rows().length}>
      <figure class={["compare", tone(axes(p.all), p.by)]}>
        <figcaption>
          <b>{spoken(p.by)}</b>
          <small>How its middle post did, against each account’s own usual</small>
        </figcaption>
        <For each={rows()}>
          {(x) => (
            <div class={{ dim: few(x) }}>
              <span>{spoken(x.value)}</span>
              <span class="far">
                <i style={{ width: `${far(x.times) * 100}%` }} />
              </span>
              <b>{x.times < 10 ? x.times.toFixed(1) : Math.round(x.times)}×</b>
              <small>
                {many(x.posts, "post")}, {many(x.who, "brand")}
              </small>
              <span class="few">
                <For each={best(x.value)}>
                  {(r) => (
                    <button
                      type="button"
                      aria-label={r.who}
                      data-tip={r.says ?? r.who}
                      onClick={() => p.onOpen(best(x.value), r)}
                    >
                      <img src={pic(p.space, r)} alt="" loading="lazy" />
                    </button>
                  )}
                </For>
              </span>
            </div>
          )}
        </For>
      </figure>
    </Show>
  );
}
