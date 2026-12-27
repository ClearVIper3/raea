// Drawing on the picture: a press is a spot and a drag is a shape, and what it's about is said right there.
import { createSignal, For } from "solid-js";
import type { Ink } from "../sdk/edit/cut.ts";
import { Face, type IconName, IconButton, Icon } from "./parts.tsx";

type Point = [x: number, y: number];
type Tool = "box" | "arrow" | "pen";
const TOOLS: [Tool, string, IconName][] = [
  ["box", "Box", "square"],
  ["arrow", "Arrow", "arrow"],
  ["pen", "Pen", "pen"],
];
/** What a drag draws, in lines from point to point. `wide` is the picture's width over its height, so a circle is round. */
export function shape(tool: Tool, along: Point[], wide: number): Ink {
  const a = along[0],
    b = along.at(-1)!,
    far = Math.hypot((b[0] - a[0]) * wide, b[1] - a[1]),
    // from a point, so far at an angle
    out = ([x, y]: Point, angle: number, by: number): Point => [
      Math.max(0, Math.min(1, x + (Math.cos(angle) * by) / wide)),
      Math.max(0, Math.min(1, y + Math.sin(angle) * by)),
    ];
  if (far < 0.015 && along.length < 6)
    return [Array.from({ length: 17 }, (_, i) => out(a, (i * Math.PI) / 8, 0.02))];
  if (tool === "pen") return [along];
  if (tool === "box") return [[a, [b[0], a[1]], b, [a[0], b[1]], a]];
  const back = Math.atan2(b[1] - a[1], (b[0] - a[0]) * wide) + Math.PI;
  return [
    [a, b],
    [out(b, back - 0.5, 0.04), b, out(b, back + 0.5, 0.04)],
  ];
}
/** Lines on a picture, yellow with a dark edge so they show on anything. */
export const Marks = (p: { ink: Ink }) => (
  <svg class="marks" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
    <For each={["edge", "line"]}>
      {(c) => (
        <path class={c} d={p.ink.map((l) => `M${l.map((q) => q.join(" ")).join("L")}`).join("")} />
      )}
    </For>
  </svg>
);

export function Markup(p: {
  /** who's saying it, and about when */
  who: string;
  at: string;
  wide: number;
  onSend: (text: string, ink: Ink) => void;
}) {
  const [tool, setTool] = createSignal<Tool>("box"),
    [drawn, setDrawn] = createSignal<Ink[]>([]),
    [now, setNow] = createSignal<Point[]>([]),
    [text, setText] = createSignal("");
  let field!: HTMLInputElement;
  const at = (e: PointerEvent): Point => {
      const r = (e.currentTarget as Element).getBoundingClientRect(),
        share = (n: number) => +Math.max(0.005, Math.min(0.995, n)).toFixed(4);
      return [share((e.clientX - r.left) / r.width), share((e.clientY - r.top) / r.height)];
    },
    ink = () => [...drawn(), ...(now().length ? [shape(tool(), now(), p.wide)] : [])].flat(),
    // the words go under the last mark while there's room there
    low = () => Math.max(0, ...(drawn().at(-1)?.flat() ?? []).map((q) => q[1]));
  return (
    <>
      <div
        class="draw"
        role="img"
        aria-label="Mark the picture"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setNow([at(e)]);
        }}
        onPointerMove={(e) => {
          const q = at(e);
          if (now().length) setNow((l) => [...l, q]);
        }}
        onPointerUp={() => {
          const made = shape(tool(), now(), p.wide);
          setDrawn((l) => [...l, made]);
          setNow([]);
          field.focus();
        }}
      >
        <Marks ink={ink()} />
      </div>
      <div class="tools" role="toolbar" aria-label="Markup">
        <For each={TOOLS}>
          {([is, name, icon]) => (
            <IconButton icon={icon} name={name} on={tool() === is} onClick={() => setTool(is)} />
          )}
        </For>
        <IconButton
          icon="undo"
          name="Undo"
          off={!drawn().length}
          onClick={() => setDrawn((l) => l.slice(0, -1))}
        />
      </div>
      <form
        class={["field", { away: now().length > 0 }]}
        style={low() && low() < 0.8 ? { top: `calc(${low() * 100}% + 14px)` } : { bottom: "12px" }}
        onSubmit={(e) => {
          e.preventDefault();
          if (text().trim() || drawn().length) p.onSend(text().trim() || "Look here", ink());
        }}
      >
        <Face who={p.who} />
        <input
          ref={(f) => {
            field = f;
            queueMicrotask(() => f.focus());
          }}
          autocomplete="off"
          aria-label="Comment"
          placeholder={`Comment at ${p.at}`}
          onInput={(e) => setText(e.currentTarget.value)}
        />
        <button
          type="submit"
          class="go"
          aria-label="Send"
          data-tip="Send"
          disabled={!text().trim() && !drawn().length}
        >
          <Icon name="send" />
        </button>
      </form>
    </>
  );
}
