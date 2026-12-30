// What happened, newest first, by day. Each entry reads from left to right: the project's picture, its name, then what was
// done in it. Only a comment has a bubble.
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, Show } from "solid-js";
import { counted, file, type Loaded } from "./api.ts";
import { Look } from "./subject.tsx";
import { type Act, axes, called, type Entry, entries, hour, many, named } from "./arrange.ts";
import { Comment } from "./comment.tsx";
import { go, logo } from "./main.tsx";
import { agentOf, Button, Cat, Face, Logo, Names, person } from "./parts.tsx";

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
    <section class="timeline stack card" role="feed" aria-label="Timeline">
      <Show when={!list().length}>
        <h2>Timeline</h2>
        <p class="line">What’s made, said and approved shows up here.</p>
      </Show>
      <For each={days()}>
        {(d) => (
          <section class="stack" aria-label={d}>
            <h2>{d}</h2>
            <For each={shown().filter((x) => named(x.e.at) === d)} keyed={(x) => x.id}>
              {(x) => <Item l={x().l} e={x().e} whose={p.whose} />}
            </For>
          </section>
        )}
      </For>
      <Show when={list().length > 12}>
        <Button kind="ghost" onClick={() => setAll(!all())}>
          {all() ? "Show less" : "Show earlier"}
        </Button>
      </Show>
    </section>
  );
}
function Item(p: { l: Loaded; e: Entry; whose: boolean }) {
  const agent = () => p.e.acts.filter((a) => a.by !== "person"),
    said = () => p.e.acts.filter((a) => a.op === "note"),
    team = () => p.e.acts.filter((a) => a.by === "person" && a.op !== "note"),
    open = () => go(p.l.space.name, p.l.project.name);
  const Done = (d: { a: Act; who: string; children: JSX.Element }) => (
    <p class="across line">
      {d.children}
      <span>
        {d.who} {did(p.l, d.a)}
      </span>
      <time>{hour(d.a.at)}</time>
    </p>
  );
  return (
    <article>
      <Look l={p.l} />
      <div class="stack">
        <b class="across">
          {p.whose && <Logo src={logo(p.l.space)} name={p.l.space.title} />}
          <button type="button" onClick={open}>
            {p.l.project.title}
          </button>
        </b>
        <For each={agent()}>
          {(a) => (
            <>
              <Done a={a} who={agentOf(p.l.id).name}>
                <Cat of={p.l.id} />
              </Done>
              <For each={a.words.slice(0, 3)}>{(w) => <p class="word line">{w}</p>}</For>
            </>
          )}
        </For>
        <For each={said()}>{(a) => <Newest l={p.l} a={a} />}</For>
        <For each={team()}>
          {(a) => (
            <Done a={a} who={person(a.who).name}>
              <Face who={a.who} />
            </Done>
          )}
        </For>
      </div>
    </article>
  );
}
const its = (l: Loaded, a: Act) =>
  l.videos.filter((v) => a.videos.includes(JSON.stringify(v.factors)));
const did = (l: Loaded, a: Act) =>
  a.op === "render"
    ? `made ${counted(its(l, a), a.videos.length)}`
    : a.op === "approve"
      ? `approved ${counted(its(l, a), a.ids.length)}`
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
        <Button kind="ghost" class="under" onClick={open}>
          {many(p.a.ids.length - 1, "more comment")}
        </Button>
      </Show>
    </Show>
  );
}
