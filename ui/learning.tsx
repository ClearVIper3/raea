// What a space has learned: one matrix of its factors on three sheets, one behind another. The first is what others run,
// the next what's been made here, and the last what worked. They're all the same grid, so a square is in the same place on
// each, and one that's empty shows what's on the sheet beneath. A sheet that has nothing yet asks for what it needs.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  FACTS,
  goalOf,
  judge,
  judgePosts,
  type Goal,
  type Guess,
  type Research,
  type Result,
} from "../sdk/edit/learned.ts";
import type { Video } from "../sdk/edit/review.ts";
import {
  changed,
  here,
  type Loaded,
  load,
  kind,
  newest,
  of,
  type Space,
  steady,
  still,
} from "./api.ts";
import { arrange, axes, called, many, same, spoken, tone, type View, within } from "./arrange.ts";
import { Comment } from "./comment.tsx";
import { go } from "./main.tsx";
import { Frame, type Group } from "./matrix.tsx";
import { Accounts, Goal as Aim, looking, Watched } from "./setup.tsx";
import { Whom } from "./subject.tsx";
import { Adds } from "./adds.tsx";
import { suggest } from "./new.tsx";
import { everyone, Group as Posts, isOut, onPost, pic, Viewer } from "./posts.tsx";
import { Kinds, mix, Star } from "./kinds.tsx";
import {
  AppLogo,
  Button,
  dragged,
  Edge,
  Icon,
  IconButton,
  Names,
  Part,
  Pop,
  Row,
  yes,
} from "./parts.tsx";
import { Head } from "./space.tsx";

/** The sheets, from the one everything starts on. */
const LAYERS = {
  research: "What others run",
  creative: "What we’ve made",
  results: "What worked",
} as const;
const ORDER = Object.keys(LAYERS) as Layer[];
/** How a call looks. */
const LOOKS = { works: "wins", not: "fails", early: "early" } as const;
type Layer = keyof typeof LAYERS;
type Made = { factors: Group; layer: "creative"; video: Video; from: Loaded };
/* what's been filtered stays as it was left, for each space */
const [views, setViews] = createSignal<Record<string, View>>({}),
  [fronts, setFronts] = createSignal<Record<string, Layer>>({});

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
    [at, open] = createSignal<Group>(),
    [liked, setLiked] = createSignal(false),
    /** one thing at a time is up close: a square, or what's starred */
    setAt = (g?: Group) => {
      setLiked(false);
      open(g);
    };
  const every = createMemo(() => [...all().creative, ...all().results, ...all().research]),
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
    who = (g: Group) => new Set((has("research", g) as Research[]).map((r) => r.who)).size;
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
  const best = () => {
    const x = [
      ...pairs().map((c) => c.where),
      ...m().axes.flatMap((a) => a.values.map((v): Group => ({ [a.name]: v }))),
    ]
      .flatMap((where) => {
        const x = did(where);
        return x?.g.call === "works" ? [{ where, ...x }] : [];
      })
      .sort((a, b) => b.g.sure - a.g.sure)[0];
    return (
      x &&
      `${Object.values(x.where).map(spoken).join(" with ")} works best, at ${x.says} ${x.from}`.replace(
        /^./,
        (c) => c.toUpperCase(),
      )
    );
  };
  const waiting = () => all().proposed.research.length,
    /** whether a sheet has something to show */
    any = (l: Layer) =>
      l === "results" ? all().results.length + (all().posts?.length ?? 0) > 0 : all()[l].length > 0,
    /** and whether what's on it can be told apart by anything yet */
    laid = () => m().column !== undefined,
    /** the furthest sheet with something on it that's worth looking at first */
    front = (): Layer =>
      fronts()[p.space.name] ??
      (any("results") ? "results" : any("creative") && laid() ? "creative" : "research"),
    behind = () => {
      const l = front();
      return l === "research"
        ? ORDER
        : l === "creative"
          ? (["creative", "research", "results"] as Layer[])
          : [...ORDER].reverse();
    },
    /** what a sheet comes to, in a line */
    comes = (l: Layer): string => {
      if (l === "research") {
        if (looking(p.space)) return "Looking now";
        const n = new Set(all().research.map((r) => r.who)).size;
        return any(l)
          ? `${many(all().research.length, "post")} from ${many(n, "brand")}`
          : waiting()
            ? `${many(waiting(), "post")} to look through`
            : "Start here";
      }
      if (l === "creative")
        return any(l)
          ? laid()
            ? `${tried()} of ${many(pairs().length, "square")} tried`
            : many(all().creative.length, "video")
          : "Opens with your first video";
      if (any(l)) return best() ?? (goal() ? "Too early to call a winner" : "Say what counts");
      return any("creative")
        ? goal()
          ? "Waiting for results"
          : "Say what counts"
        : "Opens once something runs";
    },
    shut = (l: Layer) =>
      !any(l) && (l === "creative" ? !any("research") : l === "results" && !any("creative"));
  /** The picture on a square of a sheet: the best post of others, or the newest video made here. */
  const shows = (l: Layer, g: Group) => {
    if (l === "research") {
      const top = (has("research", g) as Research[])
        .filter((r) => r.picture)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
      return top && pic(top);
    }
    const x = (has("creative", g) as Made[]).at(-1);
    return x && still(x.from, x.video);
  };
  const Square = (c: { where: Group; row: number; col: number }) => {
    const l = front(),
      x = () => (l === "results" ? did(c.where) : undefined),
      n = () => (l === "research" ? who(c.where) : has(l, c.where).length),
      on = () => (l === "results" ? !!x() : n() > 0),
      /** what's on it, or else what's on the sheet beneath, faintly */
      picture = () =>
        l !== "results" && on()
          ? shows(l, c.where)
          : l === "creative"
            ? shows("research", c.where)
            : l === "results"
              ? shows("creative", c.where)
              : undefined,
      says = () =>
        x()
          ? { works: "Works", not: "Doesn’t", early: "Not sure yet" }[x()!.g.call]
          : on()
            ? many(n(), l === "research" ? "brand" : "video")
            : "",
      next = () => l === "creative" && tries().some((t) => same(t.where, c.where));
    return (
      <button
        type="button"
        class={[
          "square",
          x() ? LOOKS[x()!.g.call] : on() ? "ours" : "",
          {
            through: !on() && !!picture(),
            lit: !!at() && Object.keys(at()!).length > 0 && within(c.where, at()!),
          },
        ]}
        style={{ "grid-area": `${c.row + 2} / ${deep() + 1 + c.col}` }}
        aria-pressed={yes(same(at(), c.where))}
        aria-label={`${Object.values(c.where).map(spoken).join(", ")}: ${[x()?.says, says() || "nothing yet"].filter(Boolean).join(" ")}`}
        onClick={() => pick(c.where)}
      >
        <Show when={picture()}>{(src) => <img src={src()} alt="" loading="lazy" />}</Show>
        <Show when={x()}>{(d) => <b>{d().says}</b>}</Show>
        <Show when={on()}>
          <small>{says()}</small>
        </Show>
        <Show when={next()}>
          <em>Try this</em>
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
  const names = () =>
    all().creative.map((c): [string, string] => [
      `${c.from.project.name}/${newest(c.video)!.file}`,
      [
        c.from.project.title,
        ...Object.entries(c.video.factors)
          .filter(([k]) => k !== "size")
          .map(([, v]) => spoken(v)),
      ].join(", "),
    ]);
  return (
    <div class="scroll" onContextMenu={onPost(p.space, all)}>
      <Head space={p.space} tab="~learning" />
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
        <div class="sheets">
          <For each={ORDER}>
            {(l) => (
              <section
                class={{ front: front() === l, shut: shut(l) }}
                style={{ "--back": behind().indexOf(l) }}
                aria-label={LAYERS[l]}
              >
                <Show
                  when={front() === l}
                  fallback={
                    <button
                      type="button"
                      onClick={() => {
                        setAt();
                        setFronts((x) => ({ ...x, [p.space.name]: l }));
                      }}
                    >
                      <Name of={l} />
                    </button>
                  }
                >
                  <header>
                    <Name of={l} />
                    <Tools of={l} />
                  </header>
                  <Show
                    when={any(l) || l === "creative" ? laid() : false}
                    fallback={<Begin of={l} />}
                  >
                    <Frame
                      m={m()}
                      view={view()}
                      onView={(v) => {
                        setAt();
                        setViews((x) => ({ ...x, [p.space.name]: v }));
                      }}
                      at={at()}
                      onPick={pick}
                      least={[104, 96, 72]}
                      means={(name, value) => all().meanings[name]?.[value]?.means}
                    >
                      <For each={pairs()}>
                        {(c) => <Square where={c.where} row={c.row} col={c.col} />}
                      </For>
                    </Frame>
                  </Show>
                </Show>
              </section>
            )}
          </For>
        </div>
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

  /** A sheet's name, what it comes to, and how much of the grid is filled on it. */
  function Name(n: { of: Layer }) {
    const full = (g: Group) => (n.of === "results" ? !!did(g) : has(n.of, g).length > 0);
    return (
      <>
        <Show when={shut(n.of)}>
          <Icon name="lock" />
        </Show>
        <h2>{LAYERS[n.of]}</h2>
        <p>{comes(n.of)}</p>
        <Show when={laid() && front() !== n.of && m().rows < 12}>
          <span
            class="small"
            aria-hidden="true"
            style={{ "grid-template-columns": `repeat(${m().columns.length}, 6px)` }}
          >
            <For each={pairs()}>{(c) => <i class={{ on: full(c.where) }} />}</For>
          </span>
        </Show>
      </>
    );
  }
  /** What a sheet goes by, to look at or change. While it's still asked for on the sheet, it isn't here too. */
  function Tools(t: { of: Layer }) {
    return (
      <span class="does">
        <Show when={!here().guest}>
          <Show when={t.of === "research" && any("research")}>
            <Adds space={p.space}>
              {(says, look) => <Button onClick={look}>{says} to add</Button>}
            </Adds>
            <Pop
              class="watching"
              button={(id) => (
                <Button kind="ghost" class="who" opens={id} tip="Who’s watched">
                  <For each={(p.space.watching ?? []).slice(0, 4)}>
                    {(w) => <Whom space={p.space} of={w} />}
                  </For>
                  <Icon name="plus" />
                </Button>
              )}
            >
              <Watched watch={all().watch} space={p.space} />
            </Pop>
          </Show>
          <Show when={t.of === "results" && any("results")}>
            <Pop
              class="aiming"
              button={(id) => (
                <Button kind="ghost" icon="target" opens={id}>
                  {goal() ? `${goal()!.say(goal()!.at)} ${goal()!.short}` : "Say what counts"}
                </Button>
              )}
            >
              <Aim goal={all().goal} space={p.space} />
            </Pop>
            <Show when={here().apps}>
              <Pop
                class="watching"
                button={(id) => <IconButton icon="plug" name="Where they run" opens={id} />}
              >
                <Accounts is={all().ads!} space={p.space} videos={names()} />
              </Pop>
            </Show>
          </Show>
          <Show when={all().liked.length}>
            <IconButton
              icon="star"
              name={`Starred, ${all().liked.length}`}
              on={liked()}
              onClick={() => {
                const was = liked();
                setAt();
                setLiked(!was);
              }}
            />
          </Show>
        </Show>
      </span>
    );
  }
  /** A sheet with nothing to lay out yet: what it's for, over the grid it'll be, and the one thing it needs. */
  function Begin(b: { of: Layer }) {
    const Card = (c: { title: string; says?: JSX.Element; children?: JSX.Element }) => (
      <div class="card">
        <h2>{c.title}</h2>
        <Show when={c.says}>
          <p>{c.says}</p>
        </Show>
        <Show when={!here().guest}>{c.children}</Show>
      </div>
    );
    /** the grid as it'll be: with what's waiting to go on it, where there is any, or what's on the sheet beneath */
    const ghosts = (): (string | undefined)[] => {
      const from =
        b.of === "research"
          ? all().proposed.research.flatMap((r) => (r.picture ? [pic(r)] : []))
          : all().creative.flatMap((x) => still(x.from, x.video) ?? []);
      // a picture is there once, and the rest of the grid stays open
      return Array.from({ length: 24 }, (_, i) => from[i]);
    };
    return (
      <div class={["begin", { moving: b.of === "research" && looking(p.space) }]}>
        <div aria-hidden="true">
          <For each={ghosts()}>{(src) => <i>{src && <img src={src} alt="" />}</i>}</For>
        </div>
        <Show when={b.of === "research"}>
          <Show
            when={waiting() && !looking(p.space)}
            fallback={
              <Card
                title={
                  looking(p.space) ? "Reading what they run" : "Who do you want to learn from?"
                }
                says={
                  looking(p.space)
                    ? undefined
                    : "Name a competitor, or anyone whose videos you admire. raea reads what they run and sorts it by what it has in common."
                }
              >
                <Watched watch={all().watch} space={p.space} />
              </Card>
            }
          >
            <Adds space={p.space}>
              {(says, look, every) => (
                <Card
                  title={`${many(waiting(), "post")} found`}
                  says={`Keep the ones worth learning from. They come with ${says.split(" and ")[1] ?? "what they have in common"}, which become the rows and columns here.`}
                >
                  <span class="does">
                    <Button kind="main" onClick={look}>
                      Look through
                    </Button>
                    <Button kind="ghost" onClick={every}>
                      Keep them all
                    </Button>
                  </span>
                </Card>
              )}
            </Adds>
          </Show>
        </Show>
        <Show when={b.of === "creative"}>
          <Card
            title={any("creative") ? "Make another version" : "Make the first one"}
            says={
              any("creative")
                ? "Change one thing, like the opening or the offer. Each thing you change becomes a row or a column here."
                : "Every version you make takes a square here, by what’s different about it."
            }
          >
            <Button kind="main" onClick={() => go(p.space.name, "~new")}>
              New project
            </Button>
          </Card>
        </Show>
        <Show when={b.of === "results"}>
          <Card
            title={goal() ? "Where do they run?" : "What does working mean here?"}
            says={
              goal()
                ? `Then every square is judged by ${goal()!.say(goal()!.at)} ${goal()!.short}.`
                : "Pick the one number that matters most. Every square is judged by it."
            }
          >
            <Show when={goal()} fallback={<Aim goal={all().goal} space={p.space} />}>
              <Show
                when={here().apps}
                fallback={
                  <p>
                    Put what your ads did in <b>results.csv</b>, in this space’s folder.
                  </p>
                }
              >
                <Accounts is={all().ads!} space={p.space} videos={names()} />
              </Show>
            </Show>
          </Card>
        </Show>
      </div>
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
                    kind="ghost"
                    onClick={() =>
                      ideate(
                        x().factors,
                        x().project && [x().title, x().text].filter(Boolean).join(". "),
                      )
                    }
                  >
                    Talk it through
                  </Button>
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
          <Show when={names().length}>
            <Star space={p.space} known={all()} is="pattern" what={mix(c.where)} bare />
          </Show>
          <IconButton icon="close" name="Close" onClick={() => setAt()} />
        </header>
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
        <Show when={made().length}>
          <Part title="What we’ve made" n={made().length}>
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
          <Part title="What others run" n={others().length}>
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
            <Button kind="main" onClick={() => test(c.where)}>
              Make this
            </Button>
            <Button kind="ghost" onClick={() => ideate(c.where)}>
              Talk it through
            </Button>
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
