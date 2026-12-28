// How work comes in: somebody here asks, or a day does, or another app, or somebody outside with the link to a form. Each
// is a page in workflow/starts, read and changed right here.
import { For, Show } from "solid-js";
import type { Start } from "../sdk/starts.ts";
import { address, ask, busy, folder, here, say, set, write } from "./api.ts";
import { list } from "./flow.tsx";
import { go } from "./main.tsx";
import {
  act,
  Address,
  AppLogo,
  Button,
  choices,
  Field,
  Icon,
  IconButton,
  type IconName,
  Part,
  Row,
} from "./parts.tsx";

const DAYS: Record<string, string> = {
  day: "Every day",
  weekday: "Every weekday",
  monday: "Mondays",
  tuesday: "Tuesdays",
  wednesday: "Wednesdays",
  thursday: "Thursdays",
  friday: "Fridays",
  saturday: "Saturdays",
  sunday: "Sundays",
  month: "The 1st of each month",
};
type Kind = "every" | "clickup" | "slack" | "app" | "link";
const KINDS: Record<Kind, [name: string, icon: IconName]> = {
  every: ["On a day", "calendar"],
  clickup: ["From ClickUp", "check"],
  slack: ["From Slack", "comments"],
  app: ["From another app", "plug"],
  link: ["A form to send people", "share"],
};
const kindOf = (s: Start): Kind => {
  const app = s.from?.[0].split(" ")[0];
  return s.every ? "every" : !app ? "link" : app === "clickup" || app === "slack" ? app : "app";
};
const nameOf = (app = "") => here().apps?.find((a) => a.id === app)?.name ?? app;
const when = (s: Start) => (s.every ?? "monday 09:00").toLowerCase().split(" ");
export const says = (s: Start) =>
  ({
    every: () => `${DAYS[when(s)[0]] ?? s.every} at ${when(s)[1]}`,
    clickup: () => `When a task is ${s.from?.[1] || "at a status"} in ClickUp`,
    slack: () => `Every message in ${s.from?.[1] || "a channel"}`,
    app: () => `${s.look || "Something"} in ${nameOf(s.from?.[0])}`,
    link: () => "Whoever has the link",
  })[kindOf(s)]();
const product = (s: Start) =>
    here().products.find((p) => p.name === s.product)?.title ?? "Anything",
  space = (s: Start) => here().spaces.find((x) => x.name === s.space)?.title ?? "No space yet",
  token = () =>
    [...crypto.getRandomValues(new Uint8Array(18))].map((b) => (b % 36).toString(36)).join("");

/** What starts it, as a picture. */
export const Lead = (p: { of: Start }) => (
  <Show when={p.of.from} fallback={<Icon name={KINDS[kindOf(p.of)][1]} />}>
    <AppLogo of={p.of.from![0].split(" ")[0]} />
  </Show>
);
export function Starts(p: { at?: string; onAt: (name?: string) => void }) {
  const all = () => here().starts.filter((s) => !s.archived),
    at = () => all().find((s) => s.name === p.at);
  const add = (kind: Kind, app = "") => {
    const title = app ? `From ${nameOf(app)}` : KINDS[kind][0],
      taken = (n: string) => here().starts.some((s) => s.name === n);
    let name = folder(title);
    for (let i = 2, first = name; taken(name); i++) name = `${first}-${i}`;
    const how = {
        every: `every: monday 09:00\nzone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
        clickup: "from: [clickup, Ready]",
        slack: "from: [slack, #briefs]",
        app: `from: [${app}]`,
        link: `link: ${token()}`,
      }[kind],
      first = here().products.find((p) => !p.archived)?.name,
      where = here().spaces.find((s) => !s.archived)?.name;
    const head = [
      `name: ${title}`,
      how,
      first && `product: ${first}`,
      where && `space: ${where}`,
      `by: ${here().person}`,
    ];
    void act(
      write(`---\n${head.filter(Boolean).join("\n")}\n---\n`, "workflow", "starts", `${name}.md`),
    ).then((ok) => ok && p.onAt(name));
  };
  return (
    <Show
      when={at()}
      fallback={
        <>
          <h2>How work comes in</h2>
          <p>
            Somebody asks, with New project in a space. If something’s missing, raea asks whoever
            sent it, and waits.
          </p>
          <Part title="By itself">
            <div class="rows">
              <For
                each={all()}
                keyed={(s) => s.name}
                fallback={
                  <Row title="Nothing yet" says="A day, another app or a form can start work too" />
                }
              >
                {(s) => (
                  <Row
                    lead={<Lead of={s()} />}
                    title={s().title}
                    says={
                      s().wrong ? (
                        <span class="wrong">{s().wrong}</span>
                      ) : (
                        `${says(s())}. ${product(s())}, ${space(s())}`
                      )
                    }
                    opens={`Open ${s().title}`}
                    onOpen={() => p.onAt(s().name)}
                  ></Row>
                )}
              </For>
            </div>
            <Button
              icon="plus"
              onClick={(e) =>
                choices(e, [
                  (Object.keys(KINDS) as Kind[])
                    // the ones from apps are of those that are connected
                    .filter((k) => k === "every" || k === "link")
                    .map((k) => ({ name: KINDS[k][0], icon: KINDS[k][1], run: () => add(k) })),
                  ...(here().apps
                    ? [
                        here().apps!.map((a) => ({
                          name: `From ${a.name}`,
                          app: a.id,
                          run: () =>
                            a.id === "clickup" || a.id === "slack" ? add(a.id) : add("app", a.id),
                        })),
                        [
                          {
                            name: "Connect another app",
                            icon: "plug" as const,
                            run: () => go("~settings", "apps"),
                          },
                        ],
                      ]
                    : []),
                ])
              }
            >
              Add another way
            </Button>
          </Part>
        </>
      }
    >
      {(s) => <One of={s()} onBack={() => p.onAt()} />}
    </Show>
  );
}
/** One way in, to change. Every field is written as soon as it's left. */
function One(p: { of: Start & { wrong?: string }; onBack: () => void }) {
  const at = () => ["workflow", "starts", `${p.of.name}.md`],
    put = (name: string, value?: string) => void act(set(name, value, ...at())),
    kind = () => kindOf(p.of),
    // an agent tries it in the app once, and writes down how: from then on raea looks by itself
    learnt = async (look: string) => {
      await set("look", look, ...at());
      await ask("workflow", "workflow", {
        args: [`Write starts/${p.of.name}.json, for what this start now looks for: ${look}`],
      });
    },
    finding = () => here().jobs.find((j) => j.args[0] === "workflow" && busy(j)),
    pick = (
      name: string,
      value: string | undefined,
      of: { name: string; title: string }[],
      none?: string,
    ) => (
      <select value={value ?? ""} onChange={(e) => put(name, e.currentTarget.value)}>
        <Show when={none}>
          <option value="">{none}</option>
        </Show>
        <For each={of}>{(x) => <option value={x.name}>{x.title}</option>}</For>
      </select>
    );
  return (
    <>
      <h2 class="named">
        <IconButton icon="back" name="All the ways in" onClick={p.onBack} />
        {p.of.title}
      </h2>
      <Show when={p.of.wrong} fallback={<p>{says(p.of)}</p>}>
        <p class="wrong">{p.of.wrong}</p>
      </Show>
      <Show when={kind() === "link"}>
        <Address of={address(p.of.link!)} />
        <small>
          They fill the form in and see nothing else. Zapier or any other app can send to it as
          well.
        </small>
      </Show>
      <Field name="Name">
        <input
          value={p.of.title}
          onChange={(e) => e.currentTarget.value.trim() && put("name", e.currentTarget.value)}
        />
      </Field>
      <Show when={kind() === "every"}>
        <div class="two">
          <Field name="Day">
            <select
              value={when(p.of)[0]}
              onChange={(e) => put("every", `${e.currentTarget.value} ${when(p.of)[1]}`)}
            >
              <For each={Object.entries(DAYS)}>{([d, t]) => <option value={d}>{t}</option>}</For>
            </select>
          </Field>
          <Field name="Time">
            <input
              type="time"
              value={when(p.of)[1]}
              onChange={(e) =>
                e.currentTarget.value && put("every", `${when(p.of)[0]} ${e.currentTarget.value}`)
              }
            />
          </Field>
        </div>
      </Show>
      <Show when={kind() === "clickup"}>
        <Field name="ClickUp list">
          <input
            placeholder="The list’s link"
            value={p.of.from?.[0].slice(8) ?? ""}
            onChange={(e) =>
              put(
                "from",
                list([`clickup ${e.currentTarget.value.trim()}`, p.of.from?.[1] ?? "Ready"]),
              )
            }
          />
        </Field>
        <Field name="When a task is">
          <input
            value={p.of.from?.[1] ?? ""}
            onChange={(e) =>
              put("from", list([p.of.from?.[0] ?? "clickup", e.currentTarget.value.trim()]))
            }
          />
        </Field>
      </Show>
      <Show when={kind() === "slack"}>
        <Field name="Slack channel">
          <input
            placeholder="#briefs"
            value={p.of.from?.[1] ?? ""}
            onChange={(e) => put("from", list(["slack", e.currentTarget.value.trim()]))}
          />
        </Field>
      </Show>
      <Show when={kind() === "app"}>
        <Field name={`What to look for in ${nameOf(p.of.from?.[0])}`}>
          <textarea
            rows="2"
            placeholder="Rows in the Briefs table marked Ready"
            value={p.of.look ?? ""}
            onChange={(e) => {
              const look = e.currentTarget.value.trim();
              if (look) void act(learnt(look), "raea is working out how to look for it");
            }}
          />
        </Field>
        <Show when={finding()}>
          <p class="line" aria-live="polite">
            {finding()!.said.split("\n\n\n").at(-1) || "Working out how to look for it"}
          </p>
        </Show>
      </Show>
      <div class="two">
        <Field name="It starts">
          {pick(
            "product",
            p.of.product,
            here().products.filter((x) => !x.archived),
            "Anything",
          )}
        </Field>
        <Field name="For">
          {pick(
            "space",
            p.of.space,
            here().spaces.filter((x) => !x.archived),
            p.of.space ? undefined : "Choose",
          )}
        </Field>
      </div>
      <Field name="Who raea asks">
        {pick(
          "by",
          p.of.by,
          here().people.filter((x) => !x.archived),
          "Nobody",
        )}
      </Field>
      <Field name={kind() === "every" ? "What to make each time" : "What raea’s told each time"}>
        <textarea
          rows="5"
          value={p.of.text}
          onChange={(e) => void act(say(e.currentTarget.value, ...at()))}
        />
      </Field>
      <Button
        kind="ghost"
        icon="archive"
        onClick={() => {
          p.onBack();
          void act(
            set("archived", "yes", ...at()),
            "Stopped",
            () => void act(set("archived", undefined, ...at())),
          );
        }}
      >
        Stop it
      </Button>
    </>
  );
}
