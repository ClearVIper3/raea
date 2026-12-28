// What somebody said. It's the only thing on the page with a speech bubble, and it looks the same wherever it is: the frame
// it was said of, the person on its corner, and their words coming out of them.
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { here } from "./api.ts";
import { Face, person, Thumb } from "./parts.tsx";

export const Comment = (p: {
  who: string;
  text: string;
  /** a picture of the moment, with what was drawn on it */
  still?: string;
  /** when, and what of */
  tags?: JSX.Element;
  faded?: boolean;
  lit?: boolean;
  onOpen?: () => void;
  onMenu?: (e: MouseEvent) => void;
  children?: JSX.Element;
}) => (
  <div
    class={["comment", { faded: !!p.faded, lit: !!p.lit, still: !!p.still }]}
    onContextMenu={(e) => p.onMenu?.(e)}
  >
    <Show when={p.still}>
      <Thumb src={p.still} />
    </Show>
    <Face who={p.who} />
    <div class="bubble">
      <svg viewBox="0 0 8 10" aria-hidden="true">
        <path d="M8 0v10H0C4 9 7 6 8 0Z" />
      </svg>
      <span class="by">
        <b>{person(p.who).name}</b>
        <Show when={person(p.who).client && !here().guest}>
          <span class="tone">Client</span>
        </Show>
        {p.tags}
      </span>
      <Show when={p.onOpen} fallback={<span class="text">{p.text}</span>}>
        <button type="button" class="text" onClick={() => p.onOpen!()}>
          {p.text}
        </button>
      </Show>
    </div>
    <span class="more">{p.children}</span>
  </div>
);
