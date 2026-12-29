// The workspace's engine, drawn: what can be asked for, and the workflow each goes through to being done. Press a part to read it, and
// change it by hand or by saying what should be different.
import { createEffect, createMemo, createSignal, For, onSettled, onCleanup, Show } from "solid-js";
import type { Product, Step } from "../sdk/edit/steps.ts";
import type { Question } from "../sdk/edit/form.ts";
import {
  ask,
  busy,
  file,
  folder,
  here,
  type Loaded,
  load,
  say,
  set,
  stop,
  write,
  tools,
} from "./api.ts";
import { go, logo } from "./main.tsx";
import { appsFor } from "./market.tsx";
import {
  act,
  Button,
  Cat,
  choices,
  Face,
  Field,
  Icon,
  IconButton,
  type IconName,
  type Item,
  None,
  Part,
  person,
  Row,
  AppLogo,
  Chip,
  Say,
  Top,
  Words,
} from "./parts.tsx";
import { Look } from "./subject.tsx";
import { Lead, One, says, Starts } from "./starts.tsx";
import { type Way, withWays } from "../sdk/edit/ways.ts";
import { IDEATE, named, NEW, type Row as Outcome, type Spot, tree } from "./tree.ts";

/** What a product's line can be. It says which product, and nothing else. */
const HUES: Record<string, string> = {
  orange: "#f08a2c",
  pink: "#e8487f",
  purple: "#8b5cf0",
  blue: "#4472ff",
  teal: "#1b9fb0",
  green: "#1fa971",
  red: "#de3d47",
  brown: "#b5764c",
  slate: "#64809c",
};
export const hue = (p?: Product) => HUES[p?.color ?? ""] ?? HUES.slate;
const picture = (of: "products" | "steps", f?: string) => f && file("workflow", of, f);
export const cover = (p: Product) => picture("products", p.picture);
/** What kind of thing a project is. */
export const productOf = (l: { stage: { product?: string } }) =>
  here().products.find((x) => x.name === l.stage.product);
/** Whose turn a step is, as a picture. */
export const Whose = (p: { step: Step }) => (
  <Show
    when={!["client", "send", "raea"].includes(p.step.by)}
    fallback={
      <span class="face">
        <Icon name={p.step.by === "send" ? "send" : p.step.by === "client" ? "eye" : "start"} />
      </span>
    }
  >
    <Face who={p.step.by} />
  </Show>
);
export const whose = (s: Step) =>
  s.by === "client"
    ? "whoever it’s for"
    : s.by === "send"
      ? "sent"
      : s.by === "raea"
        ? "raea"
        : person(s.by).name;

const KINDS: Record<Question["kind"], [string, IconName]> = {
  long: ["Some words", "file"],
  short: ["A line", "pencil"],
  one: ["One of a few", "layers"],
  files: ["Files", "clip"],
  briefs: ["Earlier briefs", "file"],
  date: ["A day", "calendar"],
  accounts: ["Accounts to look at", "eye"],
};
export const list = (l: string[]) => (l.length ? `[${l.join(", ")}]` : undefined),
  line = (q: Question) => {
    const about = [
      q.kind === "one" ? q.of.join(" | ") : q.kind,
      q.needed && "needed",
      q.usual && `usually ${q.usual}`,
    ].filter(Boolean);
    return `- ${q.name.replace(/[()]/g, "")} (${about.join(", ")})${q.says ? `: ${q.says}` : ""}`;
  };

/** `fresh` is on the way here from a new project that nothing fits: it asks for something new to make. */
export function Engine(p: { fresh?: boolean }) {
  let field!: HTMLInputElement;
  // the page comes once everything on it has been read, so not before then
  onSettled(() => {
    if (p.fresh) field.focus();
  });
  const flow = () => ({
      products: here().products.filter((x) => !x.archived),
      steps: here().steps,
    }),
    starts = () => here().starts.filter((x) => !x.archived),
    drawn = createMemo(() => tree(flow(), starts())),
    // what's different since it was last drawn lights up for a moment
    was = new Map<string, string>(),
    fresh = createMemo(() => {
      const first = !was.size,
        l = drawn().spots.filter((s) => {
          const is = JSON.stringify([s.product, s.step, s.start, s.rows, s.on]),
            had = was.get(s.id);
          was.set(s.id, is);
          return !first && had !== is;
        });
      return l.map((s) => s.id);
    }),
    // what the next wish is about: parts that were pressed, or that a box was drawn around
    [pointing, setPointing] = createSignal(false),
    [picks, setPicks] = createSignal<string[]>([]),
    parts = () => picks().map((id) => ({ id, ...named(drawn(), id) })),
    flip = (id: string) =>
      setPicks((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])),
    quit = () => {
      setPicks([]);
      setPointing(false);
    },
    [open, setOpen] = createSignal<string>(),
    [edit, setEdit] = createSignal(false),
    // what's open is a card, or a row of one
    at = () => drawn().spots.find((s) => s.id === open() || s.rows.some((r) => r.id === open())),
    start = () => starts().find((s) => `start/${s.name}` === open()),
    all = createMemo(() => load(here().spaces.filter((s) => !s.archived))),
    // where each project is, for the ones that are still going
    on = (s: Spot) =>
      s.step
        ? all().filter((l) => !l.project.archived && l.stage.product && l.stage.at === s.id)
        : [],
    lit = (l: string[]) => !at() || at()!.on.some((p) => l.includes(p)),
    job = () => here().jobs.find((j) => j.args[0] === "workflow"),
    pick = (id: string) => {
      setEdit(false);
      setOpen(open() === id ? undefined : id);
    };
  const add = async (kind: "products" | "steps", title: string, more = "") => {
    let name = folder(title);
    const taken = (n: string) => here()[kind].some((x) => x.name === n);
    for (let i = 2, first = name; taken(name); i++) name = `${first}-${i}`;
    await write(`---\nname: ${title}\n${more}---\n`, "workflow", kind, `${name}.md`);
    return name;
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || (e.target as Element).closest("input, textarea, [popover]")) return;
    if (pointing() || picks().length) quit();
    else setOpen();
  };
  addEventListener("keydown", keys);
  onCleanup(() => removeEventListener("keydown", keys));
  return (
    <div class="flow">
      <Top title="Engine">
        <Button
          icon="plus"
          onClick={() =>
            void act(
              add("products", "New product", "color: slate\n").then((n) => {
                setOpen(`product/${n}`);
                setEdit(true);
              }),
            )
          }
        >
          New product
        </Button>
      </Top>
      <Show
        when={flow().products.length}
        fallback={
          <None>
            Nothing here yet. Say below what you make for people, and what happens on the way, and
            raea draws it.
          </None>
        }
      >
        <Canvas
          w={drawn().w}
          h={drawn().h}
          at={at()}
          pointing={pointing()}
          onPart={flip}
          onBox={(x0, y0, x1, y1) => {
            const l = drawn().spots.filter(
              (s) => s.x + s.w / 2 > x0 && s.x - s.w / 2 < x1 && s.y + s.h > y0 && s.y < y1,
            );
            setPicks((had) => [...new Set([...had, ...l.map((s) => s.id)])]);
          }}
        >
          <For each={drawn().groups}>
            {(g) => (
              <section
                style={{ left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` }}
              >
                {g.name}
              </section>
            )}
          </For>
          <svg width={drawn().w} height={drawn().h} aria-hidden="true">
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerUnits="userSpaceOnUse"
                markerWidth="11"
                markerHeight="11"
                orient="auto"
              >
                <path d="M1 1 6 4 1 7" />
              </marker>
              <marker
                id="from"
                viewBox="0 0 8 8"
                refX="1"
                refY="4"
                markerUnits="userSpaceOnUse"
                markerWidth="8"
                markerHeight="8"
              >
                <circle cx="4" cy="4" r="3" />
              </marker>
            </defs>
            <For each={drawn().lines}>
              {(l) => (
                <>
                  <path
                    class={{ dim: !lit([l.product]), picked: picks().includes(l.id) }}
                    d={l.d}
                    pathLength="1"
                    stroke={hue(here().products.find((p) => p.name === l.product))}
                  />
                  <path class="reach" d={l.d} data-part={l.id} />
                </>
              )}
            </For>
            <For each={drawn().ways}>
              {(w) => (
                <>
                  <path
                    class={[
                      "way",
                      {
                        dim: at() ? ![w.from, w.to].includes(open()!) : false,
                        picked: picks().includes(w.id),
                      },
                    ]}
                    d={w.d}
                    marker-start="url(#from)"
                    marker-end="url(#arrow)"
                  />
                  <path class="reach" d={w.d} data-part={w.id} />
                </>
              )}
            </For>
          </svg>
          <For each={drawn().spots} keyed={(s) => s.id}>
            {(s) => (
              <button
                type="button"
                class={[
                  "spot",
                  {
                    dim: !!s().row && !lit(s().on),
                    picked: picks().includes(s().id),
                    fresh: fresh().includes(s().id),
                  },
                ]}
                aria-pressed={open() === s().id ? "true" : "false"}
                data-part={s().id}
                style={{
                  left: `${s().x - s().w / 2}px`,
                  top: `${s().y}px`,
                  width: `${s().w}px`,
                  height: `${s().h}px`,
                  ...(s().product && { "--hue": hue(s().product) }),
                }}
                onClick={(e) => {
                  const row = e.target.closest<HTMLElement>(".outcome.in")?.dataset.part;
                  e.shiftKey ? flip(row ?? s().id) : pick(row ?? s().id);
                }}
              >
                <span class="head">
                  <Sign of={s()} />
                  <span>
                    <b>{named(drawn(), s().id).says}</b>
                    <Show when={under(s())}>{(u) => <small>{u()}</small>}</Show>
                  </span>
                  <Show when={s().step?.apps.length && !on(s()).length}>
                    <span class="uses">
                      <For each={s().step!.apps.slice(0, 3)}>{(a) => <AppLogo of={a} />}</For>
                    </span>
                  </Show>
                  <Show when={on(s()).length}>
                    <span class="cats">
                      <For each={on(s()).slice(0, 2)}>
                        {(l) => <Cat of={l.id} live={busy(workOf(l))} />}
                      </For>
                      <Show when={on(s()).length > 2}>
                        <small>{on(s()).length}</small>
                      </Show>
                    </span>
                  </Show>
                </span>
                <For each={s().rows}>
                  {(r) => (
                    <span
                      class={["outcome", r.kind, { picked: picks().includes(r.id) }]}
                      style={{ top: `${r.y}px`, height: `${r.h}px` }}
                      data-part={r.id}
                      data-tip={r.start ? says(r.start) : r.more?.join("\n")}
                    >
                      <Show when={r.start} fallback={<Icon name={OUTCOMES[r.kind]} />}>
                        {(x) => <Lead of={x()} />}
                      </Show>
                      {r.says}
                    </span>
                  )}
                </For>
              </button>
            )}
          </For>
        </Canvas>
      </Show>
      <Show when={at()}>
        {(s) => (
          <aside class="panel" aria-label={at() && named(drawn(), open()!).says}>
            <span class="does">
              <Show when={!start() && (s().product ?? s().step)}>
                <IconButton
                  icon={edit() ? "check" : "pencil"}
                  name={edit() ? "Done" : "Change it"}
                  on={edit()}
                  onClick={() => setEdit(!edit())}
                />
              </Show>
              <IconButton icon="close" name="Close" onClick={() => setOpen()} />
            </span>
            <Show when={!start() && s().product}>
              {(p) => (
                <Show
                  when={edit()}
                  fallback={<Read of={p()} onStart={(n) => setOpen(`start/${n}`)} />}
                >
                  <Change of={p()} onAdd={add} onGone={() => setOpen()} />
                </Show>
              )}
            </Show>
            <Show when={s().step}>
              {(x) => (
                <Show when={edit()} fallback={<Does of={x()} on={on(s())} />}>
                  <Alter of={x()} />
                </Show>
              )}
            </Show>
            <Show when={s().id === NEW || s().id === IDEATE}>
              <Asked ideate={s().id === IDEATE} />
            </Show>
            <Show when={start()}>
              {(x) => (
                <One
                  of={x()}
                  onBack={() => setOpen(x().product ? `product/${x().product}` : undefined)}
                />
              )}
            </Show>
          </aside>
        )}
      </Show>
      <div class="bar">
        <Show when={job() && (busy(job()) || job()!.state === "failed")}>
          <p class={{ wrong: job()!.state === "failed" }} aria-live="polite">
            <Cat of="workflow" live={busy(job())} />
            <span>{job()!.said.split("\n\n\n").at(-1)?.replaceAll("**", "") || "Reading it"}</span>
            <Show when={busy(job())}>
              <IconButton icon="stop" name="Stop" onClick={() => void act(stop(job()!.id))} />
            </Show>
          </p>
        </Show>
        <Show when={parts().length}>
          <div class="chips">
            <For each={parts()} keyed={(x) => x.id}>
              {(x) => (
                <span class="chip">
                  <span>{x().says}</span>
                  <IconButton
                    icon="close"
                    name={`Leave out ${x().says}`}
                    onClick={() => flip(x().id)}
                  />
                </span>
              )}
            </For>
          </div>
        </Show>
        <Say
          name="Say what should change"
          lead={
            <Show when={flow().products.length}>
              <IconButton
                icon="point"
                name={pointing() ? "Stop pointing" : "Point at what you mean"}
                on={pointing()}
                onClick={() => (pointing() ? quit() : setPointing(true))}
              />
            </Show>
          }
          placeholder={
            pointing() && !picks().length
              ? "Press a part, or drag around a few"
              : picks().length
                ? "Say what should change there"
                : at()
                  ? `Say what should change in “${named(drawn(), open()!).says}”`
                  : p.fresh
                    ? "What should the new workflow make?"
                    : flow().products.length
                      ? undefined
                      : "We make podcast clips, and I check each one"
          }
          does="Send"
          ref={(f) => (field = f)}
          onEscape={quit}
          onSay={async (text) => {
            const about = picks().length ? picks() : at() ? [open()!] : [],
              wish = about.length
                ? `Pointed at:\n${about.map((id) => `- ${named(drawn(), id).is}`).join("\n")}\n\n${text}`
                : p.fresh
                  ? `A new product: ${text}`
                  : text,
              sent = await act(ask("workflow", "workflow", { args: [wish] }));
            if (sent) quit();
            return sent;
          }}
        />
      </div>
    </div>
  );
}
const OUTCOMES: Record<Outcome["kind"], IconName> = {
  back: "undo",
  past: "past",
  on: "check",
  hold: "comments",
  in: "start",
};
/** What a part looks like, at the start of its card. */
const Sign = (p: { of: Spot }) => {
  const pic = () => (p.of.product ? cover(p.of.product) : picture("steps", p.of.step?.picture));
  return (
    <Show
      when={pic()}
      fallback={
        <Show
          when={p.of.step}
          fallback={
            <Show when={p.of.start} fallback={<OneOf of={p.of} />}>
              {(s) => <Lead of={s()} />}
            </Show>
          }
        >
          {(s) => <Whose step={s()} />}
        </Show>
      }
    >
      {(src) => <img src={src()} alt="" draggable="false" />}
    </Show>
  );
};
const OneOf = (p: { of: Spot }) => (
  <Show when={p.of.id === IDEATE} fallback={<Icon name={p.of.product ? "clapper" : "pencil"} />}>
    <span class="orb" />
  </Show>
);
/** The line under a part's name: whose turn it is there, or where it goes. */
const under = ({ step, start }: Spot) => {
  if (start) return says(start);
  if (!step || step.by === "raea") return;
  return step.by === "send"
    ? step.to.map(sentTo).join(", ") || "Nowhere yet"
    : step.by === "client"
      ? "Whoever it’s for decides"
      : `${whose(step)} decides`;
};
/** "clickup In review", as somebody would say it. */
const sentTo = (to: string) => {
  const [app, ...rest] = to.split(" "),
    name =
      here().apps?.find((a) => a.id === app)?.name ??
      { clickup: "ClickUp", frame: "Frame.io", tiktok: "TikTok", youtube: "YouTube" }[app] ??
      app[0].toUpperCase() + app.slice(1);
  return rest.length ? `${name} ${rest.join(" ").replace(/^the /, "to the ")}` : name;
};
const workOf = (l: Loaded) =>
  here().jobs.find(
    (j) => j.space === l.space.name && j.project === l.project.name && j.args[0] === "work",
  );

/** Something without edges, to drag about and come closer to. It fits what's on it until someone moves it. */
function Canvas(p: {
  w: number;
  h: number;
  at?: Spot;
  /** pressing picks a part, and dragging picks all that a box is drawn around */
  pointing: boolean;
  onPart: (id: string) => void;
  onBox: (x0: number, y0: number, x1: number, y1: number) => void;
  children: any;
}) {
  let box!: HTMLDivElement,
    from: [number, number] | undefined,
    // the press that ends a box isn't a press on what's under it
    boxed = false;
  const [round, setRound] = createSignal<[number, number, number, number]>(),
    /** a place on the page, as a place on the drawing */
    place = (e: PointerEvent): [number, number] => {
      const r = box.getBoundingClientRect(),
        { x, y, z } = view();
      return [(e.clientX - r.left - x) / z, (e.clientY - r.top - y) / z];
    },
    letGo = (e: PointerEvent) => {
      hands.delete(e.pointerId);
      const l = round();
      if (l) p.onBox(...l);
      from = undefined;
      setRound();
    };
  const [view, setView] = createSignal({ x: 0, y: 0, z: 1 }),
    [moved, setMoved] = createSignal(false),
    [gliding, setGliding] = createSignal(true),
    fit = () => {
      const w = box.clientWidth - (p.at && innerWidth >= 1024 ? 416 : 0),
        // what floats at the top and the bottom is left free
        h = box.clientHeight - 176,
        z = Math.min(1, (w - 48) / p.w, h / p.h),
        // too small to read is worse than having to scroll
        by = Math.max(z, 0.6);
      setView({
        z: by,
        // what's open beside it is kept in sight
        x:
          p.w * by < w
            ? (w - p.w * by) / 2
            : p.at
              ? Math.max(w - p.w * by - 24, Math.min(24, w / 2 - p.at.x * by))
              : 24,
        y: 72 + Math.max(0, (h - p.h * by) / 2),
      });
    },
    zoom = (by: number, at?: [number, number]) =>
      setView((v) => {
        const [x, y] = at ?? [box.clientWidth / 2, box.clientHeight / 2],
          z = Math.max(0.25, Math.min(1.5, v.z * by));
        return { z, x: x - ((x - v.x) * z) / v.z, y: y - ((y - v.y) * z) / v.z };
      }),
    hands = new Map<number, [number, number]>();
  const again = new ResizeObserver(() => !moved() && fit());
  onCleanup(() => again.disconnect());
  createEffect(
    () => [p.w, p.h, p.at],
    () => {
      if (!moved()) fit();
    },
  );
  const point = (e: MouseEvent) => {
    if (!p.pointing) return;
    e.stopPropagation();
    const part = (e.target as Element).closest<HTMLElement | SVGElement>("[data-part]");
    if (part && !boxed) p.onPart(part.dataset.part!);
    boxed = false;
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    setGliding(false);
    setMoved(true);
    const r = box.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey)
      zoom(Math.exp(-e.deltaY / 200), [e.clientX - r.left, e.clientY - r.top]);
    else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
  };
  return (
    <>
      <div
        ref={(d) => {
          box = d;
          again.observe(d);
          d.addEventListener("wheel", wheel, { passive: false });
          // before what's pressed hears of it, so nothing opens while pointing
          d.addEventListener("click", point, true);
        }}
        class={["canvas", { pointing: p.pointing }]}
        style={{ "--x": `${view().x}px`, "--y": `${view().y}px`, "--z": view().z }}
        onPointerDown={(e) => {
          if (e.button) return;
          boxed = false;
          hands.set(e.pointerId, [e.clientX, e.clientY]);
          if (p.pointing && hands.size === 1) from = place(e);
        }}
        onPointerMove={(e) => {
          const was = hands.get(e.pointerId);
          if (!was) return;
          const dx = e.clientX - was[0],
            dy = e.clientY - was[1];
          // a press that wavers is still a press
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
            if (Math.hypot(dx, dy) < 6) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setGliding(false);
            setMoved(true);
          }
          if (from && hands.size === 1) {
            const [x, y] = place(e);
            boxed = true;
            return setRound([
              Math.min(x, from[0]),
              Math.min(y, from[1]),
              Math.max(x, from[0]),
              Math.max(y, from[1]),
            ]);
          }
          const other = [...hands].find(([id]) => id !== e.pointerId)?.[1];
          hands.set(e.pointerId, [e.clientX, e.clientY]);
          if (other) {
            const far = (q: [number, number]) => Math.hypot(q[0] - other[0], q[1] - other[1]) || 1;
            zoom(far([e.clientX, e.clientY]) / far(was));
          } else setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        }}
        onPointerUp={letGo}
        onPointerCancel={(e) => {
          setRound();
          letGo(e);
        }}
      >
        <div
          class={["world", { gliding: gliding() }]}
          style={{ width: `${p.w}px`, height: `${p.h}px` }}
        >
          {p.children}
          <Show when={round()}>
            {(r) => (
              <i
                class="round"
                style={{
                  left: `${r()[0]}px`,
                  top: `${r()[1]}px`,
                  width: `${r()[2] - r()[0]}px`,
                  height: `${r()[3] - r()[1]}px`,
                }}
              />
            )}
          </Show>
        </div>
      </div>
      <span class="closer">
        <IconButton
          icon="minus"
          name="Further"
          onClick={() => (setGliding(true), setMoved(true), zoom(0.8))}
        />
        <IconButton
          icon="wide"
          name="See all of it"
          onClick={() => {
            setGliding(true);
            setMoved(false);
            fit();
          }}
        />
        <IconButton
          icon="plus"
          name="Closer"
          onClick={() => (setGliding(true), setMoved(true), zoom(1.25))}
        />
      </span>
    </>
  );
}

const Asks = (p: { q: Question }) => (
  <Row
    lead={
      <span data-tip={KINDS[p.q.kind][0]}>
        <Icon name={KINDS[p.q.kind][1]} />
      </span>
    }
    title={p.q.name}
    says={p.q.of.length ? p.q.of.join(", ") : p.q.says}
  >
    <small>{p.q.needed ? "Must have" : p.q.usual ? `${p.q.usual}, if not said` : ""}</small>
  </Row>
);
/** Picks the space for something new, and goes there. */
const startIn = (e: MouseEvent, ...to: string[]) =>
  choices(e, [
    here()
      .spaces.filter((s) => !s.archived)
      .map((s) => ({
        name: s.title,
        logo: { src: logo(s), name: s.title },
        run: () => go(s.name, "~new", ...to),
      })),
  ]);
/** The two ways somebody here asks for something. */
const Asked = (p: { ideate: boolean }) => (
  <>
    <h2>{p.ideate ? "Ideate" : "New project"}</h2>
    <p>
      {p.ideate
        ? "Talk an idea through, or type it, and the brief is written as you go. It picks which of these it should be. If none fits, raea makes it as its own thing, without these steps."
        : "Pick what to make and fill in its form. If something’s missing, raea asks whoever sent it, and waits."}
    </p>
    <Button kind="main" icon="plus" onClick={(e) => startIn(e, ...(p.ideate ? ["~ideate"] : []))}>
      Start one
    </Button>
  </>
);
/** A product: its form, what raea is told of it, and the way to start one. */
function Read(p: { of: Product; onStart: (name: string) => void }) {
  return (
    <>
      <Show when={cover(p.of)}>{(src) => <img class="cover" src={src()} alt="" />}</Show>
      <h2>{p.of.title}</h2>
      <p>{p.of.makes}</p>
      <Button kind="main" icon="plus" onClick={(e) => startIn(e, p.of.name)}>
        Start one
      </Button>
      <Part title="Its form">
        <div class="rows">
          <For each={p.of.form} fallback={<Row title="Just what to make" />}>
            {(q) => <Asks q={q} />}
          </For>
        </div>
      </Part>
      <Starts of={p.of} onAt={p.onStart} />
      <Show when={p.of.budget}>
        <p>raea asks before agents use more than ${p.of.budget} on one.</p>
      </Show>
      <Show when={p.of.text}>
        <Part title="What raea keeps to">
          <Words of={p.of.text} />
        </Part>
      </Show>
    </>
  );
}
/** A step: what's done there, whose it is, and what's there now. */
function Does(p: { of: Step; on: Loaded[] }) {
  return (
    <>
      <Show when={picture("steps", p.of.picture)}>
        {(src) => <img class="cover" src={src()} alt="" />}
      </Show>
      <h2>{p.of.title}</h2>
      <Show when={p.of.by !== "raea"}>
        <div class="named">
          <Whose step={p.of} />
          {p.of.by === "send"
            ? `Goes to ${p.of.to.join(", ") || "nowhere yet"}`
            : p.of.by === "client"
              ? "Whoever it’s for decides"
              : `${whose(p.of)} decides${p.of.to.length ? `, told by ${p.of.to.join(" and ")}` : ""}`}
        </div>
      </Show>
      <Words of={p.of.text} />
      <Show when={p.of.ways.length}>
        <Part title="Goes another way when">
          <div class="rows">
            <For each={p.of.ways}>
              {(w) => (
                <Row
                  lead={<Icon name={OUTCOMES[w.to === "skip" ? "past" : "back"]} />}
                  title={w.when}
                  says={whereTo(w.to)}
                />
              )}
            </For>
          </div>
        </Part>
      </Show>
      <Show when={p.of.apps.length}>
        <Part title="Uses">
          <div class="rows">
            <For each={p.of.apps}>
              {(a) => {
                const is = tools().find((x) => x.id === a);
                return (
                  <Row
                    lead={<AppLogo of={a} />}
                    title={is?.name ?? a}
                    says={is ? undefined : "Not connected yet"}
                    opens="Open settings"
                    onOpen={() =>
                      is && !("logo" in is) ? go("~settings") : go("~settings", "apps")
                    }
                  />
                );
              }}
            </For>
          </div>
        </Part>
      </Show>
      <Show when={p.of.skills.length}>
        <Part title="Works with">
          <div class="rows">
            <For each={here().skills.filter((s) => p.of.skills.includes(s.name))}>
              {(s) => (
                <Row
                  lead={<Icon name="learned" />}
                  title={s.title}
                  opens={`Open ${s.title}`}
                  onOpen={() => go("~library", "skills")}
                />
              )}
            </For>
          </div>
        </Part>
      </Show>
      <Show when={p.on.length}>
        <Part title="Here now" n={p.on.length}>
          <div class="rows">
            <For each={p.on} keyed={(l) => l.id}>
              {(l) => (
                <Row
                  lead={<Look l={l()} />}
                  title={l().project.title}
                  says={l().space.title}
                  opens={`Open ${l().project.title}`}
                  onOpen={() => go(l().space.name, l().project.name)}
                />
              )}
            </For>
          </div>
        </Part>
      </Show>
    </>
  );
}

/** A product, to change: every field is written as soon as it's left. */
function Change(p: {
  of: Product;
  onAdd: (kind: "products" | "steps", title: string, more?: string) => Promise<string>;
  onGone: () => void;
}) {
  const at = () => ["workflow", "products", `${p.of.name}.md`],
    put = (name: string, value?: string) => void act(set(name, value, ...at())),
    body = (text: string, form: Question[]) =>
      act(
        say(
          [text.trim(), form.length && `## Form\n${form.map(line).join("\n")}`]
            .filter(Boolean)
            .join("\n\n"),
          ...at(),
        ),
      ),
    form = (i: number, more: Partial<Question>) =>
      void body(
        p.of.text,
        p.of.form.map((q, k) => (k === i ? { ...q, ...more } : q)),
      ),
    path = (l: string[]) => put("path", list(l)),
    swap = <T,>(l: T[], i: number) => l.toSpliced(i - 1, 2, l[i], l[i - 1]);
  return (
    <>
      <Field name="Name">
        <input
          value={p.of.title}
          onChange={(e) => e.currentTarget.value.trim() && put("name", e.currentTarget.value)}
        />
      </Field>
      <Field name="What it is">
        <input value={p.of.makes} onChange={(e) => put("makes", e.currentTarget.value)} />
      </Field>
      <Field name="Agents may use, on each project">
        <input
          inputmode="decimal"
          placeholder="No limit"
          value={p.of.budget ? `$${p.of.budget}` : ""}
          onChange={(e) => put("budget", e.currentTarget.value.replace(/[^\d.]/g, ""))}
        />
      </Field>
      <div class="rows">
        <label class="row">
          <div>
            <b>Comments beside it</b>
            <small>Off, they’re out of the way until somebody opens them</small>
          </div>
          <input
            type="checkbox"
            role="switch"
            checked={!p.of.hushed}
            onChange={(e) => put("comments", e.currentTarget.checked ? undefined : "hidden")}
          />
        </label>
      </div>
      <div class="two">
        <Field name="Group">
          <input value={p.of.group} onChange={(e) => put("group", e.currentTarget.value)} />
        </Field>
        <fieldset class="hues">
          <legend>Colour</legend>
          <For each={Object.entries(HUES)}>
            {([name, c]) => (
              <button
                type="button"
                style={{ background: c }}
                aria-label={name}
                data-tip={name}
                aria-pressed={p.of.color === name ? "true" : "false"}
                onClick={() => put("color", name)}
              />
            )}
          </For>
        </fieldset>
      </div>
      <Part title="Its form">
        <For each={p.of.form} keyed={false}>
          {(q, i) => (
            <div class="asks">
              <input
                aria-label="Question"
                value={q().name}
                onChange={(e) =>
                  e.currentTarget.value.trim() && form(i, { name: e.currentTarget.value.trim() })
                }
              />
              <IconButton
                icon="more"
                name="More"
                onClick={(e) =>
                  choices(e, [
                    [
                      i > 0 && {
                        name: "Move up",
                        icon: "send",
                        run: () => void body(p.of.text, swap(p.of.form, i)),
                      },
                      {
                        name: q().needed ? "Can be left out" : "Must have it",
                        icon: "check",
                        run: () => form(i, { needed: !q().needed }),
                      },
                    ],
                    Object.entries(KINDS).map(
                      ([kind, [name, icon]]): Item => ({
                        name,
                        icon,
                        hint: q().kind === kind ? "✓" : undefined,
                        run: () =>
                          form(i, {
                            kind: kind as Question["kind"],
                            of: kind === "one" ? ["One", "Another"] : [],
                            usual: undefined,
                          }),
                      }),
                    ),
                    [
                      {
                        name: "Take it out",
                        icon: "trash",
                        danger: true,
                        run: () =>
                          void body(
                            p.of.text,
                            p.of.form.filter((_, k) => k !== i),
                          ),
                      },
                    ],
                  ])
                }
              />
              <Show
                when={q().kind === "one"}
                fallback={
                  <input
                    aria-label="A word of help"
                    placeholder="A word of help"
                    value={q().says ?? ""}
                    onChange={(e) => form(i, { says: e.currentTarget.value.trim() })}
                  />
                }
              >
                <input
                  aria-label="The choices"
                  value={q().of.join(", ")}
                  onChange={(e) =>
                    form(i, {
                      of: e.currentTarget.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </Show>
              <small>{q().needed ? "Must have" : KINDS[q().kind][0]}</small>
            </div>
          )}
        </For>
        <Button
          kind="ghost"
          icon="plus"
          onClick={() =>
            void body(p.of.text, [
              ...p.of.form,
              { name: "New question", kind: "long", of: [], needed: false },
            ])
          }
        >
          Add a question
        </Button>
      </Part>
      <Part title="The way it goes">
        <div class="rows">
          <For each={p.of.path.flatMap((n) => here().steps.find((s) => s.name === n) ?? [])}>
            {(s, i) => (
              <Row lead={<Whose step={s} />} title={s.title}>
                <Show when={i() > 0}>
                  <IconButton
                    icon="send"
                    name="Earlier"
                    onClick={() => path(swap(p.of.path, i()))}
                  />
                </Show>
                <IconButton
                  icon="close"
                  name="Leave it out"
                  onClick={() => path(p.of.path.filter((n) => n !== s.name))}
                />
              </Row>
            )}
          </For>
        </div>
        <Button
          kind="ghost"
          icon="plus"
          onClick={(e) => {
            const fresh = (title: string, by: string, icon: IconName): Item => ({
              name: title,
              icon,
              run: () =>
                void act(
                  p.onAdd("steps", title, `by: ${by}\n`).then((n) => path([...p.of.path, n])),
                ),
            });
            choices(e, [
              here()
                .steps.filter((s) => !p.of.path.includes(s.name))
                .map((s) => ({ name: s.title, run: () => path([...p.of.path, s.name]) })),
              [
                fresh("Something raea does", "raea", "start"),
                fresh("Someone decides", here().person, "user"),
                fresh("Something is sent", "send", "send"),
              ],
            ]);
          }}
        >
          Add a step
        </Button>
      </Part>
      <Field name="What raea keeps to">
        <textarea
          rows="6"
          value={p.of.text}
          onChange={(e) => void body(e.currentTarget.value, p.of.form)}
        />
      </Field>
      <Button
        kind="ghost"
        icon="archive"
        onClick={() => {
          p.onGone();
          void act(
            set("archived", "yes", ...at()),
            "Taken out",
            () => void act(set("archived", undefined, ...at())),
          );
        }}
      >
        Stop offering it
      </Button>
    </>
  );
}
/** Where a way goes, as somebody would say it. */
const whereTo = (to: string) =>
  to === "back"
    ? "Back to whoever made it"
    : to === "skip"
      ? "On to the next, without doing this"
      : `To ${here().steps.find((s) => s.name === to)?.title ?? to}`;
/** A step, to change. */
function Alter(p: { of: Step }) {
  const at = () => ["workflow", "steps", `${p.of.name}.md`],
    put = (name: string, value?: string) => void act(set(name, value, ...at())),
    body = (text: string, ways: Way[]) => void act(say(withWays(text, ways), ...at())),
    way = (i: number, more: Partial<Way>) =>
      body(
        p.of.text,
        p.of.ways.map((w, k) => (k === i ? { ...w, ...more } : w)),
      );
  return (
    <>
      <Field name="Name">
        <input
          value={p.of.title}
          onChange={(e) => e.currentTarget.value.trim() && put("name", e.currentTarget.value)}
        />
      </Field>
      <Field name="Who does it">
        <select value={p.of.by} onChange={(e) => put("by", e.currentTarget.value)}>
          <option value="raea">raea</option>
          <For each={here().people}>{(w) => <option value={w.name}>{w.title}</option>}</For>
          <option value="client">Whoever it’s for</option>
          <option value="send">Nobody, it’s sent</option>
        </select>
      </Field>
      <Field name="What a project says while it’s here">
        <input value={p.of.says} onChange={(e) => put("says", e.currentTarget.value)} />
      </Field>
      <Show when={p.of.by !== "raea"}>
        <Field name={p.of.by === "send" ? "Where it goes" : "How they’re told"}>
          <input
            value={p.of.to.join(", ")}
            placeholder="email, slack #ads"
            onChange={(e) =>
              put(
                "to",
                list(
                  e.currentTarget.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                ),
              )
            }
          />
        </Field>
      </Show>
      <Show when={p.of.by === "raea" && (here().apps || tools().length)}>
        <fieldset class="chips">
          <legend>What raea may use here</legend>
          <For each={p.of.apps}>
            {(a) => (
              <span class="chip">
                <AppLogo of={a} />
                {tools().find((x) => x.id === a)?.name ?? `${a}, not connected`}
                <IconButton
                  icon="close"
                  name="Take it out"
                  onClick={() => put("apps", list(p.of.apps.filter((x) => x !== a)))}
                />
              </span>
            )}
          </For>
          <Chip
            onMenu={(e) =>
              appsFor(
                e,
                tools().filter((x) => !p.of.apps.includes(x.id)),
                (id) => put("apps", list([...p.of.apps, id])),
              )
            }
          >
            <Icon name="plus" />
            Add an app
          </Chip>
        </fieldset>
      </Show>
      <Field name="What’s done here">
        <textarea
          rows="14"
          value={p.of.text}
          onChange={(e) => body(e.currentTarget.value, p.of.ways)}
        />
      </Field>
      <Show when={p.of.by !== "send"}>
        <Part title="Goes another way when">
          <For each={p.of.ways} keyed={false}>
            {(w, i) => (
              <div class="asks">
                <input
                  aria-label="What has to be so"
                  value={w().when}
                  onChange={(e) =>
                    e.currentTarget.value.trim() && way(i, { when: e.currentTarget.value })
                  }
                />
                <IconButton
                  icon="close"
                  name="Take it out"
                  onClick={() =>
                    body(
                      p.of.text,
                      p.of.ways.filter((_, k) => k !== i),
                    )
                  }
                />
                <select
                  aria-label="Where it goes then"
                  value={w().to}
                  onChange={(e) => way(i, { to: e.currentTarget.value })}
                >
                  <option value="back">{whereTo("back")}</option>
                  <option value="skip">{whereTo("skip")}</option>
                  <For each={here().steps.filter((s) => s.name !== p.of.name)}>
                    {(s) => <option value={s.name}>To {s.title}</option>}
                  </For>
                </select>
              </div>
            )}
          </For>
          <Button
            kind="ghost"
            icon="plus"
            onClick={() => body(p.of.text, [...p.of.ways, { when: "Something is so", to: "back" }])}
          >
            Add a way
          </Button>
        </Part>
      </Show>
    </>
  );
}
