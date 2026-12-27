// What happened, newest first, by day. Each entry reads from left to right: the project's picture, its name, then what was
// done in it. Only a comment has a bubble.
import { createMemo, createSignal, For, Show } from "solid-js";
import { face, file, type Loaded, still } from "./api.ts";
import { type Act, axes, called, type Entry, entries, hour, many, named } from "./arrange.ts";
import { Comment } from "./comment.tsx";
import { go, logo } from "./main.tsx";
import { agentOf, Badge, Cat, Face, Icon, Logo, Names, person, type Sign } from "./parts.tsx";

const SIGNS: Record<string, Sign> = {
  approve: { icon: "check", tone: "good", says: "Approved" },
  note: { icon: "comments", tone: "calm", says: "Comments" },
};
export function Timeline(p: { of: Loaded[]; whose: boolean }) {
  const [all, setAll] = createSignal(false),
    list = createMemo(() =>
      p.of
        .flatMap((l) => entries(l.log).map((e) => ({ l, e, id: `${l.id}/${e.id}` })))
        .sort((a, b) => b.e.at - a.e.at),
    ),
    shown = () => (all() ? list() : list().slice(0, 12)),
    days = () => [...new Set(shown().map((x) => named(x.e.at)))];
  return (
    <Show when={list().length}>
      <div class="timeline" role="feed" aria-label="Timeline">
        <For each={days()}>
          {(d) => (
            <section aria-label={d}>
              <h3 class="pill">{d}</h3>
              <For each={shown().filter((x) => named(x.e.at) === d)} keyed={(x) => x.id}>
                {(x) => <Item l={x().l} e={x().e} whose={p.whose} />}
              </For>
            </section>
          )}
        </For>
        <Show when={list().length > 12}>
          <button type="button" class="ghost" onClick={() => setAll(!all())}>
            {all() ? "Show less" : "Show earlier"}
          </button>
        </Show>
      </div>
    </Show>
  );
}
function Item(p: { l: Loaded; e: Entry; whose: boolean }) {
  const pic = () => still(p.l, face(p.l)),
    sign = () => SIGNS[p.e.acts[0].op],
    agent = () => p.e.acts.filter((a) => a.by !== "person"),
    said = () => p.e.acts.filter((a) => a.op === "note"),
    team = () => p.e.acts.filter((a) => a.by === "person" && a.op !== "note"),
    open = () => go(p.l.space.name, p.l.project.name);
  return (
    <article>
      <span class="lead">
        <span class="shot">
          <Show when={pic()} fallback={<Icon name="clapper" />}>
            <img src={pic()} alt="" />
          </Show>
        </span>
        <Show
          when={sign()}
          fallback={
            <span class="on">
              <Cat of={p.l.id} />
            </span>
          }
        >
          <Badge of={sign()} />
        </Show>
      </span>
      <div>
        <h4>
          <Show when={p.whose}>
            <Logo src={logo(p.l.space)} name={p.l.space.title} />
          </Show>
          <button type="button" onClick={open}>
            {p.l.project.title}
          </button>
        </h4>
        <Show when={agent().length}>
          <div class="block">
            <Cat of={p.l.id} />
            <div>
              <For each={agent()}>
                {(a) => (
                  <>
                    <p>
                      <b>{agentOf(p.l.id).name}</b> {did(a)}
                      <time>{hour(a.at)}</time>
                    </p>
                    <For each={a.words.slice(0, 3)}>{(w) => <p class="word">{w}</p>}</For>
                  </>
                )}
              </For>
            </div>
          </div>
        </Show>
        <For each={said()}>{(a) => <Newest l={p.l} a={a} />}</For>
        <Show when={team().length}>
          <div class="block">
            <div>
              <For each={team()}>
                {(a) => (
                  <p>
                    <Face who={a.who} />
                    <b>{person(a.who).name}</b> {did(a)}
                    <time>{hour(a.at)}</time>
                  </p>
                )}
              </For>
            </div>
          </div>
        </Show>
      </div>
    </article>
  );
}
const did = (a: Act) =>
  a.op === "render"
    ? `made ${many(a.videos.length, "video")}`
    : a.op === "approve"
      ? `approved ${many(a.ids.length, "video")}`
      : `answered ${many(a.ids.length, "comment")}`;
/** The newest comment somebody made then, as it is everywhere, and how many more there were. */
function Newest(p: { l: Loaded; a: Act }) {
  const n = () => p.l.notes.find((x) => x.id === p.a.ids[0])!,
    all = () => axes(p.l.videos),
    open = () => {
      const v = p.l.videos.find((x) => x.versions.some((r) => r.id === n().on));
      go(p.l.space.name, p.l.project.name, ...(v ? [v.id] : []));
    };
  return (
    <Show when={n()}>
      <Comment
        who={p.a.who}
        text={n().text}
        still={n().picture && file(p.l.space.name, p.l.project.name, n().picture!)}
        tags={<Names of={called(n().for, all())} all={all()} most={2} />}
        onOpen={open}
      />
      <Show when={p.a.ids.length > 1}>
        <button type="button" class="ghost under" onClick={open}>
          {many(p.a.ids.length - 1, "more comment")}
        </button>
      </Show>
    </Show>
  );
}
