// The small things every screen is made of.
import type { JSX } from "@solidjs/web";
import { createSignal, Show } from "solid-js";

/* Lucide's (ISC), as paths */
const ICONS = {
  archive: "M3 4h18v4H3zM5 8v12h14V8M10 12h4",
  back: "m12 19-7-7 7-7M19 12H5",
  check: "M20 6 9 17l-5-5",
  chevron: "m6 9 6 6 6-6",
  close: "M18 6 6 18M6 6l12 12",
  comments: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z",
  filter: "M3 6h18M7 12h10M10 18h4",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  layers: "m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5",
  loud: "M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14",
  mute: "M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6",
  next: "m9 18 6-6-6-6",
  pause: "M7 4h3v16H7zM14 4h3v16h-3z",
  play: "M6 3v18l15-9z",
  plus: "M5 12h14M12 5v14",
  prev: "m15 18-6-6 6-6",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3",
  send: "m5 12 7-7 7 7M12 19V5",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  wide: "M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5",
};
export const Icon = (p: { name: keyof typeof ICONS }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[p.name]} />
  </svg>
);
/** What the browser wants for something that is or isn't so. */
export const yes = (is: boolean) => (is ? "true" : "false");
/** A button that is only an icon, with its name on hover. */
export const IconButton = (p: {
  icon: keyof typeof ICONS;
  name: string;
  on?: boolean;
  off?: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    class={["quiet", { on: !!p.on }]}
    aria-label={p.name}
    aria-pressed={p.on === undefined ? undefined : yes(p.on)}
    title={p.name}
    disabled={p.off}
    onClick={() => p.onClick()}
  >
    <Icon name={p.icon} />
  </button>
);
/** A space's or an identity's logo, or its first letter until it has one. */
export const Logo = (p: { src?: string; name: string }) => (
  <span class="logo">
    <Show when={p.src} fallback={p.name[0]?.toUpperCase()}>
      <img src={p.src} alt="" />
    </Show>
  </span>
);
/** Something shown over the page, until it's closed or pressed beside. */
export const Sheet = (p: { name: string; onClose: () => void; children: JSX.Element }) => (
  <dialog
    aria-label={p.name}
    ref={(d) => queueMicrotask(() => d.showModal())}
    onClose={() => p.onClose()}
    onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
  >
    {p.children}
  </dialog>
);
/** Something to fill in, over the page. It says what went wrong and stays open if it couldn't be done. */
export function Ask(p: {
  title: string;
  does: string;
  onDo: (given: Record<string, string>) => Promise<unknown>;
  onClose: () => void;
  children: JSX.Element;
}) {
  const [wrong, setWrong] = createSignal("");
  const go = async (e: SubmitEvent) => {
    e.preventDefault();
    const given = Object.fromEntries(new FormData(e.currentTarget as HTMLFormElement));
    try {
      await p.onDo(given as Record<string, string>);
      p.onClose();
    } catch (x) {
      setWrong((x as Error).message);
    }
  };
  return (
    <Sheet name={p.title} onClose={p.onClose}>
      <form onSubmit={go}>
        <h2>{p.title}</h2>
        {p.children}
        <Show when={wrong()}>
          <p class="wrong" role="alert">
            {wrong()}
          </p>
        </Show>
        <button type="submit" class="main">
          {p.does}
        </button>
      </form>
    </Sheet>
  );
}
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${`${Math.floor(seconds % 60)}`.padStart(2, "0")}`;
