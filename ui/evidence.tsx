// What a report shows large: one post on its own, and two charts, where posts stand against what's usual and how long ads
// have been up. Everything in them is a post that opens.
import { createSignal, For, onCleanup, Show } from "solid-js";
import { type Research, SOURCES } from "../sdk/edit/learned.ts";
import { days, fared, times } from "../sdk/edit/report.ts";
import type { Space } from "./api.ts";
import { many } from "./arrange.ts";
import { Kinds } from "./kinds.tsx";
import { Icon } from "./parts.tsx";
import { beside, film, pic, Who } from "./posts.tsx";

/** One post, or two or three as a stack of them, its video playing while it's in view. */
export function Large(p: {
  space: Space;
  of: Research[];
  /** the ones somebody left out */
  out: (r: Research) => boolean;
  onOpen: (of: Research[], at: Research) => void;
}) {
  const [seen, setSeen] = createSignal(false),
    eye = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 }),
    still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  onCleanup(() => eye.disconnect());
  return (
    <div class="large" ref={(e) => eye.observe(e)}>
      <For each={p.of.slice(0, 3)}>
        {(r) => (
          <button
            type="button"
            data-post={r.id}
            class={{ out: p.out(r) }}
            aria-label={`Open ${r.who}: ${r.text.slice(0, 80)}`}
            onClick={() => p.onOpen(p.of, r)}
          >
            <Show when={pic(r)} fallback={<q>{r.text}</q>}>
              {(src) => <img src={src()} alt="" loading="lazy" />}
            </Show>
            <Show when={seen() && !still && film(r)}>
              {(f) => <video src={beside(r, f())} muted autoplay loop playsinline />}
            </Show>
            <span>
              <Who space={p.space} of={r} />
              {r.who}
            </span>
          </button>
        )}
      </For>
    </div>
  );
}

const TICKS = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
export function Chart(p: {
  by: string;
  title: string;
  of: Research[];
  /** everything that's known, for what the named ones are among */
  all: Research[];
  onOpen: (of: Research[], at: Research) => void;
}) {
  return (
    <Kinds
      is="chart"
      note={
        p.by === "days"
          ? "Days each ad has been up"
          : "Each dot is a post, by how many times its account’s usual it got"
      }
    >
      <figure class="chart">
        <h3>{p.title}</h3>
        {p.by === "days" ? <Days of={p.of} onOpen={p.onOpen} /> : <Usual {...p} />}
      </figure>
    </Kinds>
  );
}
function Usual(p: {
  of: Research[];
  all: Research[];
  onOpen: (of: Research[], at: Research) => void;
}) {
  const rows = () =>
      [...new Set(p.of.map((r) => `${r.who}/${r.id.split("-")[0]}`))].map((key) => {
        const all = p.all.filter((r) => `${r.who}/${r.id.split("-")[0]}` === key && r.times);
        return { key, all, named: p.of.filter((r) => all.some((x) => x.id === r.id)) };
      }),
    every = () => rows().flatMap((r) => r.all.map((x) => x.times!)),
    ends = () => [Math.max(0.2, Math.min(0.5, ...every())), Math.max(2, ...every()) * 1.15],
    at = (n: number) => {
      const [a, b] = ends().map(Math.log);
      return Math.max(0, Math.min(100, ((Math.log(n) - a) / (b - a)) * 100));
    },
    ticks = () => {
      const l = TICKS.filter((t) => t >= ends()[0] && t <= ends()[1]);
      return l.length > 6 ? l.filter((t) => [1, 10, 100, 1000].includes(t)) : l;
    },
    /** pictures that would cover each other go one above the other */
    lanes = (named: Research[]) => {
      const last: number[] = [];
      return named
        .toSorted((a, b) => a.times! - b.times!)
        .map((r) => {
          const x = at(r.times!);
          let lane = last.findIndex((l) => x - l > 16);
          if (lane < 0) lane = last.length;
          last[lane] = x;
          return { r, x, lane, of: last };
        });
    };
  return (
    <div class="usual">
      <For each={rows()}>
        {(row) => {
          const named = lanes(row.named);
          return (
            <>
              <span>
                <b>{row.all[0]?.who}</b>
                <small>{SOURCES[row.key.split("/").at(-1)!]}</small>
              </span>
              <div style={{ height: `${24 + 56 * (named[0]?.of.length ?? 1)}px` }}>
                <For each={ticks()}>
                  {(t) => <i class={{ from: t === 1 }} style={{ left: `${at(t)}%` }} />}
                </For>
                <For each={row.all.filter((r) => !p.of.some((x) => x.id === r.id))}>
                  {(r) => (
                    <button
                      type="button"
                      class="spot"
                      data-post={r.id}
                      style={{ left: `${at(r.times!)}%` }}
                      aria-label={`${times(r.times!)} its usual: ${r.text.slice(0, 60)}`}
                      data-tip={`${times(r.times!)} · ${r.text.slice(0, 60)}`}
                      data-pic={pic(r)}
                      onClick={() => p.onOpen(row.all, r)}
                    />
                  )}
                </For>
                <For each={named}>
                  {({ r, x, lane }) => (
                    <button
                      type="button"
                      class={["pin", fared([r])]}
                      data-post={r.id}
                      style={{
                        left: `${x}%`,
                        bottom: "8px",
                        height: `${64 + lane * 56}px`,
                        "z-index": 9 - lane,
                      }}
                      aria-label={`${times(r.times!)} its usual: ${r.text.slice(0, 60)}`}
                      data-tip={r.text.slice(0, 80)}
                      onClick={() => p.onOpen(row.named, r)}
                    >
                      <Show when={pic(r)} fallback={<Icon name="play" />}>
                        {(src) => <img src={src()} alt="" />}
                      </Show>
                      <b>{times(r.times!)}</b>
                    </button>
                  )}
                </For>
              </div>
            </>
          );
        }}
      </For>
      <span />
      <div class="ticks">
        <For each={ticks()}>
          {(t) => <small style={{ left: `${at(t)}%` }}>{t === 1 ? "usual" : `${t}×`}</small>}
        </For>
      </div>
    </div>
  );
}
function Days(p: { of: Research[]; onOpen: (of: Research[], at: Research) => void }) {
  const all = () => p.of.toSorted((a, b) => days(b)! - days(a)!),
    most = () => Math.max(...all().map((r) => days(r)!));
  return (
    <div class="days">
      <For each={all()}>
        {(r) => (
          <button
            type="button"
            data-post={r.id}
            data-tip={r.text.slice(0, 80)}
            onClick={() => p.onOpen(all(), r)}
          >
            <Show when={pic(r)} fallback={<span />}>
              {(src) => <img src={src()} alt="" loading="lazy" />}
            </Show>
            <span>{r.who}</span>
            <span class="far">
              <i class={{ over: !!r.until }} style={{ width: `${(days(r)! / most()) * 100}%` }} />
            </span>
            <b>{many(days(r)!, "day")}</b>
          </button>
        )}
      </For>
    </div>
  );
}
