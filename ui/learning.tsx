// What a space has learned: one matrix of its factors, in three layers. A square says the strongest thing known of it, and
// opening one, or a row, takes it apart: how it did, what was made, what people asked for, and what others run.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Ads } from "../sdk/ads.ts";
import {
  FACTS,
  goalOf,
  goals,
  judge,
  judgePosts,
  money,
  type Goal,
  type Guess,
  type Research,
  type Result,
} from "../sdk/edit/learned.ts";
import type { Video } from "../sdk/edit/review.ts";
import {
  act as change,
  ask,
  busy,
  changed,
  here,
  type Loaded,
  load,
  kind,
  newest,
  of,
  type Space,
  set,
  steady,
  still,
} from "./api.ts";
import { arrange, axes, called, many, same, spoken, tone, type View, within } from "./arrange.ts";
import { Comment } from "./comment.tsx";
import { go } from "./main.tsx";
import { NETWORKS } from "../sdk/market.ts";
import { Frame, type Group } from "./matrix.tsx";
import { Adds } from "./adds.tsx";
import { suggest } from "./new.tsx";
import { everyone, Group as Posts, isOut, onPost, pic, Viewer } from "./posts.tsx";
import { Kinds, mix, Star } from "./kinds.tsx";
import {
  None,
  act,
  AppLogo,
  Button,
  Chip,
  dragged,
  Edge,
  Field,
  Icon,
  IconButton,
  Names,
  Part,
  Pop,
  Row,
  Say,
  yes,
} from "./parts.tsx";
import { Head } from "./space.tsx";

const LAYERS = { research: "Research", creative: "Creative", results: "Results" } as const;
/** How a call looks. */
const LOOKS = { works: "wins", not: "fails", early: "early" } as const;
type Layer = keyof typeof LAYERS;
type Made = { factors: Group; layer: "creative"; video: Video; from: Loaded };
/* what's been filtered stays as it was left, for each space */
const [views, setViews] = createSignal<Record<string, View>>({});

export function Learning(p: { space: Space }) {
  const all = steady(
      async () => {
        const { space } = p;
        changed(space.name);
        const [known, brief, made] = await Promise.all([
          of(space.name, "learn"),
          of(space.name, "brief"),
          load([space]),
        ]);
        // another name for a value is that value
        const also = new Map(
            Object.entries(known.meanings).flatMap(([k, values]) =>
              Object.entries(values).flatMap(([v, { also }]) =>
                (also ?? "").split(";").map((a) => [`${k}=${a.trim().toLowerCase()}`, v] as const),
              ),
            ),
          ),
          plain = (at: Group): Group =>
            Object.fromEntries(
              Object.entries(at)
                .filter(([k]) => k !== "size" && k !== "identity")
                .map(([k, v]) => [k, also.get(`${k}=${v.toLowerCase()}`) ?? v]),
            );
        return {
          ...known,
          asked: brief.examples.map((e) => ({ ...e, factors: plain(e.for) })),
          research: known.research.map((r) => ({
            ...r,
            layer: "research" as const,
            factors: plain(r.factors),
          })),
          results: known.results.map((r) => ({
            ...r,
            layer: "results" as const,
            factors: plain(r.factors),
          })),
          creative: made.flatMap((from) =>
            from.videos
              .filter((v) => newest(v) && kind(newest(v)!.file) !== "report")
              .map(
                (video): Made => ({
                  layer: "creative",
                  video,
                  from,
                  factors: plain({
                    ...video.versions.reduce(
                      (a, v) => ({ ...a, ...known.own[`${from.project.name}/${v.file}`] }),
                      {},
                    ),
                    ...from.project.factors,
                    ...video.factors,
                  }),
                }),
              ),
          ),
        };
      },
      () => p.space.name,
    ),
    [off, setOff] = createSignal<Layer[]>([]),
    [at, open] = createSignal<Group>(),
    [liked, setLiked] = createSignal(false),
    /** one thing at a time is up close: a square, or what's starred */
    setAt = (g?: Group) => {
      setLiked(false);
      open(g);
    };
  const on = (l: Layer) => !off().includes(l),
    every = createMemo(() => [...all().creative, ...all().results, ...all().research]),
    goal = () => goalOf(all().goal, all().ads?.accounts[0]?.currency),
    guess = createMemo(() => {
      const g = goal();
      return g && judge(all().results, g);
    });
  /** how it did: by the goal where ads ran, or else as posts, against what the account usually gets */
  const free = createMemo(() => all().posts?.length && judgePosts(all().posts!)),
    did = (g: Group): { g: Guess; says: string; from: string } | undefined => {
      const paid = guess()?.(g);
      if (paid?.ads)
        return {
          g: paid,
          says: goal()!.say(paid.at),
          from: `${goal()!.short}, from ${many(paid.ads, "video")}`,
        };
      const post = free() ? (free() as (at: Group) => Guess)(g) : undefined;
      return post?.ads
        ? {
            g: post,
            says: `${post.at.toFixed(1)}×`,
            from: `its account’s usual, from ${many(post.ads, "post")}`,
          }
        : undefined;
    };
  const sure = (g: Group) => {
    const is = did(g)?.g;
    return is && is.call !== "early";
  };
  /** At first, the two factors that say the most: on most of what there is, with values that come up again. */
  const first = (): View => {
      const a = axes(every()),
        worth = (name: string, values: string[]) => {
          const n = every().filter((x) => x.factors[name] !== undefined).length;
          // one that results already tell apart says the most of all
          return (
            n *
            (1 - values.length / Math.max(n, 1)) *
            (values.length > 8 ? 0.3 : 1) *
            (values.some((v) => sure({ [name]: v })) ? 3 : 1)
          );
        },
        two = a
          .filter((x) => !FACTS.includes(x.name))
          .sort((x, y) => worth(y.name, y.values) - worth(x.name, x.values))
          .slice(0, 2);
      return { off: a.filter((x) => !two.includes(x)).map((x) => x.name), hidden: {} };
    },
    view = () => views()[p.space.name] ?? first(),
    m = createMemo(() => arrange(every(), view(), true)),
    deep = () => Math.max(1, m().side.length),
    pairs = () =>
      m().cells.map((c) => {
        const head = m()
            .side.at(-1)
            ?.find((h) => h.at === c.row),
          where: Group = {
            ...head?.where,
            ...(m().column && { [m().column.name]: m().columns[c.col] }),
          };
        return { ...c, where };
      }),
    tried = () => pairs().filter((c) => c.videos.some((v) => v.layer !== "research")).length,
    pick = (g: Group) => setAt(same(at(), g) ? undefined : g);
  const has = (l: Layer, g: Group) =>
      (all()[l] as { factors: Group }[]).filter((x) => within(x.factors, g)),
    who = (g: Group) => new Set((has("research", g) as Research[]).map((r) => r.who)).size,
    looks = (name: string, value: string) => {
      const x = all().creative.find((c) => c.factors[name] === value);
      return x && still(x.from, x.video);
    };
  /** Takes a group of factors to Ideate, with what's been said of it or what each of them means. */
  const ideate = (g: Group, said?: string) => {
    suggest(
      Object.entries(g).map(([name, value]) => ({
        name,
        value,
        means: said || all().meanings[name]?.[value]?.means,
      })),
    );
    go(p.space.name, "~new", "~ideate");
  };
  /** Starts a project that tests it: one factor differs, against what this space makes most of already. */
  const test = (g: Group) => {
    const sides = Object.entries(g).map(([name, value]) => {
        const n = new Map<string, number>();
        for (const { factors } of all().creative)
          if (factors[name] && factors[name] !== value)
            n.set(factors[name], (n.get(factors[name]) ?? 0) + 1);
        return { name, value, usual: [...n].sort((a, b) => b[1] - a[1])[0]?.[0] };
      }),
      one = sides.find((s) => s.usual) ?? sides[0],
      rest = sides.filter((s) => s !== one).map((s) => `${s.name}: ${s.value}`);
    suggest([
      {
        name: one.name,
        value: [one.value, one.usual].filter(Boolean).join(", "),
        means: [
          `Does ${one.value} do better than ${one.usual ?? "what we usually do"} as the ${one.name}? Everything but the ${one.name} stays the same.`,
          all().meanings[one.name]?.[one.value]?.means,
          rest.length && `In all of them, ${rest.join(", ")}.`,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ]);
    go(p.space.name, "~new");
  };
  /** What others do that hasn't been tried here, in a row and a column that aren't known to fail. */
  const tries = createMemo(() => {
    const g = guess(),
      fails = (w: Group) =>
        !!g &&
        Object.entries(w).some(([k, v]) => g({ [k]: v }).ads > 2 && g({ [k]: v }).sure < 0.35);
    return pairs()
      .filter(
        (c) => Object.keys(c.where).length > 1 && !c.videos.some((v) => v.layer !== "research"),
      )
      .filter((c) => who(c.where) > 1 && !fails(c.where))
      .sort((a, b) => who(b.where) - who(a.where))
      .slice(0, 2);
  });
  const title = () => {
    const best = [
      ...pairs().map((c) => c.where),
      ...m().axes.flatMap((a) => a.values.map((v): Group => ({ [a.name]: v }))),
    ]
      .flatMap((where) => {
        const x = did(where);
        return x?.g.call === "works" ? [{ where, ...x }] : [];
      })
      .sort((a, b) => b.g.sure - a.g.sure)[0];
    if (best)
      return `${Object.values(best.where).map(spoken).join(" with ")} works best, at ${best.says} ${best.from}`.replace(
        /^./,
        (c) => c.toUpperCase(),
      );
    if (!all().results.length)
      return all().posts?.length
        ? "Too few posts yet to say what works"
        : "No results yet, so nothing here is proven";
    return goal() ? "Nothing beats the goal for certain yet" : "Set a goal to see what works";
  };
  const Square = (c: { where: Group; row: number; col: number }) => {
    const x = () => (on("results") ? did(c.where) : undefined),
      made = () => (on("creative") ? has("creative", c.where).length : 0),
      others = () => (on("research") ? who(c.where) : 0),
      known = (): [string, string, string] =>
        x()
          ? [
              x()!.says,
              { works: "Works", not: "Doesn’t", early: "Not sure yet" }[x()!.g.call],
              LOOKS[x()!.g.call],
            ]
          : made()
            ? [`${made()}`, "made", "ours"]
            : others()
              ? [`${others()}`, others() === 1 ? "company" : "companies", "others"]
              : ["", "", ""];
    return (
      <button
        type="button"
        class={[
          "square",
          known()[2],
          { lit: !!at() && Object.keys(at()!).length > 0 && within(c.where, at()!) },
        ]}
        style={{ "grid-area": `${c.row + 2} / ${deep() + 1 + c.col}` }}
        aria-pressed={yes(same(at(), c.where))}
        aria-label={`${Object.values(c.where).map(spoken).join(", ")}: ${known()[0] ? known().slice(0, 2).join(" ") : "nothing yet"}`}
        onClick={() => pick(c.where)}
      >
        <Show when={known()[0]} fallback={<i />}>
          <b>{known()[0]}</b>
          <small>{known()[1]}</small>
        </Show>
        <Show when={tries().some((t) => same(t.where, c.where))}>
          <em>Try</em>
        </Show>
      </button>
    );
  };
  const sorts = createMemo(() => axes(everyone(all()))),
    [seen, setSeen] = createSignal<Research>(),
    /** the posts somebody starred, whether or not they're on the matrix */
    references = () => {
      const known = [...everyone(all()), ...all().left.research, ...all().loose];
      return all().liked.flatMap(
        (x) => (x.kind === "reference" && known.find((r) => r.id === x.title)) || [],
      );
    };
  return (
    <div class="scroll" onContextMenu={onPost(p.space, all)}>
      <Head space={p.space} tab="~learning">
        <Aim goal={all().goal} space={p.space} />
        <Watch watch={all().watch} space={p.space} />
        <Show when={here().apps}>
          <Accounts
            is={all().ads!}
            space={p.space}
            videos={all().creative.map((c) => [
              `${c.from.project.name}/${newest(c.video)!.file}`,
              [
                c.from.project.title,
                ...Object.entries(c.video.factors)
                  .filter(([k]) => k !== "size")
                  .map(([, v]) => spoken(v)),
              ].join(", "),
            ])}
          />
        </Show>
      </Head>
      <Adds space={p.space} />
      <Show when={seen()}>
        <Viewer
          space={p.space}
          of={references().some((r) => r.id === seen()!.id) ? references() : [seen()!]}
          at={seen()!}
          all={everyone(all())}
          known={all()}
          onAt={setSeen}
          onClose={() => setSeen()}
        />
      </Show>
      <div class={["learning", { open: !!at() || liked() }]} style={dragged("close")}>
        <Show
          when={every().length}
          fallback={
            <None>
              Nothing yet. What’s made here, how it did, and what others run all come together on
              this page.
              <Liking />
            </None>
          }
        >
          <section>
            <header>
              <Liking />
              <h2>{title()}</h2>
              <p>
                Tried {tried()} of{" "}
                {many(
                  pairs().length,
                  Object.keys(pairs()[0]?.where ?? {}).length > 1 ? "pair" : "value",
                )}
              </p>
            </header>
            <Frame
              m={m()}
              view={view()}
              onView={(v) => {
                setAt();
                setViews((x) => ({ ...x, [p.space.name]: v }));
              }}
              at={at()}
              onPick={pick}
              looks={looks}
              least={[104, 84, 60]}
              means={(name, value) => all().meanings[name]?.[value]?.means}
            >
              <For each={pairs()}>{(c) => <Square where={c.where} row={c.row} col={c.col} />}</For>
            </Frame>
            <fieldset class="layers" aria-label="Show">
              <For each={Object.keys(LAYERS) as Layer[]}>
                {(l) => (
                  <Chip
                    on={on(l)}
                    onPick={() =>
                      setOff((o) =>
                        o.includes(l) ? o.filter((x) => x !== l) : o.length < 2 ? [...o, l] : o,
                      )
                    }
                  >
                    {LAYERS[l]}{" "}
                    <small>
                      {all()[l].length + (l === "results" ? (all().posts?.length ?? 0) : 0)}
                    </small>
                  </Chip>
                )}
              </For>
            </fieldset>
          </section>
        </Show>
        <Show when={at() || liked()}>
          <Edge name="Width of what’s up close" before={2} makes={[undefined, "close"]} />
        </Show>
        <Show when={at()}>{(g) => <Close where={g()} />}</Show>
        <Show when={liked()}>
          <Starred />
        </Show>
      </div>
    </div>
  );

  /** Opens what's starred. */
  function Liking() {
    return (
      <Show when={!here().guest && !liked() && all().liked.length}>
        <Button
          icon="star"
          onClick={() => {
            setAt();
            setLiked(true);
          }}
        >
          Starred <small>{all().liked.length}</small>
        </Button>
      </Show>
    );
  }
  /** What people here starred, to make more like it. */
  function Starred() {
    return (
      <aside class="liked" aria-label="Starred" data-size="close">
        <header>
          <h2>Starred</h2>
          <IconButton icon="close" name="Close" onClick={() => setAt()} />
        </header>
        <div>
          <For
            each={all().liked.filter((x) => x.kind !== "reference")}
            keyed={(x) => `${x.kind}/${x.project}/${x.title}`}
          >
            {(x) => (
              <Kinds
                is={x().kind}
                star={
                  <Star
                    space={p.space}
                    known={all()}
                    is={x().kind}
                    what={[x().project, x().title]}
                  />
                }
              >
                <Show when={x().project}>
                  <h3>{x().title}</h3>
                </Show>
                <Show when={x().text}>
                  <p>{x().text}</p>
                </Show>
                <span class="mix">
                  <Names
                    of={called(x().factors, every().length ? m().axes : sorts())}
                    all={every().length ? m().axes : sorts()}
                  />
                </span>
                <footer>
                  <Button
                    onClick={() =>
                      x().project ? go(p.space.name, x().project) : setAt(x().factors)
                    }
                  >
                    {x().project ? "See the report" : "See what’s known"}
                  </Button>
                  <Button
                    onClick={() =>
                      ideate(
                        x().factors,
                        x().project && [x().title, x().text].filter(Boolean).join(". "),
                      )
                    }
                  >
                    Ideate
                  </Button>
                  <Show when={Object.keys(x().factors).length}>
                    <Button onClick={() => test(x().factors)}>Test this</Button>
                  </Show>
                </footer>
              </Kinds>
            )}
          </For>
        </div>
        <Show when={references().length}>
          <Posts
            space={p.space}
            title="References"
            of={references()}
            all={everyone(all())}
            out={(r) => isOut(all(), r)}
            onOpen={setSeen}
          />
        </Show>
      </aside>
    );
  }

  /** One square, a row, or everything, up close: the strongest first. */
  function Close(c: { where: Group }) {
    const [shown, setShown] = createSignal<Research>(),
      g = () => guess()?.(c.where),
      made = () => has("creative", c.where) as Made[],
      others = () =>
        (has("research", c.where) as Research[])
          .filter((r) => r.picture)
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
      asked = () => all().asked.filter((e) => within(e.factors, c.where)),
      /** its videos as ads, the best first; one that has sold nothing says so */
      ads = () =>
        (has("results", c.where) as Result[])
          .flatMap((r) => {
            const n = goal()!.of(r);
            if (!n) return [];
            const [got, from] = n,
              x = got ? (goal()!.low ? from / got : got / from) : undefined;
            return {
              ...r,
              by: x === undefined ? Number.NEGATIVE_INFINITY : goal()!.low ? -x : x,
              says: x === undefined ? "None yet" : goal()!.say(x),
            };
          })
          .sort((a, b) => b.by - a.by)
          .slice(0, 12),
      names = () => called(c.where, m().axes),
      posted = () =>
        (all().posts ?? [])
          .filter((x) => within(x.factors, c.where))
          .sort((a, b) => (b.times ?? 0) - (a.times ?? 0)),
      /** what can still go with it: only values that something here has together with it */
      more = () => {
        const has = every().filter((x) => within(x.factors, c.where));
        return m()
          .axes.filter((a) => !(a.name in c.where))
          .map((a) => ({
            ...a,
            values: a.values.filter((v) => has.some((x) => x.factors[a.name] === v)),
          }))
          .filter((a) => a.values.length);
      },
      means = () => {
        const [only, more] = names();
        return only && !more && all().meanings[only.name]?.[only.value]?.means;
      };
    return (
      <aside aria-label="Up close" data-size="close">
        <header>
          <Show when={names().length} fallback={<h2>Everything</h2>}>
            <span class="mix">
              <Names
                of={names()}
                all={m().axes}
                onOut={(name) => {
                  const { [name]: _, ...left } = c.where;
                  setAt(Object.keys(left).length ? left : undefined);
                }}
              />
              <Show when={more().length}>
                <Pop button={(id) => <IconButton icon="plus" name="Add a factor" opens={id} />}>
                  <div class="more">
                    <For each={more()}>
                      {(a) => (
                        <section>
                          <h3>{a.name}</h3>
                          <div class="mix">
                            <For each={a.values}>
                              {(v) => (
                                <button
                                  type="button"
                                  class={["tone", tone(m().axes, a.name)]}
                                  onClick={(e) => {
                                    e.currentTarget
                                      .closest<HTMLElement>("[popover]")
                                      ?.hidePopover();
                                    setAt({ ...c.where, [a.name]: v });
                                  }}
                                >
                                  {spoken(v)}
                                </button>
                              )}
                            </For>
                          </div>
                        </section>
                      )}
                    </For>
                  </div>
                </Pop>
              </Show>
            </span>
          </Show>
          <IconButton icon="close" name="Close" onClick={() => setAt()} />
        </header>
        <Show when={names().length}>
          <Star space={p.space} known={all()} is="pattern" what={mix(c.where)} />
        </Show>
        <Show when={means()}>
          <p>{means()}</p>
        </Show>
        <Show when={g()?.ads ? g() : undefined}>
          {(x) => (
            <Part title={`${goal()!.say(x().at)} ${goal()!.short}`}>
              <Bar goal={goal()!} guess={x()} most={1} />
              <small>
                {many(x().ads, "video")}, for a goal of {goal()!.say(goal()!.at)}
              </small>
            </Part>
          )}
        </Show>
        <For each={m().axes.filter((a) => !(a.name in c.where))}>
          {(a) => {
            const lines = () =>
                a.values
                  .map((v) => {
                    const where = { ...c.where, [a.name]: v };
                    return {
                      v,
                      where,
                      g: guess()?.(where),
                      made: has("creative", where).length,
                      others: who(where),
                    };
                  })
                  .filter((l) => l.g?.ads || l.made || l.others)
                  .sort(
                    (x, y) =>
                      (y.g?.ads ? y.g.sure : -1) - (x.g?.ads ? x.g.sure : -1) ||
                      y.made - x.made ||
                      y.others - x.others,
                  ),
              most = () => Math.max(1, ...lines().map((l) => Math.max(l.made, l.others)));
            return (
              <Show when={lines().length > 1 && (most() > 1 || lines()[0].g?.ads)}>
                <Part title={a.name} class={`split ${tone(m().axes, a.name)}`}>
                  <For each={lines()}>
                    {(l) => (
                      <button
                        type="button"
                        title={[
                          l.made && `${l.made} made here`,
                          l.others &&
                            `${l.others} ${l.others === 1 ? "company runs" : "companies run"} it`,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                        onClick={() => setAt(l.where)}
                      >
                        <span>{spoken(l.v)}</span>
                        <Show
                          when={l.g?.ads}
                          fallback={
                            <>
                              <span class="many">
                                <Show when={l.made}>
                                  <i style={{ width: `${(l.made / most()) * 100}%` }} />
                                </Show>
                                <Show when={l.others}>
                                  <i
                                    class="others"
                                    style={{ width: `${(l.others / most()) * 100}%` }}
                                  />
                                </Show>
                              </span>
                              <small>{l.made || l.others}</small>
                            </>
                          }
                        >
                          <Bar goal={goal()!} guess={l.g!} most={1} />
                          <small>{goal()!.say(l.g!.at)}</small>
                        </Show>
                      </button>
                    )}
                  </For>
                </Part>
              </Show>
            );
          }}
        </For>
        <Show when={made().length}>
          <Part title="Made here" n={made().length}>
            <div class="works">
              <For each={made()}>
                {(x) => (
                  <button
                    type="button"
                    data-tip={x.from.project.title}
                    onClick={() => go(p.space.name, x.from.project.name, x.video.id)}
                  >
                    <img src={still(x.from, x.video)} alt="" />
                    <Show when={x.video.standing === "approved"}>
                      <Icon name="check" />
                    </Show>
                  </button>
                )}
              </For>
            </div>
          </Part>
        </Show>
        <Show when={goal() && has("results", c.where).length}>
          <Part title="How each did" n={has("results", c.where).length}>
            <For each={ads()}>
              {(r) => (
                <Row
                  title={r.name}
                  says={[r.runs && many(r.runs, "ad"), r.factors.network]
                    .filter(Boolean)
                    .join(" on ")}
                >
                  <span class="did">{r.says}</span>
                </Row>
              )}
            </For>
          </Part>
        </Show>
        <Show when={posted().length}>
          <Part title="How each did as a post" n={posted().length}>
            <Show when={!g()?.ads && did(c.where)}>
              {(x) => (
                <p>
                  {x().says} {x().from}.{" "}
                  {x().g.call === "early" ? "That’s too few to be sure." : ""}
                </p>
              )}
            </Show>
            <For each={posted().slice(0, 12)}>
              {(x) => (
                <Row
                  lead={<AppLogo of={x.on} />}
                  title={x.text || x.on}
                  says={x.says}
                  opens="Open the post"
                  onOpen={() => window.open(x.url, "_blank", "noopener")}
                />
              )}
            </For>
          </Part>
        </Show>
        <Show when={asked().length}>
          <Part title="What people asked for" n={asked().length}>
            <For each={asked().slice(0, 6)}>
              {(e) => (
                <div class="asked">
                  <Comment who={e.who} text={e.text} />
                  <p>{e.did.at(-1)}</p>
                </div>
              )}
            </For>
          </Part>
        </Show>
        <Show when={others().length}>
          <Part title="Others" n={others().length}>
            <div class="works">
              <For each={others()}>
                {(r) => (
                  <figure>
                    <button
                      type="button"
                      aria-label={`Open ${r.who}: ${r.text.slice(0, 80)}`}
                      onClick={() => setShown(r)}
                    >
                      <img src={pic(r)} alt="" />
                    </button>
                    <figcaption>
                      <b>{r.who}</b>
                      {r.says}
                    </figcaption>
                  </figure>
                )}
              </For>
            </div>
          </Part>
        </Show>
        <Show when={shown()}>
          <Viewer
            space={p.space}
            of={others()}
            at={shown()!}
            all={all().research}
            known={all()}
            onAt={setShown}
            onClose={() => setShown()}
          />
        </Show>
        <Show when={names().length}>
          <span class="does">
            <Button onClick={() => ideate(c.where)}>Ideate</Button>
            <Button onClick={() => test(c.where)}>Test this</Button>
          </span>
        </Show>
      </aside>
    );
  }
}
/** Against the goal, which is the line in the middle: to the right of it is better, and gray isn't certain yet. */
const Bar = (p: { goal: Goal; guess: Guess; most: number }) => {
  const far = () => {
    const x = Math.log(p.goal.low ? p.goal.at / p.guess.at : p.guess.at / p.goal.at) / p.most;
    return Math.max(-1, Math.min(1, x)) * 50;
  };
  return (
    <span class={["bar", LOOKS[p.guess.call]]} aria-hidden="true">
      <i style={{ left: `${50 + Math.min(0, far())}%`, width: `${Math.abs(far())}%` }} />
    </span>
  );
};
/** What counts as working here, which every result is judged by. */
const Aim = (p: { goal?: string; space: Space }) => {
  const is = () => goalOf(p.goal);
  return (
    <Pop
      button={(id) => (
        <Button opens={id}>{is() ? `${is()!.say(is()!.at)} ${is()!.short}` : "Set a goal"}</Button>
      )}
    >
      <form
        class="ask"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget as HTMLFormElement),
            goal = `${f.get("name")} ${f.get("at")}`;
          (e.currentTarget as HTMLElement).closest<HTMLElement>("[popover]")?.hidePopover();
          void act(set("goal", goalOf(goal) ? goal : undefined, p.space.name, "space.md"));
        }}
      >
        <Field name="What counts">
          <select name="name">
            <For each={goals}>
              {(g) => (
                <option value={g} selected={g === is()?.name}>
                  {g[0].toUpperCase() + g.slice(1)}
                </option>
              )}
            </For>
          </select>
        </Field>
        <Field name="The goal">
          <input
            name="at"
            autocomplete="off"
            placeholder="28, or 1.2%"
            value={/[\d.]+%?$/.exec(p.goal ?? "")?.[0] ?? ""}
          />
        </Field>
        <Button kind="main" submit>
          Save
        </Button>
      </form>
    </Pop>
  );
};
/** The accounts this space's videos run on and are posted from, and which video each ad or post is, where nothing says. */
const Accounts = (p: { is: Ads; space: Space; videos: [file: string, says: string][] }) => {
  const [choices, setChoices] = createSignal<Ads["accounts"]>(),
    networks = () => here().apps!.filter((a) => Object.hasOwn(NETWORKS, a.id)),
    picked = () => p.space.lists.ads ?? [],
    name = (id: string) =>
      [...p.is.accounts, ...(choices() ?? [])].find((a) => a.id === id)?.name ?? id,
    left = () => (choices() ?? []).filter((a) => !picked().includes(a.id)),
    again = () => change(p.space.name, "ads", { args: ["read"] }),
    put = (l: string[]) =>
      act(
        set("ads", l.length ? `[${l.join(", ")}]` : undefined, p.space.name, "space.md").then(
          again,
        ),
      );
  return (
    <Pop
      class="watching"
      button={(id) => (
        <Button icon="money" opens={id} tip="Where videos are posted, and results come from">
          {picked().length ? many(picked().length, "account") : "Accounts"}
        </Button>
      )}
    >
      <Show when={p.is.error}>
        <p role="alert">{p.is.error}</p>
      </Show>
      <For each={picked()}>
        {(a) => (
          <Row
            title={name(a)}
            says={
              p.is.read
                ? `Read ${new Date(p.is.read).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}`
                : "Not read yet"
            }
          >
            <IconButton
              icon="close"
              name={`Stop using ${name(a)}`}
              onClick={() => void put(picked().filter((x) => x !== a))}
            />
          </Row>
        )}
      </For>
      <Show
        when={networks().length}
        fallback={
          <>
            <p>
              Videos are posted to TikTok, Instagram and others, and results come from there and
              from Meta Ads, TikTok Ads or Google Ads, once one is connected.
            </p>
            <Button icon="plug" onClick={() => go("~settings", "apps")}>
              Open apps
            </Button>
          </>
        }
      >
        <Show
          when={choices()}
          fallback={
            <Button
              onClick={() =>
                void act(ask(p.space.name, "ads").then((r) => void setChoices(r.choices)))
              }
            >
              {picked().length ? "Add another" : "Choose this space’s accounts"}
            </Button>
          }
        >
          <For each={left()} fallback={<p>There are no others to choose.</p>}>
            {(a) => (
              <Row
                title={a.name}
                says={here().apps!.find((x) => a.id.startsWith(`${x.id}/`))?.name}
              >
                <Button
                  onClick={() => {
                    void put([...picked(), a.id]);
                    setChoices();
                  }}
                >
                  Use
                </Button>
              </Row>
            )}
          </For>
        </Show>
      </Show>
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
      <Show when={picked().length}>
        <Button onClick={() => void act(again())}>Read again</Button>
      </Show>
    </Pop>
  );
};
/** Whose posts and ads are the research. */
const Watch = (p: { watch: string[]; space: Space }) => {
  const job = () => here().jobs.find((j) => j.space === p.space.name && j.args[0] === "research"),
    put = (l: string[]) =>
      set("watch", l.length ? `[${l.join(", ")}]` : undefined, p.space.name, "space.md"),
    start = () => ask(p.space.name, "research");
  return (
    <Pop
      class="watching"
      button={(id) => (
        <Button icon="eye" opens={id} tip="Whose ads are the research">
          {busy(job())
            ? "Researching"
            : p.watch.length
              ? `Watching ${p.watch.length}`
              : "Watch others"}
        </Button>
      )}
    >
      <Show when={job()?.state === "failed" || busy(job())}>
        <p role="status">{job()!.said.split("\n\n").at(-1) || "Starting"}</p>
      </Show>
      <For each={p.watch}>
        {(w) => (
          <Row title={w.replace(/^https?:\/\/(www\.)?/, "")}>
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
      <Show when={p.watch.length && !busy(job())}>
        <Button onClick={() => void act(start())}>Look again</Button>
      </Show>
    </Pop>
  );
};
