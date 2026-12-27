// A space: its projects as stories along the top, then whose turn it is, then what happened, newest first.
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import {
  ask,
  busy,
  face,
  file,
  here,
  type Loaded,
  load,
  newest,
  type Space,
  still,
  stop,
  workOn,
} from "./api.ts";
import { day, days, many, STANDS, summary } from "./arrange.ts";
import { go, logo } from "./main.tsx";
import {
  act,
  agentOf,
  Badge,
  Cat,
  choices,
  Face,
  Icon,
  IconButton,
  type IconName,
  Logo,
  person,
  Seg,
  Sheet,
  type Sign,
  yes,
} from "./parts.tsx";
import { archive, dueIn, pressing } from "./project.tsx";
import { Timeline } from "./timeline.tsx";

const TABS = {
  "": ["Projects", "clapper"],
  "~learning": ["Learning", "grid"],
  "~assets": ["Assets", "folder"],
};
/** The top of a space, the same on each of its pages: whose it is, where you are in it, and what that page can do. */
export const Head = (p: { space?: Space; tab?: string; children?: JSX.Element }) => (
  <header class="top space">
    <Show
      when={p.space}
      fallback={
        <span class="who">
          <Logo src={here().logo && file(here().logo!)} name={here().name} />
          <h1>All projects</h1>
        </span>
      }
    >
      {(s) => (
        <button
          type="button"
          class="who"
          title={`About ${s().title}`}
          onClick={() => go(s().name, "~about")}
        >
          <Logo src={logo(s())} name={s().title} />
          <h1>{s().title}</h1>
        </button>
      )}
    </Show>
    <Show when={p.space} fallback={<span />}>
      <Seg
        name={p.space!.title}
        at={p.tab ?? ""}
        onPick={(t) => (t ? go(p.space!.name, t) : go(p.space!.name))}
        of={Object.entries(TABS).map(([is, [says, icon]]) => ({
          is,
          says,
          icon: icon as IconName,
        }))}
      />
    </Show>
    <span class="does">{p.children}</span>
  </header>
);

const jobOf = (l: Loaded) => workOn(l.space.name, l.project.name);
/** How a project stands, the most pressing thing first. */
export function signOf(l: Loaded): Sign | undefined {
  const n = l.project.due ? -days(day(l.project.due)) : 0,
    is = summary(l.videos);
  if (jobOf(l)?.state === "failed") return { icon: "alert", tone: "bad", says: "Couldn’t finish" };
  if (is.standing === "approved") return { icon: "check", tone: "good", says: "Approved" };
  if (n > 0) return { icon: "clock", tone: "bad", says: `${many(n, "day")} late` };
  if (busy(jobOf(l))) return;
  if (is.standing === "review") return { icon: "eye", tone: "you", says: is.text };
  if (is.standing === "changes") return { icon: "undo", tone: "calm", says: is.text };
}
type Need = { l: Loaded; kind: "fix" | "review" | "change" | "start"; says: string; does: string };
/** What a project needs of a person now. */
export function needs(l: Loaded): Need[] {
  const out: Need[] = [],
    add = (kind: Need["kind"], says: string, does: string) => out.push({ l, kind, says, does });
  if (l.project.archived) return out;
  const job = jobOf(l),
    ready = l.videos.filter((v) => v.standing === "review").length,
    open = l.notes.filter((n) => !n.answers.length).length;
  if (job?.state === "failed")
    add("fix", job.said.split("\n").filter(Boolean).at(-1) ?? "It couldn’t finish.", "Try again");
  if (ready) add("review", `${many(ready, "video")} ready to check`, "Review");
  if (busy(job) || job?.state === "failed") return out;
  if (open) add("change", `${many(open, "comment")} nobody has answered`, "Make the changes");
  if (!l.videos.some((v) => v.versions.length)) add("start", "Nothing has been made yet", "Start");
  return out;
}

export type Pick = { q: string; on: string[] };
type Chip = { id: string; name: string; who?: string; hit: (l: Loaded) => boolean };
/** Only the filters that would leave something in, and some of it out. */
function chipsFor(all: Loaded[]): Chip[][] {
  const some = (l: Chip[]) =>
      l.filter((c) => {
        const n = all.filter(c.hit).length;
        return n > 0 && n < all.length;
      }),
    people = [
      ...new Set(all.flatMap((l) => l.log.filter((e) => e.by === "person").map((e) => e.who))),
    ];
  return [
    some([
      ...(["review", "changes", "changing", "approved"] as const).map((s) => ({
        id: `s:${s}`,
        name: STANDS[s],
        hit: (l: Loaded) => l.videos.some((v) => v.standing === s),
      })),
      { id: "s:archived", name: "Archived", hit: (l) => l.project.archived },
    ]),
    some(
      people.map((who) => ({
        id: `w:${who}`,
        name: person(who).name,
        who,
        hit: (l) => l.log.some((e) => e.who === who && e.by === "person"),
      })),
    ),
  ].filter((g) => g.length);
}
const has = (q: string, ...said: (string | undefined)[]) => {
  const s = said.join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => s.includes(w));
};
/** One of each kind of filter that's on, and every word of the search. */
const passes = (l: Loaded, pick: Pick, chips: Chip[][]) =>
  chips.every((g) => {
    const on = g.filter((c) => pick.on.includes(c.id));
    return !on.length || on.some((c) => c.hit(l));
  }) && has(pick.q, l.project.title, l.project.text, l.space.title, ...l.notes.map((n) => n.text));

/** Two buttons, each of which opens where it stands: one into a search, the other into the filters. */
function Sift(p: { pick: Pick; chips: Chip[][]; onPick: (x: Pick) => void }) {
  const [look, setLook] = createSignal(false),
    [open, setOpen] = createSignal(false);
  let box!: HTMLInputElement;
  const shut = () => {
    setLook(false);
    p.onPick({ ...p.pick, q: "" });
  };
  return (
    <div class="sift">
      <span class={["look", { on: look() }]}>
        <IconButton
          icon="search"
          name="Search here"
          onClick={() => {
            setLook(true);
            requestAnimationFrame(() => box.focus());
          }}
        />
        <input
          ref={box}
          aria-label="Search projects"
          autocomplete="off"
          tabindex={look() ? 0 : -1}
          value={p.pick.q}
          onInput={(e) => p.onPick({ ...p.pick, q: e.currentTarget.value })}
          onKeyDown={(e) => e.key === "Escape" && shut()}
          onBlur={() => !p.pick.q && setLook(false)}
        />
        <Show when={look()}>
          <IconButton icon="close" name="Close search" onClick={shut} />
        </Show>
      </span>
      <Show when={p.chips.length}>
        <IconButton icon="filter" name="Filter" on={open()} onClick={() => setOpen(!open())} />
      </Show>
      {/* what's on stays in view when the filters close, so nothing is ever hidden without saying so */}
      <For each={p.chips}>
        {(g) => (
          <span class="chips">
            <For each={g.filter((c) => open() || p.pick.on.includes(c.id))} keyed={(c) => c.id}>
              {(c) => (
                <button
                  type="button"
                  class="chip"
                  aria-pressed={yes(p.pick.on.includes(c().id))}
                  onClick={() => {
                    const { on } = p.pick,
                      { id } = c();
                    p.onPick({
                      ...p.pick,
                      on: on.includes(id) ? on.filter((x) => x !== id) : [...on, id],
                    });
                  }}
                >
                  <Show when={c().who}>
                    <Face who={c().who!} />
                  </Show>
                  {c().name}
                </button>
              )}
            </For>
          </span>
        )}
      </For>
    </div>
  );
}

const RANK = { unmade: 0, review: 1, changes: 1, changing: 2, approved: 4 };
export function Projects(p: { spaces: Space[]; one?: boolean }) {
  const all = createMemo(() => load(p.spaces)),
    [pick, setPick] = createSignal<Pick>({ q: "", on: [] }),
    [old, setOld] = createSignal(false),
    chips = createMemo(() => chipsFor(all())),
    narrowed = () => !!pick().q.trim() || pick().on.length > 0,
    sorted = createMemo(() =>
      [...all()].sort(
        (a, b) => RANK[summary(a.videos).standing] - RANK[summary(b.videos).standing],
      ),
    ),
    kept = () => sorted().filter((l) => l.project.archived),
    shown = () =>
      sorted().filter((l) => (narrowed() ? passes(l, pick(), chips()) : !l.project.archived)),
    mine = () => shown().flatMap(needs),
    theirs = () => shown().filter((l) => busy(jobOf(l)));
  return (
    <div class="scroll">
      <Head space={p.one ? p.spaces[0] : undefined} />
      <Show when={all().length}>
        <Sift pick={pick()} chips={chips()} onPick={setPick} />
      </Show>
      <section class="stories" aria-label="Projects">
        <Show when={p.one && !narrowed()}>
          <button type="button" class="story new" onClick={() => go(p.spaces[0].name, "~new")}>
            <span>
              <Icon name="plus" />
            </span>
            New project
          </button>
        </Show>
        <For each={shown()} keyed={(l) => l.id}>
          {(l) => <Story l={l()} whose={!p.one} />}
        </For>
        <Show when={!narrowed() && kept().length}>
          <button type="button" class="story kept" onClick={() => setOld(true)}>
            <span>
              <For each={kept().slice(0, 3)}>
                {(l, i) => <img src={still(l, face(l))} alt="" style={{ "--i": i() }} />}
              </For>
            </span>
            <span>
              Archive <small>{kept().length}</small>
            </span>
          </button>
        </Show>
      </section>
      <Show when={mine().length}>
        <section class="turns" aria-label="For you">
          <h2>For you</h2>
          <For each={mine()} keyed={(n) => n.l.id + n.kind}>
            {(n) => <Turn n={n()} whose={!p.one} />}
          </For>
        </section>
      </Show>
      <Show when={theirs().length}>
        <section class="turns others" aria-label="With others">
          <h2>With others</h2>
          <div>
            <For each={theirs()} keyed={(l) => l.id}>
              {(l) => (
                <article>
                  <button
                    type="button"
                    class="over"
                    aria-label={`Open ${l().project.title}`}
                    onClick={() => open(l())}
                  />
                  <Cat of={l().id} live />
                  <div>
                    <h3>{agentOf(l().id).name}</h3>
                    <p class="line">
                      {jobOf(l())?.said.split("\n\n\n").at(-1)?.replaceAll("**", "") ||
                        "Getting ready"}
                    </p>
                    <small>{l().project.title}</small>
                  </div>
                  <Shot l={l()} />
                </article>
              )}
            </For>
          </div>
        </section>
      </Show>
      <Show when={shown().length || !narrowed()} fallback={<p class="none">Nothing matches.</p>}>
        <Timeline of={shown()} whose={!p.one} />
      </Show>
      <Show when={old() && kept().length}>
        <Archive all={kept()} whose={!p.one} onClose={() => setOld(false)} />
      </Show>
    </div>
  );
}
const open = (l: Loaded, video?: string) =>
  go(l.space.name, l.project.name, ...(video ? [video] : []));
const Shot = (p: { l: Loaded }) => (
  <span class="shot">
    <Show when={still(p.l, face(p.l))} fallback={<Icon name="clapper" />}>
      <img src={still(p.l, face(p.l))} alt="" />
    </Show>
  </span>
);

/** Everything put away, with its own search and filters. */
function Archive(p: { all: Loaded[]; whose: boolean; onClose: () => void }) {
  const [pick, setPick] = createSignal<Pick>({ q: "", on: [] }),
    chips = () => chipsFor(p.all),
    shown = () => p.all.filter((l) => passes(l, pick(), chips()));
  return (
    <Sheet name="Archive" class="archive" onClose={p.onClose}>
      <header>
        <h2>Archive</h2>
        <Sift pick={pick()} chips={chips()} onPick={setPick} />
      </header>
      <div>
        <For each={shown()} keyed={(l) => l.id} fallback={<p class="none">Nothing matches.</p>}>
          {(l) => <Story l={l()} whose={p.whose} />}
        </For>
      </div>
    </Sheet>
  );
}

/** One project: its picture, its name, and where it stands. It plays while you point at it. */
function Story(p: { l: Loaded; whose: boolean }) {
  const [over, setOver] = createSignal(false),
    pic = () => still(p.l, face(p.l)),
    job = () => jobOf(p.l),
    sign = () => signOf(p.l),
    is = () => summary(p.l.videos),
    n = (s: string) => p.l.videos.filter((v) => v.standing === s).length;
  return (
    <button
      type="button"
      class={["story", { starting: !pic() && busy(job()) }]}
      onClick={() => open(p.l)}
      onPointerEnter={(e) => e.pointerType === "mouse" && setOver(true)}
      onPointerLeave={() => setOver(false)}
      onContextMenu={(e) =>
        choices(
          e,
          [
            [
              busy(job()) && {
                name: "Stop",
                icon: "stop",
                run: () => void act(stop(job()!.id), "Stopped"),
              },
              job()?.state === "failed" && {
                name: "Try again",
                icon: "start",
                run: () => work(p.l),
              },
            ],
            [archive(p.l.space, p.l.project)],
          ],
          p.l.project.title,
        )
      }
    >
      <Show when={pic()}>
        <img src={pic()} alt="" />
      </Show>
      <Show when={over() && pic()}>
        <video
          src={file(p.l.space.name, p.l.project.name, newest(face(p.l))!.file)}
          autoplay
          muted
          loop
          playsinline
        />
      </Show>
      <Show when={busy(job())}>
        <span class="on">
          <Cat of={p.l.id} live />
        </span>
      </Show>
      <span class="says">
        <Show when={p.whose}>
          <Logo src={logo(p.l.space)} name={p.l.space.title} />
        </Show>
        <b>{p.l.project.title}</b>
        <span>
          <Show when={sign() && !p.l.project.archived}>
            <Badge of={sign()!} />
          </Show>
          {p.l.project.archived
            ? "Archived"
            : (sign()?.says ?? (busy(job()) ? "Being worked on" : is().text))}
        </span>
        {/* done first, so green grows from the left */}
        <Show when={p.l.videos.some((v) => v.versions.length) && is().standing !== "approved"}>
          <span class="bar">
            <For each={["approved", "changes", "review", "changing"]}>
              {(s) => (
                <Show when={n(s)}>
                  <i class={s} style={{ "flex-grow": n(s) }} />
                </Show>
              )}
            </For>
          </span>
        </Show>
      </span>
    </button>
  );
}
const work = (l: Loaded) => void act(ask(l.space.name, "work", { project: l.project.name }));
const SIGNS: Record<Need["kind"], Sign> = {
  fix: { icon: "alert", tone: "bad", says: "Couldn’t finish" },
  review: { icon: "eye", tone: "you", says: "Ready for you" },
  change: { icon: "comments", tone: "soon", says: "To change" },
  start: { icon: "plus", tone: "calm", says: "Not started" },
};
/** Yours: the project, what it needs, and the button that does it. */
const Turn = (p: { n: Need; whose: boolean }) => {
  const first = () => p.n.l.videos.find((v) => v.standing === "review")?.id;
  return (
    <article>
      <button
        type="button"
        class="over"
        aria-label={`Open ${p.n.l.project.title}`}
        onClick={() => open(p.n.l, p.n.kind === "review" ? first() : undefined)}
      />
      <span class="lead">
        <Shot l={p.n.l} />
        <Badge of={SIGNS[p.n.kind]} />
      </span>
      <div>
        <h3>
          <Show when={p.whose}>
            <Logo src={logo(p.n.l.space)} name={p.n.l.space.title} />
          </Show>
          {p.n.l.project.title}
          <Show when={p.n.l.project.due}>
            <span class={["pill", pressing(p.n.l.project.due)]}>{dueIn(p.n.l.project.due!)}</span>
          </Show>
        </h3>
        <p class="line">{p.n.says}</p>
      </div>
      <button
        type="button"
        class="main"
        onClick={() => (p.n.kind === "review" ? open(p.n.l, first()) : work(p.n.l))}
      >
        {p.n.does}
      </button>
    </article>
  );
};
/** Whether anything in a space waits for you. */
export function Waits(p: { space: Space }) {
  const all = createMemo(() => load([p.space]));
  return (
    <Loading>
      <Show when={all().some((l) => needs(l).length)}>
        <i class="dot" role="img" aria-label="Has something for you" />
      </Show>
    </Loading>
  );
}
