// The small things every screen is made of.
import type { JSX } from "@solidjs/web";
import { createSignal, For, Show } from "solid-js";
import "./pip.js";
import { file, here } from "./api.ts";
import type { Axis } from "./arrange.ts";
import { spoken, tone } from "./arrange.ts";
import { ICONS } from "./icons.ts";

declare module "@solidjs/web" {
  namespace JSX {
    interface IntrinsicElements {
      "pip-avatar": { state?: string; color?: string; paused?: boolean };
    }
  }
}
export type IconName = keyof typeof ICONS;
export const Icon = (p: { name: IconName }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[p.name]} />
  </svg>
);
/** What the browser wants for something that is or isn't so. */
export const yes = (is: boolean) => (is ? "true" : "false");
/** A button that is only an icon, with its name on hover. */
export const IconButton = (p: {
  icon: IconName;
  name: string;
  on?: boolean;
  off?: boolean;
  class?: string;
  opens?: string;
  children?: JSX.Element;
  onClick?: (e: MouseEvent) => void;
}) => (
  <button
    type="button"
    class={["quiet", p.class ?? "", { on: !!p.on }]}
    aria-label={p.name}
    aria-pressed={p.on === undefined ? undefined : yes(p.on)}
    data-tip={p.name}
    disabled={p.off}
    popovertarget={p.opens}
    onClick={(e) => p.onClick?.(e)}
  >
    <Icon name={p.icon} />
    {p.children}
  </button>
);
/** The name of whatever is under the pointer, if it's only an icon. One for the whole page. */
export function Tips() {
  let tip!: HTMLSpanElement;
  const show = (e: Event) => {
    const of = (e.target as Element).closest?.("[data-tip]");
    if (!of || e.type === "pointerdown") return tip.matches(":popover-open") && tip.hidePopover();
    const r = of.getBoundingClientRect(),
      beside = !!of.closest("nav.rail");
    tip.textContent = of.getAttribute("data-tip");
    tip.showPopover();
    const w = tip.offsetWidth,
      h = tip.offsetHeight,
      below = r.bottom + 8 + h < innerHeight ? r.bottom + 8 : r.top - 8 - h;
    tip.style.left = `${beside ? r.right + 8 : Math.max(8, Math.min(innerWidth - w - 8, r.left + (r.width - w) / 2))}px`;
    tip.style.top = `${beside ? r.top + (r.height - h) / 2 : below}px`;
  };
  addEventListener("pointerover", (e) => (e as PointerEvent).pointerType === "mouse" && show(e));
  addEventListener("pointerdown", show, true);
  return <span ref={tip} class="tip" popover="manual" />;
}

/** A space's or an identity's logo, or its first letter until it has one. */
export const Logo = (p: { src?: string; name: string; class?: string }) => (
  <span class={["logo", p.class ?? ""]}>
    <Show when={p.src} fallback={p.name[0]?.toUpperCase()}>
      <img src={p.src} alt="" />
    </Show>
  </span>
);

const NAMES =
    "Biscuit Mochi Waffles Pepper Ziggy Socks Olive Maple Figaro Noodle Miso Clementine Tofu Marble Juniper Boots Pumpkin Sesame Churro Whiskers Hazel Domino Truffle Gizmo Poppy Mittens Pretzel Cosmo Dumpling Luna Bagel Simba Cricket Nacho Willow Popcorn Felix Crumpet Pixel Ginger Bandit Muffin Toast Smudge Peanut Cleo Bean Tater Sprout Fudge Button Turnip Shadow Nimbus Beans Kiwi Radish".split(
      " ",
    ),
  // kept away from the red, amber, green and blue that say how things stand
  COLOURS = [
    "#8b5cf6",
    "#ec4899",
    "#f97316",
    "#06a5b8",
    "#a3a11a",
    "#c084fc",
    "#b5764c",
    "#64809c",
  ];
/** A project's agent goes by a name and a colour of its own, the same every time. */
export function agentOf(project: string) {
  let n = 0;
  for (const c of project) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return { name: NAMES[n % NAMES.length], colour: COLOURS[(n >>> 8) % COLOURS.length] };
}
/** An agent. It moves while it works, and sits still once it's done. */
export const Cat = (p: { of: string; live?: boolean }) => (
  <span class="face cat">
    <pip-avatar
      aria-hidden="true"
      state={p.live ? "working" : "idle"}
      color={agentOf(p.of).colour}
      paused={!p.live}
    />
  </span>
);
/** What someone is called, and their photo if there's one. */
export const person = (who: string) => {
  const w = here().people.find((x) => [x.name, x.title].includes(who));
  return { name: w?.title ?? who, photo: w?.photo && file(w.photo) };
};
export const Face = (p: { who: string }) => (
  <span class="face">
    <Show when={person(p.who).photo} fallback={<Icon name="user" />}>
      <img src={person(p.who).photo} alt="" />
    </Show>
  </span>
);

export type Tone = "bad" | "soon" | "you" | "good" | "calm";
export type Sign = { icon: IconName; tone: Tone; says: string };
/** How something stands, as a coloured dot with a picture in it. */
export const Badge = (p: { of: Sign }) => (
  <span role="img" aria-label={p.of.says} class={["badge", p.of.tone]}>
    <Icon name={p.of.icon} />
  </span>
);
/** Factors by their values, each in its colour. Two at most, unless there's room. */
export const Names = (p: { of: { name: string; value: string }[]; all: Axis[]; most?: number }) => (
  <>
    <For each={p.of.slice(0, p.most ?? 9)}>
      {(x) => <span class={["tone", tone(p.all, x.name)]}>{spoken(x.value)}</span>}
    </For>
    <Show when={p.of.length > (p.most ?? 9)}>
      <small>+{p.of.length - p.most!}</small>
    </Show>
  </>
);
/** A choice between two or three things, one of which is so. */
export const Seg = <T extends string>(p: {
  name: string;
  of: { is: T; says: JSX.Element; icon?: IconName; n?: number }[];
  at: T;
  onPick: (is: T) => void;
}) => (
  <span class="seg" role="group" aria-label={p.name}>
    <For each={p.of} keyed={(o) => o.is}>
      {(o) => (
        <button type="button" aria-pressed={yes(o().is === p.at)} onClick={() => p.onPick(o().is)}>
          <Show when={o().icon}>
            <Icon name={o().icon!} />
          </Show>
          <span>{o().says}</span>
          <Show when={o().n !== undefined}>
            <small>{o().n}</small>
          </Show>
        </button>
      )}
    </For>
  </span>
);
/** The top of a page that isn't a space's or a project's. */
export const Top = (p: {
  title: string;
  logo?: JSX.Element;
  onBack?: () => void;
  children?: JSX.Element;
}) => (
  <header class="top">
    <Show when={p.onBack}>
      <IconButton icon="back" name="Back" onClick={() => p.onBack!()} />
    </Show>
    {p.logo}
    <h1>{p.title}</h1>
    <span class="gap" />
    {p.children}
  </header>
);

let count = 0;
/** What opens under a button. */
export function Pop(p: {
  button: (id: string) => JSX.Element;
  class?: string;
  children: JSX.Element;
}) {
  const id = `pop${++count}`;
  return (
    <>
      {p.button(id)}
      <div id={id} popover="auto" class={["pop", p.class ?? ""]}>
        {p.children}
      </div>
    </>
  );
}
/** Something shown over the page, until it's closed or pressed beside. */
export const Sheet = (p: {
  name: string;
  class?: string;
  onClose: () => void;
  children: JSX.Element;
}) => (
  <dialog
    aria-label={p.name}
    class={p.class}
    ref={(d) => queueMicrotask(() => d.showModal())}
    onClose={() => p.onClose()}
    onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
  >
    <IconButton
      icon="close"
      name="Close"
      class="shut"
      onClick={(e) => (e.currentTarget as Element).closest("dialog")!.close()}
    />
    {p.children}
  </dialog>
);
/** Something to fill in, over the page. It stays open if it couldn't be done. */
export const Ask = (p: {
  title: string;
  does: string;
  class?: string;
  onDo: (given: Record<string, string>, files: Record<string, File>) => Promise<unknown>;
  onClose: () => void;
  children: JSX.Element;
}) => (
  <Sheet name={p.title} class={p.class} onClose={p.onClose}>
    <form
      class="ask"
      onSubmit={async (e) => {
        e.preventDefault();
        const all = [...new FormData(e.currentTarget as HTMLFormElement)],
          is = (file: boolean) =>
            Object.fromEntries(all.filter(([, v]) => v instanceof File === file)) as any;
        if (await act(p.onDo(is(false), is(true)))) p.onClose();
      }}
    >
      <h2>{p.title}</h2>
      {p.children}
      <button type="submit" class="main">
        {p.does}
      </button>
    </form>
  </Sheet>
);
/** A picture to choose, shown as it will be. */
export const Picture = (p: {
  name: string;
  src?: string;
  class?: string;
  children?: JSX.Element;
  onPick?: (f: File) => void;
}) => {
  const [mine, setMine] = createSignal<string>();
  return (
    <label class={["pick", p.class ?? ""]} data-tip={p.name}>
      <Show when={mine() ?? p.src} fallback={p.children ?? <Icon name="image" />}>
        <img src={mine() ?? p.src} alt="" />
      </Show>
      <input
        type="file"
        name="picture"
        accept="image/*"
        aria-label={p.name}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (!f) return;
          setMine(URL.createObjectURL(f));
          p.onPick?.(f);
        }}
      />
    </label>
  );
};
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${`${Math.floor(seconds % 60)}`.padStart(2, "0")}`;

export type Item = {
  name: string;
  icon?: IconName;
  logo?: { src?: string; name: string };
  hint?: string;
  danger?: boolean;
  run: () => void;
};
type Off = false | undefined | "" | 0;
const [menu, setMenu] = createSignal<{ x: number; y: number; name?: string; groups: Item[][] }>();
/** What can be done to whatever was pressed, by a right-click or a button. Groups have a line between them. */
export function choices(e: MouseEvent, groups: (Item | Off)[][], name?: string) {
  e.preventDefault();
  e.stopPropagation();
  const all = groups.map((g) => g.filter((i): i is Item => !!i)).filter((g) => g.length),
    r = (e.currentTarget as Element).getBoundingClientRect();
  if (all.length)
    setMenu({
      name,
      groups: all,
      ...(e.type === "contextmenu"
        ? { x: e.clientX, y: e.clientY }
        : { x: r.right - 220, y: r.bottom + 6 }),
    });
}
const [told, setTold] = createSignal<{ says: string; wrong?: boolean; undo?: () => void }>();
let later: ReturnType<typeof setTimeout>;
/** Says what was done, with the way back if there is one. */
export function tell(says: string, more: { wrong?: boolean; undo?: () => void } = {}) {
  clearTimeout(later);
  setTold({ says, ...more });
  later = setTimeout(() => setTold(), more.undo || more.wrong ? 8000 : 3000);
}
/** Does something, and says so if it couldn't be done. */
export async function act(what: Promise<unknown>, says?: string, undo?: () => void) {
  try {
    await what;
    if (says) tell(says, { undo });
    return true;
  } catch (e) {
    tell((e as Error).message, { wrong: true });
    return false;
  }
}
/** The menu that's open and the word that's being said, if there are any. */
export const Said = () => (
  <>
    <Show when={menu()} keyed>
      {(m) => (
        <div
          class="pop menu"
          role="menu"
          popover="auto"
          ref={(d) =>
            queueMicrotask(() => {
              d.showPopover();
              d.style.left = `${Math.max(8, Math.min(m.x, innerWidth - d.offsetWidth - 8))}px`;
              d.style.top = `${Math.max(8, Math.min(m.y, innerHeight - d.offsetHeight - 8))}px`;
              d.querySelector("button")?.focus();
            })
          }
          onToggle={(e) => (e as ToggleEvent).newState === "closed" && setMenu()}
          onKeyDown={(e) => {
            const all = [...e.currentTarget.querySelectorAll("button")],
              i = all.indexOf(document.activeElement as HTMLButtonElement),
              by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (!by) return;
            e.preventDefault();
            all.at((i + by) % all.length)!.focus();
          }}
        >
          <Show when={m.name}>
            <b>{m.name}</b>
          </Show>
          <For each={m.groups}>
            {(g) => (
              <div>
                <For each={g}>
                  {(i) => (
                    <button
                      type="button"
                      role="menuitem"
                      class={{ danger: !!i.danger }}
                      onClick={() => {
                        setMenu();
                        i.run();
                      }}
                    >
                      <Show when={i.logo}>
                        <Logo src={i.logo!.src} name={i.logo!.name} />
                      </Show>
                      <Show when={i.icon}>
                        <Icon name={i.icon!} />
                      </Show>
                      {i.name}
                      <small>{i.hint}</small>
                    </button>
                  )}
                </For>
              </div>
            )}
          </For>
        </div>
      )}
    </Show>
    <Show when={told()}>
      {(t) => (
        <div class={["toast", { wrong: !!t().wrong }]} role={t().wrong ? "alert" : "status"}>
          <span>{t().says}</span>
          <Show when={t().undo}>
            <button
              type="button"
              onClick={() => {
                t().undo!();
                setTold();
              }}
            >
              Undo
            </button>
          </Show>
        </div>
      )}
    </Show>
  </>
);

/* how wide each panel was made, kept from visit to visit */
const [sizes, setSizes] = createSignal<Record<string, number>>(
  JSON.parse(localStorage.getItem("sizes") ?? "{}"),
);
/** The widths that were dragged, for the element whose panels they are. */
export const dragged = (...names: string[]) =>
  Object.fromEntries(names.flatMap((n) => (sizes()[n] ? [[`--own-${n}`, `${sizes()[n]}px`]] : [])));
/** The edge between two panels, to drag. It sits in the gap before a panel, and `makes` says which it widens to the left
 *  and which to the right. The arrow keys move it, and two clicks put it back. */
export const Edge = (p: { name: string; before: number; makes: [string?, string?] }) => {
  let el!: HTMLDivElement;
  const move = () => {
      const [left, right] = p.makes,
        now = (n: string) => el.parentElement!.querySelector(`[data-size="${n}"]`)!.clientWidth,
        was = { ...(left && { [left]: now(left) }), ...(right && { [right]: now(right) }) };
      return (by: number) =>
        setSizes((s) => ({
          ...s,
          ...(left && { [left]: Math.max(240, was[left] + by) }),
          ...(right && { [right]: Math.max(240, was[right] - by) }),
        }));
    },
    keep = () => localStorage.setItem("sizes", JSON.stringify(sizes()));
  return (
    // biome-ignore lint/a11y: a separator that moves is one to focus on
    <div
      ref={el}
      class="divider"
      role="separator"
      aria-orientation="vertical"
      aria-label={p.name}
      tabindex="0"
      style={{ "grid-column": `${p.before}` }}
      onPointerDown={(e) => {
        if (e.button) return;
        e.preventDefault();
        const to = move(),
          from = e.clientX,
          drag = (e: PointerEvent) => to(e.clientX - from);
        el.setPointerCapture(e.pointerId);
        el.addEventListener("pointermove", drag);
        el.addEventListener(
          "lostpointercapture",
          () => {
            el.removeEventListener("pointermove", drag);
            keep();
          },
          { once: true },
        );
      }}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -24, ArrowRight: 24 }[e.key];
        if (!by) return;
        e.preventDefault();
        e.stopPropagation();
        move()(by);
        keep();
      }}
      onDblClick={() => {
        setSizes((s) =>
          Object.fromEntries(Object.entries(s).filter(([n]) => !p.makes.includes(n))),
        );
        keep();
      }}
    />
  );
};
