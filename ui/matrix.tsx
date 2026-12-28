// A project's videos by their factors. A square is a video and says where it stands; a heading is everything under it.
import type { JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import type { Standing, Video } from "../sdk/edit/review.ts";
import { type Axis, arrange, called, STANDS, same, spoken, tone, type View } from "./arrange.ts";
import { Face, Icon, IconButton, Pop, yes } from "./parts.tsx";

const MARK: Partial<Record<Standing, "check" | "undo">> = { approved: "check", changes: "undo" };
export type Group = Record<string, string>;

export function Matrix(p: {
  videos: Video[];
  view: View;
  onView: (v: View) => void;
  current?: string;
  onVideo: (id: string) => void;
  /** back to only the video */
  onAlone: () => void;
  /** what a comment would be about, if it's a group */
  group?: Group;
  onGroup: (g?: Group) => void;
  /** a picture of a video */
  still: (v: Video) => string | undefined;
  /** who said what still waits, and of which videos */
  said: { who: string; of: Group }[];
  onMenu: (e: MouseEvent, group: Group) => void;
}) {
  const m = createMemo(() => arrange(p.videos, p.view)),
    deep = () => Math.max(1, m().side.length),
    pick = (g: Group) => p.onGroup(same(p.group, g) ? undefined : g),
    faces = (of: Group) => [...new Set(p.said.filter((s) => same(s.of, of)).map((s) => s.who))],
    // what a value looks like: the first video that has it
    looks = (name: string, value: string) => {
      const v = p.videos.find((x) => x.factors[name] === value && p.still(x));
      return v && p.still(v);
    };
  const Heading = (h: {
    name?: string;
    where: Group;
    style?: JSX.CSSProperties;
    children: JSX.Element;
  }) => (
    <button
      type="button"
      class={["tone", h.name ? tone(m().axes, h.name) : "all"]}
      style={h.style}
      aria-pressed={yes(same(p.group, h.where))}
      onClick={() => pick(h.where)}
      onContextMenu={(e) => p.onMenu(e, h.where)}
    >
      <span>{h.children}</span>
      <Faces who={faces(h.where)} />
    </button>
  );
  return (
    <div
      class="matrix"
      style={{
        "grid-template-columns": `repeat(${deep()}, minmax(${deep() > 1 ? 76 : 148}px, auto)) repeat(${Math.max(1, m().columns.length)}, minmax(62px, 1fr))`,
        "grid-template-rows": `auto repeat(${Math.max(1, m().rows)}, minmax(40px, 112px))`,
      }}
    >
      <div class="corner" style={{ "grid-area": `1 / 1 / 2 / ${deep() + 1}` }}>
        <Show when={m().axes.length}>
          <Filter axes={m().axes} view={p.view} onView={p.onView} />
        </Show>
        <Heading where={{}}>
          Everything <small>{m().seen.length}</small>
        </Heading>
      </div>
      <For each={m().columns}>
        {(value, i) => (
          <div class="column" style={{ "grid-area": `1 / ${deep() + 1 + i()}` }}>
            <Show when={looks(m().column.name, value)}>
              <img src={looks(m().column.name, value)} alt="" />
            </Show>
            <Show when={value}>
              <Heading name={m().column.name} where={{ [m().column.name]: value }}>
                {spoken(value)}
              </Heading>
            </Show>
          </div>
        )}
      </For>
      <For each={m().side}>
        {(level, l) => (
          <For each={level}>
            {(h) => (
              <Show when={h.value}>
                <Heading
                  name={h.name}
                  where={h.where}
                  style={{
                    "grid-area": `${h.at + 2} / ${l() + 1} / ${h.at + 2 + h.size} / ${l() + 2}`,
                  }}
                >
                  {spoken(h.value)}
                </Heading>
              </Show>
            )}
          </For>
        )}
      </For>
      <For each={m().cells}>
        {(c) => (
          <div class="cell" style={{ "grid-area": `${c.row + 2} / ${deep() + 1 + c.col}` }}>
            <For each={c.videos}>
              {(v) => {
                const of = Object.fromEntries(
                  called(v.factors, m().axes).map((x) => [x.name, x.value]),
                );
                return (
                  <button
                    type="button"
                    class={[
                      v.standing,
                      { of: !!p.group && Object.entries(p.group).every(([k, x]) => of[k] === x) },
                    ]}
                    aria-label={`Cut ${p.videos.indexOf(v) + 1}, ${STANDS[v.standing]}`}
                    title={`${Object.values(of).map(spoken).join(", ") || "The video"}: ${STANDS[v.standing]}`}
                    aria-current={v.id === p.current ? "true" : undefined}
                    onClick={() => p.onVideo(v.id)}
                    onDblClick={() => p.onAlone()}
                    onContextMenu={(e) => p.onMenu(e, of)}
                  >
                    <Show when={MARK[v.standing]} fallback={p.videos.indexOf(v) + 1}>
                      <Icon name={MARK[v.standing]!} />
                    </Show>
                    <Faces who={faces(of)} />
                  </button>
                );
              }}
            </For>
          </div>
        )}
      </For>
    </div>
  );
}
const Faces = (p: { who: string[] }) => (
  <Show when={p.who.length}>
    <span class="faces">
      <For each={p.who.slice(0, 3)}>{(w) => <Face who={w} />}</For>
    </span>
  </Show>
);

export function Filter(p: { axes: Axis[]; view: View; onView: (v: View) => void }) {
  const less = () => p.view.off.length > 0 || Object.values(p.view.hidden).some((l) => l.length),
    flip = (l: string[] = [], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  return (
    <Pop
      class="filter"
      button={(id) => (
        <IconButton icon="filter" name="Filter" class="solid" opens={id}>
          <Show when={less()}>
            <i />
          </Show>
        </IconButton>
      )}
    >
      <For each={p.axes} keyed={(a) => a.name}>
        {(a) => (
          <fieldset class={tone(p.axes, a().name)}>
            <label>
              {a().name}
              <input
                type="checkbox"
                role="switch"
                checked={!p.view.off.includes(a().name)}
                onChange={() => p.onView({ ...p.view, off: flip(p.view.off, a().name) })}
              />
            </label>
            <Show when={!p.view.off.includes(a().name)}>
              <For each={a().values}>
                {(value) => (
                  <button
                    type="button"
                    class="tone"
                    aria-pressed={yes(!p.view.hidden[a().name]?.includes(value))}
                    onClick={() => {
                      const hidden = flip(p.view.hidden[a().name], value);
                      if (hidden.length < a().values.length)
                        p.onView({ ...p.view, hidden: { ...p.view.hidden, [a().name]: hidden } });
                    }}
                  >
                    {spoken(value)}
                  </button>
                )}
              </For>
            </Show>
          </fieldset>
        )}
      </For>
      <Show when={less()}>
        <button type="button" class="solid" onClick={() => p.onView({ off: [], hidden: {} })}>
          Reset
        </button>
      </Show>
    </Pop>
  );
}
