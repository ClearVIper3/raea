// A report as it's shown: its words, and the posts and videos it's about where it speaks of them. The posts are the ones
// that were looked up, so their pictures and numbers are theirs and not the writer's.
import { createMemo, createSignal, For, Show } from "solid-js";
import { compared, type Does, type Learned, type Research } from "../sdk/edit/learned.ts";
import { type Block, finder } from "../sdk/edit/report.ts";
import { act as change, changed, file, here, of, type Space } from "./api.ts";
import { axes, called, many, spoken, tone } from "./arrange.ts";
import { go } from "./main.tsx";
import { suggest } from "./new.tsx";
import { act, Button, Icon, IconButton, Logo, Names, Sheet, Tag, Words, yes } from "./parts.tsx";
import { Whom } from "./subject.tsx";

export type Found = Pick<Learned, "research" | "proposed" | "meanings">;
const NONE: Found = { research: [], proposed: { research: [], meanings: {} }, meanings: {} };
/** What's known of a space's research, which somebody outside isn't told. */
export const found = (space: Space) =>
  createMemo(async (): Promise<Found> => {
    changed(space.name);
    return here().guest ? NONE : of(space.name, "learn").catch(() => NONE);
  });
export const decide = (space: Space, does: "add" | "leave", what: string[]) =>
  change(space.name, "learn", { args: [does, ...what] });

const NAMES: Record<string, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
  ads: "the ad library",
};
const place = (r: Research) => r.id.split("-")[0];
export const pic = (space: Space, r: Research) =>
  r.picture && file(space.name, "research", r.from, r.picture);
/** Where it can be watched from another page. An ad has no such place. */
function player(r: Research) {
  const [, code] = /\/(?:p|reels?|tv)\/([\w-]+)/.exec(r.url) ?? [],
    id = r.id.slice(r.id.indexOf("-") + 1);
  return {
    tiktok: `https://www.tiktok.com/player/v1/${id}?rel=0`,
    youtube: `https://www.youtube-nocookie.com/embed/${id}`,
    instagram: code && `https://www.instagram.com/p/${code}/embed`,
  }[place(r)];
}
const Who = (p: { space: Space; of: Research }) => (
  <Show
    when={p.space.watching?.find((w) => w.name === p.of.from)}
    fallback={<Logo name={p.of.who} />}
  >
    {(w) => <Whom space={p.space} of={w()} />}
  </Show>
);
/** How it did, short enough for a corner. */
const did = (r: Research) => {
  const n = /^([\d.,]+)(?:x|×| times)/.exec(r.says ?? "")?.[1];
  return n && `${n}×`;
};

/** Somebody's post: its picture or its words, whose it is, and how it did. */
export function Post(p: {
  space: Space;
  of: Research;
  all: Research[];
  /** it's one of several to pick from, and whether it's picked */
  on?: boolean;
  onPick?: () => void;
  /** it isn't on the matrix yet */
  waits?: boolean;
}) {
  const [open, setOpen] = createSignal(false);
  return (
    <figure class={["post", { on: !!p.on }]}>
      <button
        type="button"
        class="over"
        aria-pressed={p.onPick && yes(!!p.on)}
        aria-label={`${p.onPick ? "Pick" : "Open"} ${p.of.who}: ${p.of.text.slice(0, 80)}`}
        onClick={() => (p.onPick ? p.onPick() : setOpen(true))}
      />
      <span class="face-of">
        <Show when={pic(p.space, p.of)} fallback={<q>{p.of.text}</q>}>
          {(src) => <img src={src()} alt="" loading="lazy" />}
        </Show>
        <Show when={did(p.of)}>
          <b>{did(p.of)}</b>
        </Show>
        <Show when={p.on}>
          <Icon name="check" />
        </Show>
      </span>
      <figcaption>
        <span>
          <Who space={p.space} of={p.of} />
          <b>{p.of.who}</b>
          <Show when={p.waits && !p.onPick}>
            <IconButton
              icon="plus"
              name="Add to what’s learned"
              onClick={() => void act(decide(p.space, "add", [p.of.id]), "Added")}
            />
          </Show>
        </span>
        <small>{p.of.says}</small>
        <span class="tags">
          <Names of={called(p.of.factors, axes(p.all)).slice(0, 2)} all={axes(p.all)} />
        </span>
      </figcaption>
      <Show when={open()}>
        <Close {...p} onClose={() => setOpen(false)} />
      </Show>
    </figure>
  );
}
/** One post up close, playing where whoever has it lets it. */
const Close = (p: {
  space: Space;
  of: Research;
  all: Research[];
  waits?: boolean;
  onClose: () => void;
}) => (
  <Sheet name={p.of.who} class="wide seen" onClose={p.onClose}>
    <Show
      when={player(p.of)}
      fallback={
        <Show when={pic(p.space, p.of)}>{(src) => <img class="whole" src={src()} alt="" />}</Show>
      }
    >
      {(src) => (
        <iframe
          title={`${p.of.who} on ${NAMES[place(p.of)]}`}
          src={src()}
          sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
          allow="fullscreen; encrypted-media"
          referrerpolicy="strict-origin-when-cross-origin"
        />
      )}
    </Show>
    <div>
      <header>
        <Who space={p.space} of={p.of} />
        <h2>{p.of.who}</h2>
      </header>
      <Show when={p.of.says}>
        <span>
          <Tag>{p.of.says}</Tag>
        </span>
      </Show>
      <p>{p.of.text}</p>
      <dl>
        <For each={called(p.of.factors, axes(p.all))}>
          {(x) => (
            <>
              <dt>{spoken(x.name)}</dt>
              <dd>
                <span class={["tone", tone(axes(p.all), x.name)]}>{spoken(x.value)}</span>
              </dd>
            </>
          )}
        </For>
      </dl>
      <footer>
        <a class="key" href={p.of.url} target="_blank" rel="noreferrer">
          Open in {NAMES[place(p.of)] ?? "its own place"}
        </a>
        <Show when={p.waits}>
          <Button
            kind="main"
            onClick={() => void act(decide(p.space, "add", [p.of.id]), "Added").then(p.onClose)}
          >
            Add to what’s learned
          </Button>
        </Show>
      </footer>
    </div>
  </Sheet>
);

export function Report(p: { space: Space; text: string }) {
  const known = found(p.space),
    all = createMemo(() => [...known().research, ...known().proposed.research]),
    find = createMemo(() => finder(all())),
    waits = (r: Research) => known().proposed.research.some((x) => x.id === r.id),
    named = (l: string[]) => l.flatMap((x) => find()(x) ?? []),
    fits = (r: Research, where: Record<string, string>) =>
      Object.entries(where).every(([k, v]) => r.factors[k] === v),
    Posts = (x: { of: Research[] }) => (
      <div class="posts">
        <For each={x.of} keyed={(r) => r.id}>
          {(r) => <Post space={p.space} of={r()} all={all()} waits={waits(r())} />}
        </For>
      </div>
    );
  const piece = (b: Block) => {
    if (b.is === "posts")
      return (
        <Posts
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
    if (b.is === "compare") return <Compare space={p.space} all={all()} by={b.by} />;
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
        <a
          class="cited"
          href={to}
          target="_blank"
          rel="noreferrer"
          data-tip={[r.who, r.says].filter(Boolean).join(" · ")}
          data-pic={pic(p.space, r)}
          data-tags={JSON.stringify(
            called(r.factors, axes(all())).map((x) => [
              tone(axes(all()), x.name),
              spoken(x.name),
              spoken(x.value),
            ]),
          )}
        >
          <Show when={pic(p.space, r)}>{(src) => <img src={src()} alt="" loading="lazy" />}</Show>
          {says ?? r.who}
        </a>
      )
    );
  };
  return <Words of={p.text} link={link} piece={piece} />;
}
/** What each value of a factor does against each account's own usual, which is the line it starts from. */
function Compare(p: { space: Space; all: Research[]; by: string }) {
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
                    <a href={r.url} target="_blank" rel="noreferrer" data-tip={r.says ?? r.who}>
                      <img src={pic(p.space, r)} alt={r.text.slice(0, 80)} loading="lazy" />
                    </a>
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
