// Projects as cards, each saying where it stands, and under them what happened lately.
import { createMemo, createSignal, For, Loading, Show } from "solid-js";
import type { Video } from "../sdk/edit/review.ts";
import type { Job } from "../sdk/serve.ts";
import { ask, changed, file, type Space } from "./api.ts";
import { summary } from "./arrange.ts";
import { Footage } from "./footage.tsx";
import { logo } from "./main.tsx";
import { Icon, Logo } from "./parts.tsx";

const last = (v?: Video) => v?.versions.findLast((r) => r.there);
/** The picture a project goes by: the first video still to look at, or else its first. */
const face = (videos: Video[]) =>
  last(videos.find((v) => v.standing === "review" && last(v)) ?? videos.find((v) => last(v)));

export function Projects(p: {
  spaces: Space[];
  one?: boolean;
  jobs: Job[];
  onOpen: (space: string, project: string) => void;
  onNew?: () => void;
}) {
  const [old, setOld] = createSignal(false),
    all = () =>
      p.spaces.flatMap((s) => s.projects.map((x) => ({ s, x, id: `${s.name}/${x.name}` }))),
    cards = () => all().filter((c) => c.x.archived === old());
  return (
    <div class="scroll">
      <Show when={p.one}>
        <header class="space">
          <Logo src={logo(p.spaces[0])} name={p.spaces[0].title} />
          <h1>{p.spaces[0].title}</h1>
          <p>{p.spaces[0].text}</p>
        </header>
      </Show>
      <section class="cards" aria-label="Projects">
        <Show when={p.onNew && !old()}>
          <button type="button" class="card new" onClick={() => p.onNew!()}>
            <span>
              <Icon name="plus" />
            </span>
            New project
          </button>
        </Show>
        <For each={cards()} keyed={(c) => c.id}>
          {(c) => (
            <Loading fallback={<span class="card" />}>
              <Card
                space={c().s}
                name={c().x.name}
                title={c().x.title}
                whose={!p.one}
                doing={p.jobs.some(
                  (j) =>
                    j.space === c().s.name &&
                    j.project === c().x.name &&
                    ["waiting", "running"].includes(j.state),
                )}
                onOpen={() => p.onOpen(c().s.name, c().x.name)}
              />
            </Loading>
          )}
        </For>
      </section>
      <Show when={old() || all().some((c) => c.x.archived)}>
        <button type="button" class="put" onClick={() => setOld(!old())}>
          <Icon name={old() ? "back" : "archive"} />
          {old() ? "Back to what's going on" : "Archived"}
        </button>
      </Show>
      <Show when={p.one}>
        <Loading>
          <Footage space={p.spaces[0]} jobs={p.jobs} />
        </Loading>
        <Loading>
          <Lately space={p.spaces[0]} onOpen={(x) => p.onOpen(p.spaces[0].name, x)} />
        </Loading>
      </Show>
    </div>
  );
}

function Card(p: {
  space: Space;
  name: string;
  title: string;
  whose: boolean;
  /** something is being done in it now */
  doing: boolean;
  onOpen: () => void;
}) {
  const videos = createMemo(async () => {
      changed(p.space.name);
      return ask(p.space.name, "videos", { project: p.name });
    }),
    [over, setOver] = createSignal(false),
    is = () => summary(videos()),
    src = () => face(videos()) && file(p.space.name, p.name, face(videos())!.file);
  return (
    <button
      type="button"
      class="card"
      onClick={() => p.onOpen()}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
    >
      <Show when={src()}>
        <Film src={src()!} plays={over()} />
      </Show>
      <Show when={p.whose}>
        <Logo src={logo(p.space)} name={p.space.title} />
      </Show>
      <span class="says">
        <b>{p.title}</b>
        <span class={["stands", is().standing]}>{p.doing ? "Being worked on" : is().text}</span>
      </span>
    </button>
  );
}
/** A video as a picture of itself, until it's pointed at. */
const Film = (p: { src: string; plays: boolean }) => {
  let v!: HTMLVideoElement;
  const play = () => {
    if (p.plays) void v?.play().catch(() => {});
    else v?.pause();
    return "";
  };
  return (
    <video
      ref={v}
      src={`${p.src}#t=1`}
      muted
      loop
      playsinline
      preload="metadata"
      data-plays={play()}
    />
  );
};

type Did = { project: string; who: string; what: string; id: number };
function Lately(p: { space: Space; onOpen: (project: string) => void }) {
  const all = createMemo(async () => {
    changed(p.space.name);
    const logs = await Promise.all(
      p.space.projects.map(async ({ name }) =>
        (await ask(p.space.name, "log", { project: name })).flatMap((e): Did[] => {
          const what =
            e.op === "note"
              ? `said “${e.text}”`
              : e.op === "approve"
                ? "approved a video"
                : e.op === "answer"
                  ? `said “${e.text}”`
                  : e.op === "render" && e.stands
                    ? "made"
                    : "";
          return what ? [{ project: name, who: e.who, what, id: e.id }] : [];
        }),
      ),
    );
    const out: (Did & { times: number })[] = [];
    // the same thing done several times over is one line
    for (const d of logs.flat().sort((a, b) => b.id - a.id)) {
      const before = out.at(-1);
      if (
        before &&
        [before.project, before.who, before.what].join() === [d.project, d.who, d.what].join()
      )
        before.times++;
      else out.push({ ...d, times: 1 });
    }
    return out.slice(0, 12);
  });
  return (
    <Show when={all().length}>
      <section class="lately">
        <h2>Lately</h2>
        <For each={all()} keyed={(d) => d.id}>
          {(d) => (
            <button type="button" onClick={() => p.onOpen(d().project)}>
              <b>{p.space.projects.find((x) => x.name === d().project)?.title}</b>
              <span>
                {d().who}{" "}
                {d().what === "made"
                  ? `made ${d().times} video${d().times > 1 ? "s" : ""}`
                  : d().what === "approved a video" && d().times > 1
                    ? `approved ${d().times} videos`
                    : d().what}
              </span>
            </button>
          )}
        </For>
      </section>
    </Show>
  );
}
