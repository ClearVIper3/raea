// A report as it's shown: its words, and the posts and videos it's about where it speaks of them, with all that was found
// after it. The posts are the ones that were looked up, so their pictures and numbers are theirs and not the writer's.
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Show } from "solid-js";
import { compared, type Does, type Research } from "../sdk/edit/learned.ts";
import { type Block, finder, fitting, heardOn, type Inline, tally } from "../sdk/edit/report.ts";
import { Chart, Large } from "./evidence.tsx";
import { Everything, Keep, type Review } from "./adds.tsx";
import { file, here, type Space } from "./api.ts";
import { axes, called, many, spoken, tone } from "./arrange.ts";
import { Kinds, Star } from "./kinds.tsx";
import { go } from "./main.tsx";
import { Icon, Names, Words } from "./parts.tsx";
import { everyone, isOut, onPost, found, Group, pic, place, Said, Stat, Viewer } from "./posts.tsx";

export function Report(p: { space: Space; project: string; text: string; review?: Review }) {
  let rest!: HTMLElement;
  const known = found(p.space),
    all = createMemo(() => everyone(known())),
    find = createMemo(() => finder([...known().loose, ...known().left.research, ...all()])),
    [open, setOpen] = createSignal<{ of: Research[]; at: Research }>(),
    named = (l: string[]) => l.flatMap((x) => find()(x) ?? []),
    brands = (l: Research[]) => {
      const [a, b, ...more] = new Set(l.map((r) => r.who));
      return [
        more.length || !b ? a : `${a} and ${b}`,
        more.length && many(more.length + 1, "other"),
      ]
        .filter(Boolean)
        .join(" and ");
    },
    // somebody outside has only been given the ones that are named
    show = (its: Research[], first = its[0]) => {
      const of = its.filter((r) => r.url);
      if (of.length) setOpen({ of, at: first.url ? first : of[0] });
    },
    out = (r: Research) => isOut(known(), r),
    /** one about videos made here has nothing to look through that others posted */
    ours = () => /^<Videos>/m.test(p.text),
    Posts = (x: { of: Research[]; title?: string; wall?: boolean }) => (
      <Group
        space={p.space}
        title={x.title}
        of={x.of}
        all={all()}
        wall={x.wall}
        out={out}
        onOpen={(at) => show(x.of, at)}
      />
    );
  const menu = onPost(p.space, known);
  const piece = (b: Block) => {
    if (b.is === "posts")
      return (
        <Posts
          title={b.title}
          wall={b.wall}
          of={b.of.length ? named(b.of) : fitting(all(), b.where).slice(0, b.most)}
        />
      );
    if (b.is === "compare") return <Compare space={p.space} all={all()} by={b.by} onOpen={show} />;
    if (b.is === "reference") {
      const of = named(b.of);
      return (
        <Kinds
          is="reference"
          note={[
            brands(of),
            of.length > 1 && many(of.length, "post"),
            of.length === 1 ? tally(of).slice(2) : tally(of),
          ]
            .filter(Boolean)
            .join(" · ")}
          star={
            <Show when={of.length}>
              <Star space={p.space} known={known()} is="reference" what={of.map((r) => r.id)} />
            </Show>
          }
        >
          <div class={["beside", { flip: b.flip }]}>
            <Large space={p.space} of={of} out={out} onOpen={show} />
            <Text of={b.in} />
          </div>
        </Kinds>
      );
    }
    if (b.is === "pattern") {
      // with its factor turned off, those it names are still what it's about
      const fit = fitting(all(), b.where),
        its = fit.length ? fit : named(b.of);
      return (
        <Kinds
          is="pattern"
          note={
            its.length
              ? [
                  `${many(its.length, "post")} from ${many(new Set(its.map((r) => r.who)).size, "brand")}`,
                  tally(its),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : ""
          }
          star={<Star space={p.space} known={known()} is="pattern" what={[p.project, b.title]} />}
        >
          <h3>{b.title}</h3>
          <span class="mix">
            {Object.entries(b.where).map(([name, value]) => mark({ is: "factor", name, value }))}
          </span>
          <Text of={b.in} />
          <Show when={its.length}>
            <Posts of={b.of.length ? named(b.of) : its.slice(0, 12)} />
          </Show>
        </Kinds>
      );
    }
    if (b.is === "lines")
      return (
        <ul class="lines">
          <For each={b.items}>
            {(x) => {
              const r = find()(x.of);
              if (!r) return <li>{x.text}</li>;
              // it's the number that says how it did, whether or not it was asked for
              const marks = x.marks.length
                ? x.marks
                : [{ is: "stat" as const, of: [x.of], by: r.times ? "usual" : "days" }];
              return (
                <li class={{ out: out(r) }}>
                  <button
                    type="button"
                    data-post={r.id}
                    onClick={() =>
                      show(
                        b.items.flatMap((y) => find()(y.of) ?? []),
                        r,
                      )
                    }
                  >
                    <Show when={pic(r)} fallback={<i />}>
                      {(src) => <img src={src()} alt="" loading="lazy" />}
                    </Show>
                    <b>{/^\d+$/.test(x.name) ? r.who : x.name}</b>
                  </button>
                  <span>{marks.map(mark)}</span>
                  <Show when={x.says}>
                    <Text of={x.says.replace(/^./, (c) => c.toUpperCase())} />
                  </Show>
                </li>
              );
            }}
          </For>
        </ul>
      );
    if (b.is === "videos")
      return (
        <div class="sides">
          <For each={b.items}>
            {(x) => {
              const [project, ...to] = x.of.split("/");
              return (
                <button type="button" onClick={() => go(p.space.name, project)}>
                  <img src={`${file(p.space.name, project, ...to)}?still=1`} alt="" />
                  <Text of={x.text} />
                </button>
              );
            }}
          </For>
        </div>
      );
    if (b.is === "columns")
      return (
        <section class="side-by-side">
          <For each={b.in}>{(x) => <Text of={x} />}</For>
        </section>
      );
    if (b.is === "more")
      return (
        <details class="more-of-it">
          <summary>
            <Icon name="chevron" />
            {b.title}
          </summary>
          <Text of={b.in} />
        </details>
      );
    if (b.is === "chart")
      return (
        <Chart
          by={b.by}
          title={b.title}
          of={named(b.of)}
          all={[...known().loose, ...all()]}
          onOpen={show}
        />
      );
    if (b.is === "comments") {
      const on = named(b.of);
      return (
        <Kinds is="comments" note={b.title || brands(on)}>
          <Said
            of={heardOn(
              known().heard,
              on.map((r) => r.id),
              b.picked,
              b.most,
            ).flatMap((h) => h ?? [])}
            under={(h) => (
              <Show when={on.length > 1 && on.find((r) => r.id === h.on)}>
                {(r) => link(r().id, r().who)}
              </Show>
            )}
          />
        </Kinds>
      );
    }
    if (b.is === "idea")
      return (
        <Kinds
          is="idea"
          note={named(b.of).length ? `from ${brands(named(b.of))}` : ""}
          star={<Star space={p.space} known={known()} is="idea" what={[p.project, b.title]} />}
        >
          <h3>{b.title}</h3>
          <Text of={b.text} />
          <span class="mix">
            <Names of={called(b.where, axes(all()))} all={axes(all())} />
          </span>
          <Show when={named(b.of).length}>
            <Posts of={named(b.of)} />
          </Show>
        </Kinds>
      );
  };
  const link = (to: string, says?: string) => {
    const r = find()(to);
    return (
      r && (
        <button
          type="button"
          class={["cited", { out: out(r) }]}
          data-post={r.id}
          data-tip={[r.who, r.says].filter(Boolean).join(" · ")}
          data-pic={pic(r)}
          data-tags={JSON.stringify(
            called(r.factors, axes(all())).map((x) => [
              tone(axes(all()), x.name),
              spoken(x.name),
              spoken(x.value),
            ]),
          )}
          onClick={() => setOpen({ of: [r], at: r })}
        >
          <Show when={pic(r)}>{(src) => <img src={src()} alt="" loading="lazy" />}</Show>
          {says && !/^\d+$/.test(says) ? says : r.who}
        </button>
      )
    );
  };
  const mark = (m: Inline) => {
    if (m.is === "stat")
      return <Stat of={named(m.of)} by={m.by} onOpen={() => show(named(m.of))} />;
    const its = all().filter((r) => r.factors[m.name] === m.value);
    return (
      <button
        type="button"
        class={["tone", "factor", tone(axes(all()), m.name)]}
        data-tip={`${spoken(m.name)} · ${many(its.length, "post")}`}
        disabled={!its.length}
        onClick={() => show(its.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)))}
      >
        {spoken(m.value)}
        <Show when={known().proposed.meanings[m.name]?.[m.value]}>
          <small>New</small>
        </Show>
      </button>
    );
  };
  const Text = (x: { of: string | Block[] }): JSX.Element => (
    <Words of={x.of} link={link} piece={piece} mark={mark} />
  );
  return (
    <>
      <div class="report" onContextMenu={menu}>
        <Text of={p.text} />
        <Show when={!here().guest && !ours() && all().length}>
          <button
            type="button"
            class="jump"
            onClick={() => rest.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <Icon name="search" />
            <span>
              Look through all {all().length}
              <Show when={known().research.length && known().proposed.research.length}>
                <small>{known().proposed.research.length} new</small>
              </Show>
            </span>
            <Icon name="chevron" />
          </button>
        </Show>
      </div>
      <Show when={!here().guest && !ours()}>
        <Keep space={p.space} known={known()} review={p.review} />
      </Show>
      <Show when={!here().guest && !ours() && all().length}>
        <Everything
          onMenu={menu}
          ref={(e) => (rest = e)}
          space={p.space}
          known={known()}
          onOpen={show}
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
      <Kinds is="chart" note="How its middle post did, against each account’s own usual">
        <figure class={["compare", tone(axes(p.all), p.by)]}>
          <h3>{spoken(p.by)}</h3>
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
                        <img src={pic(r)} alt="" loading="lazy" />
                      </button>
                    )}
                  </For>
                </span>
              </div>
            )}
          </For>
        </figure>
      </Kinds>
    </Show>
  );
}
