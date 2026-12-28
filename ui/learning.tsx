// What a space has learned: one matrix of its factors, in three layers. A square says the strongest thing known of it, and
// opening one, or a row, takes it apart: how it did, what was made, what people asked for, and what others run.
import { createMemo, createSignal, For, Show } from "solid-js";
import { goalOf, goals, judge, type Goal, type Guess, type Research } from "../sdk/edit/learned.ts";
import type { Video } from "../sdk/edit/review.ts";
import {
  ask,
  busy,
  changed,
  file,
  here,
  type Loaded,
  load,
  newest,
  of,
  type Space,
  set,
  still,
} from "./api.ts";
import { arrange, axes, called, many, same, spoken, tone, type View, within } from "./arrange.ts";
import { Comment } from "./comment.tsx";
import { go } from "./main.tsx";
import { Filter, type Group } from "./matrix.tsx";
import { suggest } from "./new.tsx";
import { act, dragged, Edge, Icon, IconButton, Names, Pop, yes } from "./parts.tsx";
import { Head } from "./space.tsx";

const LAYERS = { research: "Research", creative: "Creative", results: "Results" } as const;
/** How a call looks. */
const LOOKS = { works: "wins", not: "fails", early: "early" } as const;
type Layer = keyof typeof LAYERS;
type Made = { factors: Group; layer: "creative"; video: Video; from: Loaded };
/* what's been filtered stays as it was left, for each space */
const [views, setViews] = createSignal<Record<string, View>>({});

export function Learning(p: { space: Space }) {
  const all = createMemo(async () => {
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
            .filter((v) => newest(v))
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
    }),
    [off, setOff] = createSignal<Layer[]>([]),
    [at, setAt] = createSignal<Group>();
  const on = (l: Layer) => !off().includes(l),
    every = createMemo(() => [...all().creative, ...all().results, ...all().research]),
    goal = () => goalOf(all().goal),
    guess = createMemo(() => {
      const g = goal();
      return g && judge(all().results, g);
    });
  /** At first, the two factors that say the most: on most of what there is, with values that come up again. */
  const first = (): View => {
      const a = axes(every()),
        worth = (name: string, values: string[]) => {
          const n = every().filter((x) => x.factors[name] !== undefined).length;
          return n * (1 - values.length / Math.max(n, 1)) * (values.length > 8 ? 0.3 : 1);
        },
        two = [...a].sort((x, y) => worth(y.name, y.values) - worth(x.name, x.values)).slice(0, 2);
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
    const g = guess(),
      best =
        g &&
        pairs()
          .map((c) => ({ c, g: g(c.where) }))
          .filter((x) => x.g.call === "works")
          .sort((a, b) => b.g.sure - a.g.sure)[0];
    if (best)
      return `${Object.values(best.c.where).map(spoken).join(" with ")} works best, at ${goal()!.say(best.g.at)} ${goal()!.short}`.replace(
        /^./,
        (c) => c.toUpperCase(),
      );
    if (!all().results.length) return "No results yet, so nothing here is proven";
    return goal() ? "Nothing beats the goal for certain yet" : "Set a goal to see what works";
  };
  const Square = (c: { where: Group; row: number; col: number }) => {
    const g = () => (on("results") ? guess()?.(c.where) : undefined),
      made = () => (on("creative") ? has("creative", c.where).length : 0),
      others = () => (on("research") ? who(c.where) : 0),
      known = (): [string, string, string] =>
        g()?.ads
          ? [
              goal()!.say(g()!.at),
              { works: "Works", not: "Doesn’t", early: "Not sure yet" }[g()!.call],
              LOOKS[g()!.call],
            ]
          : made()
            ? [`${made()}`, "made", "made"]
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
  const Heading = (h: { name?: string; where: Group; area?: string; value: string }) => (
    <button
      type="button"
      class={["tone", h.name ? tone(m().axes, h.name) : "all"]}
      style={{ "grid-area": h.area }}
      title={h.name && all().meanings[h.name]?.[h.value]?.means}
      aria-pressed={yes(same(at(), h.where))}
      onClick={() => pick(h.where)}
    >
      <span>{spoken(h.value)}</span>
    </button>
  );
  return (
    <div class="scroll">
      <Head space={p.space} tab="~learning">
        <Aim goal={all().goal} space={p.space} />
        <Watch watch={all().watch} space={p.space} />
      </Head>
      <Show
        when={every().length}
        fallback={
          <p class="none page">
            Nothing yet. What’s made here, how it did, and what others run all come together on this
            page.
          </p>
        }
      >
        <div class={["learning", { open: !!at() }]} style={dragged("close")}>
          <section>
            <header>
              <h2>{title()}</h2>
              <p>
                Tried {tried()} of{" "}
                {many(
                  pairs().length,
                  Object.keys(pairs()[0]?.where ?? {}).length > 1 ? "pair" : "value",
                )}
              </p>
            </header>
            <div
              class="matrix"
              style={{
                "grid-template-columns": `repeat(${deep()}, minmax(${deep() > 1 ? 104 : 148}px, auto)) repeat(${Math.max(1, m().columns.length)}, minmax(84px, 1fr))`,
                "grid-template-rows": `auto repeat(${Math.max(1, m().rows)}, minmax(60px, 112px))`,
              }}
            >
              <div class="corner" style={{ "grid-area": `1 / 1 / 2 / ${deep() + 1}` }}>
                <Show when={m().axes.length}>
                  <Filter
                    axes={m().axes}
                    view={view()}
                    onView={(v) => {
                      setAt();
                      setViews((x) => ({ ...x, [p.space.name]: v }));
                    }}
                  />
                </Show>
                <Heading where={{}} value="Everything" />
              </div>
              <For each={m().columns}>
                {(value, i) => (
                  <div class="column" style={{ "grid-area": `1 / ${deep() + 1 + i()}` }}>
                    <Show when={looks(m().column.name, value)}>
                      <img src={looks(m().column.name, value)} alt="" />
                    </Show>
                    <Heading
                      name={m().column.name}
                      where={{ [m().column.name]: value }}
                      value={value}
                    />
                  </div>
                )}
              </For>
              <For each={m().side}>
                {(level, l) => (
                  <For each={level}>
                    {(h) => (
                      <Heading
                        name={h.name}
                        where={h.where}
                        value={h.value}
                        area={`${h.at + 2} / ${l() + 1} / ${h.at + 2 + h.size} / ${l() + 2}`}
                      />
                    )}
                  </For>
                )}
              </For>
              <For each={pairs()}>{(c) => <Square where={c.where} row={c.row} col={c.col} />}</For>
            </div>
            <fieldset class="layers" aria-label="Show">
              <For each={Object.keys(LAYERS) as Layer[]}>
                {(l) => (
                  <button
                    type="button"
                    class="chip"
                    aria-pressed={yes(on(l))}
                    onClick={() =>
                      setOff((o) =>
                        o.includes(l) ? o.filter((x) => x !== l) : o.length < 2 ? [...o, l] : o,
                      )
                    }
                  >
                    {LAYERS[l]} <small>{all()[l].length}</small>
                  </button>
                )}
              </For>
            </fieldset>
          </section>
          <Show when={at()}>
            <Edge name="Width of what’s up close" before={2} makes={[undefined, "close"]} />
          </Show>
          <Show when={at()}>{(g) => <Close where={g()} />}</Show>
        </div>
      </Show>
    </div>
  );

  /** One square, a row, or everything, up close: the strongest first. */
  function Close(c: { where: Group }) {
    const g = () => guess()?.(c.where),
      made = () => has("creative", c.where) as Made[],
      others = () =>
        (has("research", c.where) as Research[])
          .filter((r) => r.picture)
          .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
      asked = () => all().asked.filter((e) => within(e.factors, c.where)),
      names = () => called(c.where, m().axes),
      means = () => {
        const [only, more] = names();
        return only && !more && all().meanings[only.name]?.[only.value]?.means;
      };
    return (
      <aside aria-label="Up close" data-size="close">
        <header>
          <Show when={names().length} fallback={<h2>Everything</h2>}>
            <span class="chips">
              <Names of={names()} all={m().axes} />
            </span>
          </Show>
          <IconButton icon="close" name="Close" onClick={() => setAt()} />
        </header>
        <Show when={means()}>
          <p>{means()}</p>
        </Show>
        <Show when={g()?.ads ? g() : undefined}>
          {(x) => (
            <section>
              <h3>
                {goal()!.say(x().at)} {goal()!.short}
              </h3>
              <Bar goal={goal()!} guess={x()} most={1} />
              <small>
                {many(x().ads, "ad")}, for a goal of {goal()!.say(goal()!.at)}
              </small>
            </section>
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
                <section class={["split", tone(m().axes, a.name)]}>
                  <h3>{a.name}</h3>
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
                </section>
              </Show>
            );
          }}
        </For>
        <Show when={made().length}>
          <section>
            <h3>
              Made here <small>{made().length}</small>
            </h3>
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
          </section>
        </Show>
        <Show when={asked().length}>
          <section>
            <h3>
              What people asked for <small>{asked().length}</small>
            </h3>
            <For each={asked().slice(0, 6)}>
              {(e) => (
                <div class="asked">
                  <Comment who={e.who} text={e.text} />
                  <p>{e.did.at(-1)}</p>
                </div>
              )}
            </For>
          </section>
        </Show>
        <Show when={others().length}>
          <section>
            <h3>
              Others <small>{others().length}</small>
            </h3>
            <div class="works">
              <For each={others()}>
                {(r) => (
                  <figure>
                    <a href={r.url} target="_blank" rel="noreferrer">
                      <img
                        src={file(p.space.name, "research", r.from, r.picture!)}
                        alt={r.text.slice(0, 120)}
                      />
                    </a>
                    <figcaption>
                      <b>{r.who}</b>
                      {r.says}
                    </figcaption>
                  </figure>
                )}
              </For>
            </div>
          </section>
        </Show>
        <Show when={names().length}>
          <button
            type="button"
            class="main"
            onClick={() => {
              suggest(
                names().map(({ name, value }) => ({
                  name,
                  value,
                  means: all().meanings[name]?.[value]?.means,
                })),
              );
              go(p.space.name, "~new");
            }}
          >
            Make this
          </button>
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
        <button type="button" class="solid" popovertarget={id}>
          {is() ? `${is()!.say(is()!.at)} ${is()!.short}` : "Set a goal"}
        </button>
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
        <label>
          What counts
          <select name="name">
            <For each={goals}>
              {(g) => (
                <option value={g} selected={g === is()?.name}>
                  {g[0].toUpperCase() + g.slice(1)}
                </option>
              )}
            </For>
          </select>
        </label>
        <label>
          The goal
          <input
            name="at"
            autocomplete="off"
            placeholder="28, or 1.2%"
            value={/[\d.]+%?$/.exec(p.goal ?? "")?.[0] ?? ""}
          />
        </label>
        <button type="submit" class="main">
          Save
        </button>
      </form>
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
        <button type="button" class="solid" popovertarget={id}>
          <Icon name="eye" />
          {busy(job())
            ? "Researching"
            : p.watch.length
              ? `Watching ${p.watch.length}`
              : "Watch others"}
        </button>
      )}
    >
      <Show when={job()?.state === "failed" || busy(job())}>
        <p role="status">{job()!.said.split("\n\n").at(-1) || "Starting"}</p>
      </Show>
      <For each={p.watch}>
        {(w) => (
          <span class="row">
            <span>{w.replace(/^https?:\/\/(www\.)?/, "")}</span>
            <IconButton
              icon="close"
              name={`Stop watching ${w}`}
              onClick={() => void act(put(p.watch.filter((x) => x !== w)))}
            />
          </span>
        )}
      </For>
      <form
        class="field"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget as HTMLFormElement,
            link = `${new FormData(form).get("link")}`.trim();
          if (link && (await act(put([...new Set([...p.watch, link])]).then(start)))) form.reset();
        }}
      >
        <input
          name="link"
          autocomplete="off"
          aria-label="A competitor’s link"
          placeholder="A competitor’s site or channel"
        />
        <button type="submit" class="go" aria-label="Watch">
          <Icon name="plus" />
        </button>
      </form>
      <Show when={p.watch.length && !busy(job())}>
        <button type="button" class="solid" onClick={() => void act(start())}>
          Look again
        </button>
      </Show>
    </Pop>
  );
};
