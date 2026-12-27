// A project on one screen: its matrix, the video, and what's been said of it. The matrix and the comments open and close
// on their own.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Box } from "../sdk/edit/cut.ts";
import { ask, changed, file, RATE, type Space } from "./api.ts";
import { type Axis, axes, called, STANDS, spoken, tone, type View, within } from "./arrange.ts";
import { type Group, Matrix } from "./matrix.tsx";
import { clock, Icon, IconButton } from "./parts.tsx";
import { type Handle, Player } from "./player.tsx";

export function Project(p: {
  space: Space;
  name: string;
  video?: string;
  onVideo: (id: string) => void;
  onBack: () => void;
}) {
  const of = <T extends object>(what: T) => ({ project: p.name, ...what }),
    videos = createMemo(async () => {
      changed(p.space.name);
      return ask(p.space.name, "videos", of({}));
    }),
    notes = createMemo(async () => {
      changed(p.space.name);
      const got = await ask(p.space.name, "note", of({}));
      return "notes" in got ? got.notes : [];
    });
  const [sheet, setSheet] = createSignal(true),
    [talk, setTalk] = createSignal(true),
    [view, setView] = createSignal<View>({ off: [], hidden: {} }),
    [group, setGroup] = createSignal<Group>(),
    [now, setNow] = createSignal(0),
    [box, setBox] = createSignal<Box>(),
    [wrong, setWrong] = createSignal("");
  let player: Handle | undefined;
  const all = createMemo(() => axes(videos())),
    video = createMemo(() => videos().find((v) => v.id === p.video) ?? videos()[0]),
    made = () => video()?.versions.findLast((r) => r.there),
    src = createMemo(() => made() && `${file(p.space.name, p.name, made()!.file)}?r=${made()!.id}`),
    card = () => p.space.projects.find((x) => x.name === p.name),
    own = () => card()?.factors ?? {},
    // a comment is about every video that has all its factors
    about = createMemo(() =>
      notes()
        .filter((n) => within({ ...own(), ...video()?.factors }, n.for))
        .map((n) => ({ ...n, at: (n.now ?? n.shown) / RATE })),
    );
  const step = (by: number) => {
      const l = videos(),
        i = l.indexOf(video());
      open(l[(i + by + l.length) % l.length].id);
    },
    open = (id: string) => {
      const to = videos().find((v) => v.id === id);
      if (group() && to && !within(to.factors, group()!)) setGroup();
      setBox();
      p.onVideo(id);
    },
    act = async (what: Promise<unknown>) => {
      try {
        setWrong("");
        await what;
      } catch (e) {
        setWrong((e as Error).message);
      }
    };
  const say = async (e: SubmitEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement,
      text = `${new FormData(form).get("text")}`.trim();
    if (!text || !made()) return;
    await act(
      ask(
        p.space.name,
        "note",
        of({
          args: [now().toFixed(2), text],
          on: `r${made()!.id}`,
          ...(box() && { box: box()!.join(",") }),
          ...(group() && {
            in: Object.entries(group()!)
              .map(([k, v]) => `${k}=${v}`)
              .join(","),
          }),
        }),
      ),
    );
    if (wrong()) return;
    form.reset();
    setBox();
  };
  const words = () => {
    const g = group();
    return !g
      ? "this video"
      : `every ${Object.values(g).map(spoken).join(", ")} video`.replace("  ", " ");
  };
  return (
    <div class="project">
      <header>
        <span>
          <IconButton icon="back" name="Back" onClick={() => p.onBack()} />
          <IconButton icon="grid" name="Matrix" on={sheet()} onClick={() => setSheet(!sheet())} />
          <h1>{card()?.title}</h1>
        </span>
        <span class="which">
          <Show when={videos().length > 1}>
            <IconButton icon="prev" name="The one before" onClick={() => step(-1)} />
          </Show>
          <Names of={called(video()?.factors ?? {}, all())} all={all()} />
          <Show when={video() && video().standing !== "approved"}>
            <span class={["stands", video().standing]}>{STANDS[video().standing]}</span>
          </Show>
          <Show when={videos().length > 1}>
            <IconButton icon="next" name="The next one" onClick={() => step(1)} />
          </Show>
        </span>
        <span>
          <Show when={made()}>
            <button
              type="button"
              class={["main", video().standing]}
              disabled={video().standing === "approved"}
              onClick={() =>
                void act(ask(p.space.name, "approve", of({ args: [`r${made()!.id}`] })))
              }
            >
              <Show when={video().standing === "approved"} fallback="Approve">
                <Icon name="check" />
                Approved
              </Show>
            </button>
          </Show>
          <IconButton
            icon="comments"
            name="Comments"
            on={talk()}
            onClick={() => setTalk(!talk())}
          />
        </span>
      </header>
      <div class="columns">
        <Show when={sheet()}>
          <Matrix
            videos={videos()}
            view={view()}
            onView={setView}
            current={video()?.id}
            onVideo={open}
            group={group()}
            onGroup={(g) => {
              // a comment about a group is made looking at one of it
              const first = videos().find((v) => within(v.factors, g ?? {}));
              if (g && first && !within(video().factors, g)) open(first.id);
              setGroup(g);
            }}
          />
        </Show>
        <Show
          when={src()}
          keyed
          fallback={
            <div class="nothing">
              <p>{video()?.versions.length ? "Its file is gone." : "Nothing has been made yet."}</p>
              <blockquote>{card()?.text}</blockquote>
            </div>
          }
        >
          {(s) => (
            <Player
              ref={(h) => (player = h)}
              src={s}
              marks={about()}
              box={box()}
              onBox={setBox}
              now={now()}
              onNow={setNow}
            />
          )}
        </Show>
        <Show when={talk()}>
          <aside aria-label="Comments">
            <ol>
              <For
                each={[...about()].sort((a, b) => a.at - b.at)}
                keyed={(n) => n.id}
                fallback={<li class="none">No comments yet.</li>}
              >
                {(n) => (
                  <li class={{ done: n().answers.length > 0 }}>
                    <button
                      type="button"
                      onClick={() => {
                        player?.pause();
                        player?.seek(n().at);
                      }}
                    >
                      <span class="by">
                        <b>{n().who}</b>
                        <time>{clock(n().at)}</time>
                      </span>
                      {n().text}
                      {/* what it's about, if that's more than this video */}
                      <Show when={called(n().for, all()).length < all().length}>
                        <span class="names">
                          <Show
                            when={called(n().for, all()).length}
                            fallback={<small>Every video</small>}
                          >
                            <Names of={called(n().for, all())} all={all()} />
                          </Show>
                        </span>
                      </Show>
                    </button>
                    <For each={n().answers}>
                      {(a) => (
                        <p>
                          <Icon name="check" />
                          {a.op === "answer" ? a.text : a.why || a.did}
                        </p>
                      )}
                    </For>
                  </li>
                )}
              </For>
            </ol>
            <Show when={made()}>
              <form onSubmit={say}>
                <textarea
                  name="text"
                  rows="2"
                  aria-label="Comment"
                  placeholder={`Comment on ${words()}`}
                  onFocus={() => player?.pause()}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.shiftKey) return;
                    e.preventDefault();
                    e.currentTarget.form!.requestSubmit();
                  }}
                />
                <span>
                  <time>{clock(now())}</time>
                  <Show when={wrong()}>
                    <span class="wrong" role="alert">
                      {wrong()}
                    </span>
                  </Show>
                  <button type="submit" class="main" aria-label="Send" title="Send">
                    <Icon name="send" />
                  </button>
                </span>
              </form>
            </Show>
          </aside>
        </Show>
      </div>
    </div>
  );
}

/** Factors by their values, each in its colour. */
const Names = (p: { of: { name: string; value: string }[]; all: Axis[] }) => (
  <For each={p.of}>
    {(x) => <span class={["heading", tone(p.all, x.name)]}>{spoken(x.value)}</span>}
  </For>
);
