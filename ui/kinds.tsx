// The kinds of thing a report shows, each named on a strip across its top, so what's under it is never in doubt. An idea,
// a pattern and a reference can be starred as what they are; the rest is evidence.
import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import type { Liked } from "../sdk/edit/learned.ts";
import { here, type Space } from "./api.ts";
import { act, Icon, type IconName, person, yes } from "./parts.tsx";
import { decide, type Found } from "./posts.tsx";

const KINDS = {
  idea: ["Idea", "clapper"],
  pattern: ["Pattern", "layers"],
  reference: ["Reference", "clip"],
  comments: ["Comments", "comments"],
  chart: ["Chart", "rise"],
} satisfies Record<string, [string, IconName]>;
export type Kind = keyof typeof KINDS;

export const Kinds = (p: {
  is: Kind;
  /** what it's of, in a few words */
  note?: string;
  star?: JSX.Element;
  children: JSX.Element;
}) => (
  <section class={["kind", { open: p.is === "comments" }]} aria-label={KINDS[p.is][0]}>
    <header>
      <Icon name={KINDS[p.is][1]} />
      <b>{KINDS[p.is][0]}</b>
      <small>{p.note}</small>
      {p.star}
    </header>
    <div>{p.children}</div>
  </section>
);

/** Who starred something; of several posts together, whoever starred every one of them. */
export const stars = (known: Found, is: Liked["kind"], what: string[]) =>
  (is === "reference" ? what.map((id) => ["", id]) : [what])
    .map(
      ([project, title]) =>
        known.liked.find((x) => x.kind === is && x.project === project && x.title === title)?.who ??
        [],
    )
    .reduce((a, b) => a.filter((w) => b.includes(w)));
/** What a group of factors is starred as: a pattern somebody put together, instead of a report. */
export const mix = (factors: Record<string, string>) => [
  "",
  Object.entries(factors)
    .sort(([a], [b]) => a.localeCompare(b))
    .map((x) => x.join("="))
    .join("; "),
];
/** Stars an idea or a pattern by its project and title, or posts as references by their ids; with how many people have. */
export const Star = (p: { space: Space; known: Found; is: Liked["kind"]; what: string[] }) => {
  const who = () => stars(p.known, p.is, p.what),
    mine = () => who().includes(here().person);
  return (
    <Show when={!here().guest}>
      <button
        type="button"
        class="star"
        aria-pressed={yes(mine())}
        data-tip={
          who()
            .map((w) => person(w).name)
            .join(", ") || `You like this ${p.is}, and want more like it`
        }
        onClick={() => void act(decide(p.space, mine() ? "unlike" : "like", [p.is, ...p.what]))}
      >
        <Icon name="star" />
        {mine() ? "Starred" : `Star ${p.is}`}
        <Show when={who().length}>
          <small>{who().length}</small>
        </Show>
      </button>
    </Show>
  );
};
