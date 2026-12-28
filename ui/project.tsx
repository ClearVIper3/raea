// A project on one screen: its matrix, the video, and what's been said of it, with one row under all three for what's
// picked, what's decided of it, and what's said next.
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { Noted } from "../sdk/edit/commands.ts";
import type { Ink } from "../sdk/edit/cut.ts";
import type { Standing, Video } from "../sdk/edit/review.ts";
import {
  act as change,
  busy,
  download,
  file,
  here,
  load,
  newest,
  RATE,
  type Space,
  set,
  still,
  stop,
  workOn,
} from "./api.ts";
import {
  axes,
  called,
  day,
  days,
  entries,
  many,
  named,
  spoken,
  type View,
  within,
} from "./arrange.ts";
import { Comment } from "./comment.tsx";
import { logo } from "./main.tsx";
import { Marks, Markup } from "./marks.tsx";
import { type Group, Matrix } from "./matrix.tsx";
import {
  act,
  agentOf,
  Cat,
  choices,
  clock,
  dragged,
  Edge,
  Icon,
  IconButton,
  type Item,
  Logo,
  Names,
  Pop,
  Seg,
  tell,
  yes,
} from "./parts.tsx";
import { type Handle, type Part, Player } from "./player.tsx";

/* what's open beside the video stays as you left it, from project to project */
const [panes, setPanes] = createSignal({ grid: true, talk: innerWidth >= 1024 });
let before = { grid: true, talk: true };

export function Project(p: {
  space: Space;
  name: string;
  video?: string;
  onVideo: (id: string) => void;
  onBack: () => void;
}) {
  const card = () => p.space.projects.find((x) => x.name === p.name)!,
    of = <T extends object>(what: T) => ({ project: p.name, ...what }),
    at = { ...p.space, projects: [] as never[] },
    loaded = createMemo(async () => (await load([{ ...p.space, projects: [card()] }]))[0]),
    /** where videos stand once what was just decided is written down */
    [hoped, hope] = createSignal<Record<string, Standing>>({}),
    videos = createMemo(() =>
      loaded().videos.map((v) => (hoped()[v.id] ? { ...v, standing: hoped()[v.id] } : v)),
    ),
    notes = () => loaded().notes,
    one = () => videos().length < 2,
    all = createMemo(() => axes(videos()));
  const [view, setView] = createSignal<View>({ off: [], hidden: {} }),
    /** the group that was picked, and whether what's decided is about all of it or only the video that's open */
    [group, setGroup] = createSignal<Group>(),
    [solo, setSolo] = createSignal(false),
    [now, setNow] = createSignal(0),
    /** an earlier version that's being looked at */
    [old, setOld] = createSignal<number>(),
    [part, setPart] = createSignal<Part>(),
    [shown, setShown] = createSignal<number>(),
    [every, setEvery] = createSignal(false),
    [clocked, setClocked] = createSignal<boolean>(),
    [naming, setNaming] = createSignal(false),
    [reply, setReply] = createSignal<{ to: number; fix?: string; back?: boolean }>();
  let player: Handle | undefined, field: HTMLInputElement | undefined;
  const grid = () => panes().grid && !one(),
    seen = () => videos().filter((v) => within(v.factors, group() ?? {})),
    video = createMemo(() => videos().find((v) => v.id === p.video) ?? seen()[0] ?? videos()[0]),
    made = () => video()?.versions.filter((r) => r.there) ?? [],
    version = () => made().find((r) => r.id === old()) ?? made().at(-1),
    number = (v?: Video) => videos().indexOf(v!) + 1,
    wide = () => !!group() && !solo(),
    /** what's approved, or sent back, by the buttons */
    picked = () => (wide() ? seen() : [video()]),
    ready = () => picked().filter((v) => newest(v)),
    approved = () => ready().length > 0 && ready().every((v) => v.standing === "approved"),
    sentBack = () => ready().length > 0 && ready().every((v) => v.standing === "changes"),
    whole = () =>
      Object.values(group() ?? {})
        .map(spoken)
        .join(", ") || "Everything",
    own = () => card()?.factors ?? {},
    size = () => {
      const [w, h] = video()?.factors.size?.split("x").map(Number) ?? [];
      return w && h ? w / h : 9 / 16;
    };
  /** what a comment is about, without what every video has */
  const about = (n: Noted): Group =>
      Object.fromEntries(called(n.for, all()).map((x) => [x.name, x.value])),
    when = (n: Noted) => (n.now ?? n.shown) / RATE,
    timed = (n: Noted) => n.shown > 0.3 * RATE,
    said = createMemo(() => notes().filter((n) => !n.re)),
    here1 = createMemo(() =>
      said()
        .filter((n) => within({ ...own(), ...video()?.factors }, n.for))
        .sort((a, b) => when(a) - when(b)),
    ),
    anyMade = () => videos().some((v) => v.versions.length),
    waiting = () => notes().filter((n) => !n.answers.length),
    listed = () => (every() ? said() : here1()),
    withTime = () => clocked() ?? (!wide() && now() > 0.3);
  const job = () => workOn(p.space.name, p.name),
    working = () => busy(job()),
    agent = () => agentOf(`${p.space.name}/${p.name}`);

  const open = (id: string) => {
      const to = videos().find((v) => v.id === id);
      if (group() && to && !within(to.factors, group()!)) setGroup();
      setSolo(true);
      setPart();
      setOld();
      setShown();
      p.onVideo(id);
    },
    step = (by: number) => {
      const l = seen(),
        to = l[l.indexOf(video()) + by];
      if (to) open(to.id);
    },
    pick = (g?: Group) => {
      const first = videos().find((v) => within(v.factors, g ?? {}));
      setClocked();
      setPart();
      if (g && first && !within(video().factors, g)) p.onVideo(first.id);
      setSolo(false);
      setGroup(g);
    },
    // just the video, and back to what was open
    alone = () => {
      const is = panes();
      if (is.grid || is.talk) before = is;
      setPanes(is.grid || is.talk ? { grid: false, talk: false } : before);
    },
    show = (n: Noted) => {
      if (n.id === shown()) return setShown();
      if (!within({ ...own(), ...video().factors }, n.for)) {
        const to = videos().find((v) => within({ ...own(), ...v.factors }, n.for));
        if (to) open(to.id);
      }
      setPart();
      setPanes((x) => ({ ...x, talk: true }));
      setShown(n.id);
      if (timed(n)) {
        player?.pause();
        player?.seek(when(n));
      }
    },
    speak = () => {
      setPanes((x) => ({ ...x, talk: true }));
      setTimeout(() => field?.focus(), 60);
    };
  // it's written down by now, or somebody else changed something
  createEffect(loaded, () => {
    hope({});
  });
  /** Whether an agent has answered it, and everything said under it since. */
  const answered = (n: Noted) =>
    [n, ...notes().filter((x) => x.re === n.id)].every((x) => x.answers.length && !reopen(x));
  const undo = (id: number) => change(p.space.name, "undo", of({ args: [`${id}`] })),
    approve = async (l: Video[]) => {
      const can = l.filter((v) => newest(v));
      if (!can.length) return tell("There’s nothing made to approve yet.");
      const back = can.every((v) => v.standing === "approved"),
        go = back ? can : can.filter((v) => v.standing !== "approved"),
        after = seen(),
        i = after.indexOf(video()),
        next = [...after.slice(i + 1), ...after.slice(0, i)].find((v) => v.standing === "review");
      hope(Object.fromEntries(go.map((v) => [v.id, back ? "review" : "approved"])));
      const ok = await act(
        back
          ? Promise.all(go.map((v) => undo(v.yes!)))
          : change(p.space.name, "approve", of({ args: go.map((v) => `r${newest(v)!.id}`) })),
      );
      if (!ok) return hope({});
      // on to the next one that's waiting, when it was only this one
      if (!back && go.length === 1 && l.length === 1 && next && next.id !== go[0].id) open(next.id);
    },
    note = (
      text: string,
      more: {
        from?: number;
        until?: number;
        ink?: Ink;
        all?: Group;
        on?: number;
        re?: number;
        for?: Group;
      } = {},
    ) => {
      const { from = 0, until, ink } = more,
        whose = more.for ?? more.all;
      return act(
        change(
          p.space.name,
          "note",
          of({
            args: [`${from.toFixed(2)}${until ? `-${until.toFixed(2)}` : ""}`, text],
            on: `r${more.on ?? version()!.id}`,
            ...(ink?.length && {
              ink: ink.map((l) => l.map((q) => q.join(",")).join(" ")).join(";"),
            }),
            ...(more.re && { re: more.re }),
            ...(whose && {
              in: Object.entries(whose)
                .map(([k, v]) => `${k}=${v}`)
                .join(","),
            }),
          }),
        ),
      );
    },
    rename = (name: string) => {
      setNaming(false);
      if (name.trim() && name.trim() !== card().title)
        void act(set("name", name, p.space.name, p.name, "brief.md"));
    },
    work = () => act(change(p.space.name, "work", { project: p.name }));

  const videoMenu = (e: MouseEvent, l: Video[], g: Group) => {
      const can = l.filter((v) => newest(v)),
        yet = can.filter((v) => v.standing !== "approved").length,
        name = Object.keys(g).at(-1),
        axis = all().find((a) => a.name === name),
        hidden = view().hidden[name ?? ""] ?? [],
        n = l.length > 1 ? ` ${can.length}` : "";
      choices(
        e,
        [
          [
            can.length > 0 && {
              name: yet ? `Approve${n}` : "Undo approval",
              icon: yet ? "check" : "close",
              hint: yet ? "A" : undefined,
              run: () => void approve(l),
            },
            can.length > 0 && {
              name: "Comment",
              icon: "comments",
              hint: "C",
              run: () => {
                if (l.length > 1) pick(g);
                else open(l[0].id);
                speak();
              },
            },
          ],
          [
            l.length > 1 &&
              axis &&
              axis.values.length - hidden.length > 1 && {
                name: `Show only ${spoken(g[name!])}`,
                icon: "eye",
                run: () =>
                  setView({
                    ...view(),
                    hidden: {
                      ...view().hidden,
                      [name!]: axis.values.filter((x) => x !== g[name!]),
                    },
                  }),
              },
            hidden.length > 0 && {
              name: "Show all",
              icon: "eye",
              run: () => setView({ ...view(), hidden: { ...view().hidden, [name!]: [] } }),
            },
          ],
          [
            can.length > 0 && {
              name: `Download${n}`,
              icon: "download",
              run: () => download({ space: at, project: card() }, can),
            },
          ],
        ],
        l.length > 1
          ? Object.values(g).map(spoken).join(", ") || "Everything"
          : `Cut ${number(l[0])}`,
      );
    },
    noteMenu = (e: MouseEvent, n: Noted) => {
      const mine = n.who === here().person,
        done = n.answers.length > 0;
      choices(e, [
        [
          { name: "Reply", icon: "reply", run: () => setReply({ to: n.id }) },
          !done && { name: "Mark as done", icon: "check", run: () => finish(n) },
          !n.re && { name: "Show in the video", icon: "play", run: () => (setShown(), show(n)) },
        ],
        [
          mine &&
            !done && {
              name: "Edit",
              icon: "pencil",
              run: () => setReply({ to: n.id, fix: n.text }),
            },
          {
            name: "Copy text",
            icon: "copy",
            run: () => void act(navigator.clipboard.writeText(n.text), "Copied"),
          },
        ],
        [
          mine && {
            name: "Delete",
            icon: "trash",
            danger: true,
            run: () => void act(undo(n.id), "Comment deleted"),
          },
        ],
      ]);
    },
    finish = (n: Noted) => act(change(p.space.name, "answer", of({ args: [`${n.id}`, "Done"] }))),
    // a comment somebody marked as done can be opened again; what the agent did about one can't be
    reopen = (n: Noted) => n.answers.find((a) => a.op === "answer" && a.by === "person"),
    projectMenu = (e: MouseEvent) =>
      choices(e, [
        [
          { name: "Rename", icon: "pencil", run: () => setNaming(true) },
          {
            name: "Download everything",
            icon: "download",
            run: () => download({ space: at, project: card() }, videos()),
          },
        ],
        [archive(p.space, card())],
      ]);

  const keys = (e: KeyboardEvent) => {
    const t = e.target as Element;
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    if (document.querySelector("dialog[open], .menu:popover-open")) return;
    if (t.closest("input, textarea, select, [popover]")) return;
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === " " && !t.closest("button")) player?.toggle();
    else if (e.key === "a") void approve(picked());
    else if (e.key === "c") speak();
    else if (e.key === "Escape")
      part()
        ? setPart()
        : group()
          ? pick()
          : grid() || one()
            ? p.onBack()
            : setPanes((x) => ({ ...x, grid: true }));
    else return;
    e.preventDefault();
  };
  addEventListener("keydown", keys);
  onCleanup(() => removeEventListener("keydown", keys));
  // a video that was opened from somewhere else is the one the row below is about
  createEffect(
    () => p.name,
    () => {
      setGroup();
      setShown();
      setPart();
      setOld();
    },
  );

  /** what the group is, each value in its factor's colour */
  const Whole = () => (
    <Show when={Object.keys(group() ?? {}).length} fallback="Everything">
      <Names of={called(group()!, all())} all={all()} />
    </Show>
  );
  const About = () => (
    <Show
      when={group()}
      fallback={<b>{number(video()) ? `Cut ${number(video())}` : "Nothing made yet"}</b>}
    >
      <Seg
        name="What this is about"
        at={wide() ? "all" : "one"}
        onPick={(v) => setSolo(v === "one")}
        of={[
          { is: "all", says: <Whole />, n: seen().length },
          { is: "one", says: `Cut ${number(video())}` },
        ]}
      />
      <IconButton icon="close" name="Let go of the group" onClick={() => pick()} />
    </Show>
  );
  const Answered = (a: { n: Noted }) => {
    const told = () => {
      const words = a.n.answers.filter((x) => x.op === "answer");
      return (words.length ? words : a.n.answers).filter((x) => x.by !== "person");
    };
    return (
      <For each={told()}>
        {(x) => (
          <div class="answered">
            <Cat of={`${p.space.name}/${p.name}`} />
            <p>
              <b>{agent().name}</b> {x.op === "answer" ? x.text : x.why || x.did}
            </p>
            <Show when={a.n.after}>
              <img class="shot" src={file(p.space.name, p.name, a.n.after!)} alt="How it is now" />
            </Show>
          </div>
        )}
      </For>
    );
  };
  return (
    <div
      class={["project", { grid: grid(), talk: panes().talk, bare: !version() }]}
      style={{ "--wide": size(), ...dragged("video", "talk") }}
    >
      <header class="top" onContextMenu={(e) => projectMenu(e)}>
        <IconButton icon="back" name="Back" onClick={() => p.onBack()} />
        <Logo src={logo(p.space)} name={p.space.title} />
        <Show
          when={naming()}
          fallback={<h1 onDblClick={() => setNaming(true)}>{card()?.title}</h1>}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              rename(`${new FormData(e.currentTarget).get("name")}`);
            }}
          >
            <input
              name="name"
              aria-label="Project name"
              autocomplete="off"
              value={card().title}
              ref={(f) => queueMicrotask(() => f.select())}
              onKeyDown={(e) => e.key === "Escape" && setNaming(false)}
              onBlur={(e) => naming() && rename(e.currentTarget.value)}
            />
          </form>
        </Show>
        <Show when={!one()}>
          <IconButton
            icon={grid() ? "fold" : "unfold"}
            name={grid() ? "Hide the matrix" : "Show the matrix"}
            class="wide"
            onClick={() => setPanes((x) => ({ ...x, grid: !x.grid }))}
          />
        </Show>
        <span class="gap" />
        <Show when={ready().length}>
          <IconButton
            icon="download"
            name={ready().length > 1 ? `Download ${ready().length}` : "Download"}
            onClick={() => download({ space: at, project: card() }, ready())}
          />
        </Show>
        <Due
          due={card()?.due}
          onDue={(d) => void act(set("due", d, p.space.name, p.name, "brief.md"))}
        />
        <Pop
          class="rounds"
          button={(id) => (
            <button
              type="button"
              class="quiet"
              popovertarget={id}
              aria-label={agent().name}
              data-tip={agent().name}
            >
              <Cat of={`${p.space.name}/${p.name}`} live={working()} />
              <Show when={job()?.state === "failed"}>
                <span class="badge bad">
                  <Icon name="alert" />
                </span>
              </Show>
            </button>
          )}
        >
          <header>
            <Cat of={`${p.space.name}/${p.name}`} live={working()} />
            <b>{agent().name}</b>
          </header>
          <Show when={job()?.said || working()}>
            <p class={{ wrong: job()!.state === "failed" }} aria-live="polite">
              {/* what it says comes with two empty lines between */}
              {job()!.said.split("\n\n\n").at(-1)?.replaceAll("**", "") ||
                (job()!.state === "waiting" ? "Waiting its turn" : "Starting")}
            </p>
          </Show>
          <ol>
            <For each={entries(loaded().log)}>
              {(e) => (
                <For each={e.acts.filter((a) => a.op === "render")}>
                  {(a) => (
                    <li>
                      Made {many(a.videos.length, "video")}
                      <small>{named(a.at)}</small>
                    </li>
                  )}
                </For>
              )}
            </For>
          </ol>
        </Pop>
        <Show
          when={working()}
          fallback={
            <button
              type="button"
              class={waiting().length || !anyMade() || job()?.state === "failed" ? "main" : "solid"}
              data-tip={
                waiting().length ? undefined : anyMade() ? "Comment first, then send it" : undefined
              }
              onClick={() =>
                waiting().length || !anyMade() || job()?.state === "failed" ? void work() : speak()
              }
            >
              <Icon name="send" />
              {job()?.state === "failed"
                ? "Try again"
                : waiting().length
                  ? `Send ${many(waiting().length, "comment")}`
                  : anyMade()
                    ? "Send"
                    : "Start"}
            </button>
          }
        >
          <button type="button" class="solid" onClick={() => void act(stop(job()!.id), "Stopped")}>
            <Icon name="stop" />
            Stop
          </button>
        </Show>
        <IconButton
          icon={panes().talk ? "fold" : "unfold"}
          name={panes().talk ? "Hide comments" : "Show comments"}
          class="wide turned"
          onClick={() => setPanes((x) => ({ ...x, talk: !x.talk }))}
        >
          <Show when={!panes().talk && here1().some((n) => !n.answers.length)}>
            <i class="count">{here1().filter((n) => !n.answers.length).length}</i>
          </Show>
        </IconButton>
      </header>
      <div class="columns">
        <Show when={grid()}>
          <section class="sheet" aria-label="Matrix">
            <Matrix
              videos={videos()}
              view={view()}
              onView={setView}
              current={video()?.id}
              onVideo={open}
              onAlone={alone}
              group={group()}
              onGroup={pick}
              still={(v) => still({ space: at, project: card() }, v)}
              said={waiting().map((n) => ({ who: n.who, of: about(n) }))}
              onMenu={(e, g) =>
                videoMenu(
                  e,
                  videos().filter((v) => within(v.factors, g)),
                  g,
                )
              }
            />
          </section>
        </Show>
        <Show when={grid()}>
          <Edge name="Width of the matrix" before={2} makes={[undefined, "video"]} />
        </Show>
        <section class="watch" aria-label="Video" data-size="video">
          <Show
            when={version()}
            fallback={
              <div class="nothing">
                <h2>{video()?.versions.length ? "Its file is gone" : "What to make"}</h2>
                <p>{card()?.text}</p>
              </div>
            }
          >
            <div class="which">
              <Show when={!one()}>
                <IconButton
                  icon="prev"
                  name="Previous"
                  off={seen().indexOf(video()) < 1}
                  onClick={() => step(-1)}
                />
              </Show>
              <h2>Cut {number(video())}</h2>
              <Show when={!one()}>
                <IconButton
                  icon="next"
                  name="Next"
                  off={seen().indexOf(video()) === seen().length - 1}
                  onClick={() => step(1)}
                />
              </Show>
              <Show when={made().length > 1}>
                <button
                  type="button"
                  class="versions"
                  onClick={(e) =>
                    choices(e, [
                      made()
                        .map(
                          (r, i): Item => ({
                            name: i + 1 === made().length ? "Newest" : `Version ${i + 1}`,
                            icon: r === version() ? "check" : "clip",
                            run: () => setOld(i + 1 === made().length ? undefined : r.id),
                          }),
                        )
                        .toReversed(),
                    ])
                  }
                >
                  {version() === made().at(-1)
                    ? "Newest"
                    : `Version ${made().indexOf(version()!) + 1}`}
                  <Icon name="chevron" />
                </button>
              </Show>
              <span class="gap" />
              <Names of={called(video()?.factors ?? {}, all())} all={all()} />
            </div>
            <div
              class="screen"
              onContextMenu={(e) =>
                videoMenu(
                  e,
                  [video()],
                  Object.fromEntries(called(video().factors, all()).map((x) => [x.name, x.value])),
                )
              }
            >
              <Player
                ref={(h) => (player = h)}
                src={`${file(p.space.name, p.name, version()!.file)}?r=${version()!.id}`}
                poster={`${file(p.space.name, p.name, version()!.file)}?still=0&r=${version()!.id}`}
                wide={size()}
                marks={here1()
                  .filter((n) => !n.answers.length && timed(n))
                  .map((n) => ({
                    id: n.id,
                    who: n.who,
                    at: when(n),
                    until: n.until && when(n) + (n.until - n.shown) / RATE,
                  }))}
                onMark={(id) => {
                  setShown();
                  show(notes().find((n) => n.id === id)!);
                }}
                now={now()}
                onNow={setNow}
                part={part()}
                onPart={(x) => {
                  setPart(x);
                  setShown();
                }}
                onAlone={alone}
              >
                {(wide) => (
                  <Show
                    when={part()}
                    fallback={
                      <Marks
                        ink={
                          here1().find(
                            (n) =>
                              n.ink &&
                              (n.id === shown() ||
                                (!n.answers.length && Math.abs(when(n) - now()) < 0.1)),
                          )?.ink ?? []
                        }
                      />
                    }
                  >
                    {(x) => (
                      <Markup
                        who={here().person}
                        wide={wide}
                        at={`${clock(x()[0])}${x()[1] - x()[0] > 0.3 ? `–${clock(x()[1])}` : ""}`}
                        onSend={async (text, ink) => {
                          const [from, until] = x();
                          if (
                            await note(text, { from, ink, ...(until - from > 0.3 && { until }) })
                          ) {
                            setPart();
                            setPanes((x) => ({ ...x, talk: true }));
                          }
                        }}
                      />
                    )}
                  </Show>
                )}
              </Player>
            </div>
          </Show>
        </section>
        <Show when={panes().talk}>
          <Edge
            name="Width of the comments"
            before={grid() ? 3 : 2}
            makes={[grid() ? "video" : undefined, "talk"]}
          />
          <section class="talk" aria-label="Comments" data-size="talk">
            <Show when={said().length > here1().length || every()}>
              <Seg
                name="Which comments"
                at={every() ? "all" : "one"}
                onPick={(v) => setEvery(v === "all")}
                of={[
                  { is: "one", says: `Cut ${number(video())}`, n: here1().length },
                  { is: "all", says: "All", n: said().length },
                ]}
              />
            </Show>
            <ol>
              <For
                each={listed()}
                keyed={(n) => n.id}
                fallback={<li class="none">No comments yet</li>}
              >
                {(n) => (
                  <li>
                    <Comment
                      who={n().who}
                      text={n().text}
                      faded={n().answers.length > 0}
                      lit={n().id === shown()}
                      still={
                        n().picture && (every() || timed(n()) || n().ink)
                          ? file(p.space.name, p.name, n().picture!)
                          : undefined
                      }
                      tags={
                        <>
                          <Show when={timed(n())}>
                            <time>
                              {clock(when(n()))}
                              {n().until
                                ? `–${clock(when(n()) + (n().until! - n().shown) / RATE)}`
                                : ""}
                            </time>
                          </Show>
                          {/* what it's about, if that's more than this video */}
                          <Show when={called(n().for, all()).length < all().length}>
                            <Show
                              when={called(n().for, all()).length}
                              fallback={<span class="tone">Everything</span>}
                            >
                              <Names of={called(n().for, all())} all={all()} most={2} />
                            </Show>
                          </Show>
                        </>
                      }
                      onOpen={() => show(n())}
                      onMenu={(e) => noteMenu(e, n())}
                    >
                      <Show when={!answered(n())}>
                        <IconButton
                          icon="reply"
                          name="Reply"
                          onClick={() => setReply({ to: n().id })}
                        />
                      </Show>
                      <Show
                        when={n().answers.length}
                        fallback={
                          <IconButton
                            icon="check"
                            name="Mark as done"
                            onClick={() => void finish(n())}
                          />
                        }
                      >
                        <Show when={reopen(n())}>
                          <IconButton
                            icon="undo"
                            name="Open again"
                            onClick={() => void act(undo(reopen(n())!.id))}
                          />
                        </Show>
                      </Show>
                    </Comment>
                    <Answered n={n()} />
                    <For each={notes().filter((x) => x.re === n().id)} keyed={(x) => x.id}>
                      {(x) => (
                        <div class="under">
                          <Comment
                            who={x().who}
                            text={x().text}
                            faded={x().answers.length > 0}
                            onMenu={(e) => noteMenu(e, x())}
                          />
                          <Answered n={x()} />
                        </div>
                      )}
                    </For>
                    <Show when={answered(n()) && reply()?.to !== n().id}>
                      <button
                        type="button"
                        class="back"
                        onClick={() => setReply({ to: n().id, back: true })}
                      >
                        <Icon name="undo" />
                        Send back
                      </button>
                    </Show>
                    <Show when={reply()?.to === n().id}>
                      <form
                        class="under field"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const text =
                              `${new FormData(e.currentTarget as HTMLFormElement).get("text")}`.trim(),
                            is = n();
                          if (!text) return;
                          const from = is.shown / RATE,
                            more = { from, on: is.on, for: is.for, re: is.re };
                          if (reply()!.fix) {
                            const until = is.until && is.until / RATE;
                            if (await act(undo(is.id)))
                              await note(text, { ...more, until, ink: is.ink });
                          } else await note(text, { ...more, re: is.id });
                          setReply();
                        }}
                      >
                        <input
                          name="text"
                          autocomplete="off"
                          aria-label={reply()!.fix ? "Your comment" : "Reply"}
                          placeholder={
                            reply()!.fix
                              ? "Your comment"
                              : reply()!.back
                                ? "What’s still not right?"
                                : "Reply"
                          }
                          value={reply()!.fix ?? ""}
                          ref={(f) => queueMicrotask(() => f.focus())}
                          onKeyDown={(e) => {
                            if (e.key !== "Escape") return;
                            e.stopPropagation();
                            setReply();
                          }}
                        />
                        <button type="submit" class="go" aria-label="Send">
                          <Icon name="send" />
                        </button>
                      </form>
                    </Show>
                  </li>
                )}
              </For>
            </ol>
          </section>
        </Show>
      </div>
      <Show when={version()}>
        <footer class="columns" aria-label="Review">
          <Show when={grid()}>
            <div class="sheet">
              <About />
              <small>
                {seen().filter((v) => v.standing === "approved").length} of {seen().length} approved
              </small>
            </div>
          </Show>
          <div class="watch">
            <Show when={!grid() && group()}>
              <About />
            </Show>
            <button
              type="button"
              class="solid"
              aria-pressed={yes(sentBack())}
              onClick={() => speak()}
            >
              <Icon name="undo" />
              Needs changes
            </button>
            <button
              type="button"
              class="solid yes"
              aria-pressed={yes(approved())}
              onClick={() => void approve(picked())}
            >
              <Icon name="check" />
              {approved()
                ? "Approved"
                : ready().length > 1
                  ? `Approve ${ready().length}`
                  : "Approve"}
            </button>
          </div>
          <Show when={panes().talk}>
            <form
              class="talk field"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget as HTMLFormElement,
                  text = `${new FormData(form).get("text")}`.trim();
                if (!text) return;
                if (
                  await note(text, {
                    from: withTime() ? now() : 0,
                    ...(wide() && { all: group() }),
                  })
                )
                  form.reset();
              }}
            >
              <button
                type="button"
                class={["when", { on: withTime() }]}
                aria-pressed={yes(withTime())}
                data-tip={withTime() ? "Leave the time out" : "Add the time"}
                aria-label={withTime() ? "Leave the time out" : "Add the time"}
                onClick={() => setClocked(!withTime())}
              >
                <Icon name="clock" />
                <Show when={withTime()}>{clock(now())}</Show>
              </button>
              <span class="whom">
                <Show when={wide()} fallback={<span class="tone">Cut {number(video())}</span>}>
                  <Show
                    when={Object.keys(group()!).length}
                    fallback={<span class="tone">Everything</span>}
                  >
                    <Whole />
                  </Show>
                </Show>
              </span>
              <input
                name="text"
                autocomplete="off"
                aria-label={`Comment on ${wide() ? whole() : `Cut ${number(video())}`}`}
                placeholder="Comment"
                ref={(f) => (field = f)}
                onInput={() => withTime() && player?.pause()}
              />
              <button type="submit" class="go" aria-label="Send" data-tip="Send">
                <Icon name="send" />
              </button>
            </form>
          </Show>
        </footer>
      </Show>
    </div>
  );
}
/** What puts a project away, or brings it back. */
export const archive = (space: Space, x: Space["projects"][number]): Item => {
  const put = (is: boolean) =>
    set("archived", is ? "yes" : undefined, space.name, x.name, "brief.md");
  return {
    name: x.archived ? "Put back" : "Archive",
    icon: x.archived ? "restore" : "archive",
    run: () =>
      void act(
        put(!x.archived),
        x.archived ? "Put back" : "Archived",
        () => void act(put(x.archived)),
      ),
  };
};
/** When it's wanted. Red once it's late, amber today and tomorrow, and quiet before that. */
export const pressing = (due?: string) => {
  const n = due ? days(day(due)) : 9;
  return n < 0 ? "bad" : n < 2 ? "soon" : "";
};
export const dueIn = (due: string) => {
  const n = days(day(due));
  return n < 0 ? `${many(-n, "day")} late` : `Due ${named(day(due)).replace(/^To/, "to")}`;
};
const Due = (p: { due?: string; onDue: (d?: string) => void }) => (
  <Pop
    button={(id) => (
      <button
        type="button"
        class={["due", pressing(p.due)]}
        popovertarget={id}
        aria-label="Due date"
        data-tip="Due date"
      >
        <Icon name="calendar" />
        <Show when={p.due}>
          <span>{dueIn(p.due!)}</span>
        </Show>
      </button>
    )}
  >
    <input
      type="date"
      aria-label="Due date"
      value={p.due ?? ""}
      onChange={(e) => p.onDue(e.currentTarget.value || undefined)}
    />
  </Pop>
);
