// The workspace's workflow, drawn: what can be asked for, and the way each goes to being done. Press a part to read it, and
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
  still,
  face,
  stop,
  write,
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
  Thumb,
  Top,
  Words,
} from "./parts.tsx";
import { Starts } from "./starts.tsx";
import { small, type Spot, tree } from "./tree.ts";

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
export function Workflow(p: { fresh?: boolean }) {
  let says!: HTMLInputElement;
  // the page comes once everything on it has been read, so not before then
  onSettled(() => {
    if (p.fresh) says.focus();
  });
  const flow = () => ({
      products: here().products.filter((x) => !x.archived),
      steps: here().steps,
    }),
    drawn = createMemo(() => tree(flow())),
    [open, setOpen] = createSignal<string>(),
    [edit, setEdit] = createSignal(false),
    at = () => drawn().spots.find((s) => s.id === open()),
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
    if (e.key === "Escape" && !(e.target as Element).closest("input, textarea, [popover]"))
      setOpen();
  };
  addEventListener("keydown", keys);
  onCleanup(() => removeEventListener("keydown", keys));
  return (
    <div class="flow">
      <Top title="Workflow">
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
        <Canvas w={drawn().w} h={drawn().h} at={at()}>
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
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M1 1 6 4 1 7" />
              </marker>
            </defs>
            <For each={drawn().lines}>
              {(l) => (
                <path
                  class={{ dim: !lit([l.product]) }}
                  d={l.d}
                  pathLength="1"
                  stroke={hue(here().products.find((p) => p.name === l.product))}
                />
              )}
            </For>
            <For each={drawn().backs}>
              {(b) => (
                <path
                  class={["back", { dim: at() ? ![b.from, b.to].includes(open()!) : false }]}
                  d={b.d}
                  marker-end="url(#arrow)"
                />
              )}
            </For>
          </svg>
          <For each={drawn().spots} keyed={(s) => s.id}>
            {(s) => (
              <button
                type="button"
                class={[
                  "spot",
                  { small: !s().product && (!s().step || small(s().step)), dim: !lit(s().on) },
                ]}
                aria-pressed={open() === s().id ? "true" : "false"}
                style={{
                  left: `${s().x - s().w / 2}px`,
                  top: `${s().y}px`,
                  width: `${s().w}px`,
                  height: `${s().h}px`,
                  ...(s().product && { "--hue": hue(s().product) }),
                }}
                onClick={() => pick(s().id)}
              >
                <Show when={s().id} fallback={<Icon name="pencil" />}>
                  <Show when={s().step && small(s().step)}>
                    <Whose step={s().step!} />
                  </Show>
                </Show>
                <Show when={s().h > 60}>
                  <span class="cover">
                    <Show
                      when={s().product ? cover(s().product!) : picture("steps", s().step!.picture)}
                      fallback={<Icon name={s().product ? "clapper" : "start"} />}
                    >
                      {(src) => <img src={src()} alt="" draggable="false" />}
                    </Show>
                    <Show when={!s().product}>
                      <span class="cats">
                        <For each={on(s()).slice(0, 3)}>
                          {(l) => <Cat of={l.id} live={busy(workOf(l))} />}
                        </For>
                      </span>
                    </Show>
                  </span>
                </Show>
                <b>{s().product?.title ?? s().step?.title ?? "Work comes in"}</b>
                <Show when={small(s().step) && on(s()).length}>
                  <i class="count">{on(s()).length}</i>
                </Show>
              </button>
            )}
          </For>
        </Canvas>
      </Show>
      <Show when={at()}>
        {(s) => (
          <aside
            class="panel"
            aria-label={at()?.product?.title ?? at()?.step?.title ?? "How work comes in"}
          >
            <span class="does">
              <Show when={s().id}>
                <IconButton
                  icon={edit() ? "check" : "pencil"}
                  name={edit() ? "Done" : "Change it"}
                  on={edit()}
                  onClick={() => setEdit(!edit())}
                />
              </Show>
              <IconButton icon="close" name="Close" onClick={() => setOpen()} />
            </span>
            <Show when={s().product}>
              {(p) => (
                <Show when={edit()} fallback={<Read of={p()} />}>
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
            <Show when={!s().id}>
              <Starts />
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
        <Say
          name="Say what should change"
          placeholder={
            at()?.id
              ? `Say what should change in “${at()!.product?.title ?? at()!.step?.title}”`
              : p.fresh
                ? "What should the new workflow make?"
                : flow().products.length
                  ? undefined
                  : "We make podcast clips, and I check each one"
          }
          does="Send"
          ref={(f) => (says = f)}
          onSay={(text) => {
            const of = at()?.product?.title ?? at()?.step?.title;
            return act(
              ask("workflow", "workflow", {
                args: [of ? `About "${of}": ${text}` : p.fresh ? `A new product: ${text}` : text],
              }),
            );
          }}
        />
      </div>
    </div>
  );
}
const workOf = (l: Loaded) =>
  here().jobs.find(
    (j) => j.space === l.space.name && j.project === l.project.name && j.args[0] === "work",
  );

/** Something without edges, to drag about and come closer to. It fits what's on it until someone moves it. */
function Canvas(p: { w: number; h: number; at?: Spot; children: any }) {
  let box!: HTMLDivElement;
  const [view, setView] = createSignal({ x: 0, y: 0, z: 1 }),
    [moved, setMoved] = createSignal(false),
    [gliding, setGliding] = createSignal(true),
    fit = () => {
      const w = box.clientWidth - (p.at && innerWidth >= 1024 ? 416 : 0),
        // what floats at the top and the bottom is left free
        h = box.clientHeight - 176,
        z = Math.min(1, (w - 48) / p.w, h / p.h),
        // too small to read is worse than having to scroll
        by = Math.max(z, innerWidth < 768 ? 0.6 : 0.5);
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
        }}
        class="canvas"
        style={{ "--x": `${view().x}px`, "--y": `${view().y}px`, "--z": view().z }}
        onPointerDown={(e) => {
          if (!e.button) hands.set(e.pointerId, [e.clientX, e.clientY]);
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
          const other = [...hands].find(([id]) => id !== e.pointerId)?.[1];
          hands.set(e.pointerId, [e.clientX, e.clientY]);
          if (other) {
            const far = (q: [number, number]) => Math.hypot(q[0] - other[0], q[1] - other[1]) || 1;
            zoom(far([e.clientX, e.clientY]) / far(was));
          } else setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        }}
        onPointerUp={(e) => hands.delete(e.pointerId)}
        onPointerCancel={(e) => hands.delete(e.pointerId)}
      >
        <div
          class={["world", { gliding: gliding() }]}
          style={{ width: `${p.w}px`, height: `${p.h}px` }}
        >
          {p.children}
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
/** A product: its form, what raea is told of it, and the way to start one. */
function Read(p: { of: Product }) {
  return (
    <>
      <Show when={cover(p.of)}>{(src) => <img class="cover" src={src()} alt="" />}</Show>
      <h2>{p.of.title}</h2>
      <p>{p.of.makes}</p>
      <Button
        kind="main"
        icon="plus"
        onClick={(e) =>
          choices(e, [
            here()
              .spaces.filter((s) => !s.archived)
              .map((s) => ({
                name: s.title,
                logo: { src: logo(s), name: s.title },
                run: () => go(s.name, "~new", p.of.name),
              })),
          ])
        }
      >
        Start one
      </Button>
      <Part title="Its form">
        <div class="rows">
          <For each={p.of.form} fallback={<Row title="Just what to make" />}>
            {(q) => <Asks q={q} />}
          </For>
        </div>
      </Part>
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
      <Show when={p.of.apps.length}>
        <Part title="Uses">
          <div class="rows">
            <For each={p.of.apps}>
              {(a) => {
                const is = here().apps?.find((x) => x.id === a);
                return (
                  <Row
                    lead={<AppLogo of={a} />}
                    title={is?.name ?? a}
                    says={is ? undefined : "Not connected yet"}
                    opens="Open apps"
                    onOpen={() => go("~settings", "apps")}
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
                  lead={<Thumb src={still(l(), face(l()))} />}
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
/** A step, to change. */
function Alter(p: { of: Step }) {
  const at = () => ["workflow", "steps", `${p.of.name}.md`],
    put = (name: string, value?: string) => void act(set(name, value, ...at()));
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
      <Show when={p.of.by === "raea" && here().apps}>
        <fieldset class="chips">
          <legend>Apps raea may use here</legend>
          <For each={p.of.apps}>
            {(a) => (
              <span class="chip">
                <AppLogo of={a} />
                {here().apps!.find((x) => x.id === a)?.name ?? `${a}, not connected`}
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
                here().apps!.filter((x) => !p.of.apps.includes(x.id)),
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
          onChange={(e) => void act(say(e.currentTarget.value, ...at()))}
        />
      </Field>
    </>
  );
}
