// A project's videos by their factors. A square is a video and says where it stands; a heading is everything under it.
import { createMemo, For, Show } from "solid-js";
import type { Standing, Video } from "../sdk/edit/review.ts";
import { arrange, called, STANDS, spoken, tone, type View } from "./arrange.ts";
import { Icon, IconButton, yes } from "./parts.tsx";

const MARK: Partial<Record<Standing, "check" | "undo">> = { approved: "check", changes: "undo" };
export type Group = Record<string, string>;
const same = (a: Group | undefined, b: Group) => JSON.stringify(a) === JSON.stringify(b);

export function Matrix(p: {
  videos: Video[];
  view: View;
  onView: (v: View) => void;
  current?: string;
  onVideo: (id: string) => void;
  /** what a comment would be about, if it's a group */
  group?: Group;
  onGroup: (g?: Group) => void;
}) {
  const m = createMemo(() => arrange(p.videos, p.view)),
    deep = () => Math.max(1, m().side.length);
  const Heading = (h: { name: string; value: string; where: Group; area: string }) => (
    <button
      type="button"
      class={["heading", tone(m().axes, h.name)]}
      style={{ "grid-area": h.area }}
      aria-pressed={yes(same(p.group, h.where))}
      onClick={() => p.onGroup(same(p.group, h.where) ? undefined : h.where)}
    >
      {spoken(h.value)}
    </button>
  );
  return (
    <div
      class="matrix"
      style={{
        "grid-template-columns": `repeat(${deep()}, minmax(max-content, auto)) repeat(${Math.max(1, m().columns.length)}, minmax(72px, 104px))`,
        "grid-template-rows": `auto repeat(${Math.max(1, m().rows)}, minmax(56px, auto))`,
      }}
    >
      <div class="corner" style={{ "grid-area": `1 / 1 / 2 / ${deep() + 1}` }}>
        <Show when={m().axes.length}>
          <Filter axes={m().axes} view={p.view} onView={p.onView} />
        </Show>
        <button
          type="button"
          class="heading"
          aria-pressed={yes(same(p.group, {}))}
          onClick={() => p.onGroup(same(p.group, {}) ? undefined : {})}
        >
          All <small>{m().seen.length}</small>
        </button>
      </div>
      <For each={m().columns}>
        {(value, i) => (
          <Heading
            name={m().column.name}
            value={value}
            where={{ [m().column.name]: value }}
            area={`1 / ${deep() + 1 + i()}`}
          />
        )}
      </For>
      <For each={m().side}>
        {(level, l) => (
          <For each={level}>
            {(h) => (
              <Heading
                {...h}
                area={`${h.at + 2} / ${l() + 1} / ${h.at + 2 + h.size} / ${l() + 2}`}
              />
            )}
          </For>
        )}
      </For>
      <For each={m().cells}>
        {(c) => (
          <div class="cell" style={{ "grid-area": `${c.row + 2} / ${deep() + 1 + c.col}` }}>
            <For each={c.videos}>
              {(v) => (
                <button
                  type="button"
                  class={v.standing}
                  title={`${
                    called(v.factors, m().axes)
                      .map((x) => spoken(x.value))
                      .join(", ") || "The video"
                  }: ${STANDS[v.standing]}`}
                  aria-current={v.id === p.current ? "true" : undefined}
                  onClick={() => p.onVideo(v.id)}
                >
                  <Show when={MARK[v.standing]} fallback={p.videos.indexOf(v) + 1}>
                    <Icon name={MARK[v.standing]!} />
                  </Show>
                </button>
              )}
            </For>
          </div>
        )}
      </For>
    </div>
  );
}

function Filter(p: {
  axes: { name: string; values: string[] }[];
  view: View;
  onView: (v: View) => void;
}) {
  const less = () => p.view.off.length > 0 || Object.values(p.view.hidden).some((l) => l.length);
  const flip = (l: string[] = [], x: string) =>
    l.includes(x) ? l.filter((y) => y !== x) : [...l, x];
  return (
    <>
      <button type="button" class="quiet" popovertarget="filter" title="Filter" aria-label="Filter">
        <Icon name="filter" />
        <Show when={less()}>
          <i />
        </Show>
      </button>
      <div id="filter" popover="auto">
        <For each={p.axes}>
          {(a) => (
            <fieldset class={tone(p.axes, a.name)}>
              <label>
                {a.name}
                <input
                  type="checkbox"
                  role="switch"
                  checked={!p.view.off.includes(a.name)}
                  onChange={() => p.onView({ ...p.view, off: flip(p.view.off, a.name) })}
                />
              </label>
              <For each={a.values}>
                {(value) => (
                  <button
                    type="button"
                    class="heading"
                    aria-pressed={yes(!p.view.hidden[a.name]?.includes(value))}
                    onClick={() => {
                      const hidden = flip(p.view.hidden[a.name], value);
                      if (hidden.length < a.values.length)
                        p.onView({ ...p.view, hidden: { ...p.view.hidden, [a.name]: hidden } });
                    }}
                  >
                    {spoken(value)}
                  </button>
                )}
              </For>
            </fieldset>
          )}
        </For>
        <Show when={less()}>
          {" "}
          <IconButton
            icon="undo"
            name="Show everything"
            onClick={() => p.onView({ off: [], hidden: {} })}
          />
        </Show>
      </div>
    </>
  );
}
