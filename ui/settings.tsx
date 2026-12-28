// You first, then the workspace: each line says how things stand, and opens where it is to be changed.
import type { JSX } from "@solidjs/web";
import { go } from "./main.tsx";
import { createSignal, For, Show } from "solid-js";
import {
  apps,
  file,
  folder,
  here,
  leave,
  set,
  setUnsigned,
  signIn,
  unsigned,
  write,
  type Written,
} from "./api.ts";
import {
  act,
  Button,
  Chip,
  choices,
  Face,
  Icon,
  type IconName,
  Logo,
  person,
  Picture,
  Row,
  Say,
  tell,
  Top,
} from "./parts.tsx";

/* what the page looks like is kept in the browser: as the computer has it, until it's chosen here */
const root = document.documentElement;
const wear = (look: string | null) => {
  root.style.colorScheme = `only ${look ?? "light dark"}`;
};
wear(localStorage.getItem("look"));
const BIG = (s: string) => s[0].toUpperCase() + s.slice(1);

const Line = (p: {
  icon?: IconName;
  face?: JSX.Element;
  name: string;
  says: string;
  children: JSX.Element;
}) => (
  <details name="settings">
    <summary class="row">
      <Show when={p.icon} fallback={p.face}>
        <span class="round">
          <Icon name={p.icon!} />
        </span>
      </Show>
      <div>
        <b>{p.name}</b>
        <small>{p.says}</small>
      </div>
      <Icon name="chevron" />
    </summary>
    <div>{p.children}</div>
  </details>
);
/** Someone's photo and name, which everything they say here goes by. */
const Who = (p: { who: string }) => {
  const at = () => [
    "people",
    `${here().people.find((x) => [x.name, x.title].includes(p.who))?.name ?? folder(p.who)}.md`,
  ];
  return (
    <div class="named">
      <Picture
        name="Change photo"
        class="round"
        src={person(p.who).photo}
        onPick={(f) =>
          void act(
            (async () => {
              const [, page] = at(),
                name = page.replace(/\.md$/, /\.\w+$/.exec(f.name)?.[0] ?? ".jpg");
              await write(f, "people", name);
              await set("photo", name, ...at());
            })(),
          )
        }
      >
        <Icon name="user" />
      </Picture>
      <input
        aria-label="Name"
        value={person(p.who).name}
        onChange={(e) =>
          e.currentTarget.value.trim() && void act(set("name", e.currentTarget.value, ...at()))
        }
      />
    </div>
  );
};
const dollars = (n: number) => `$${n.toFixed(n && n < 1 ? 2 : 0)}`;
/** Which agents there are to work with, each on the sign-in everyone here shares. */
function Ai() {
  const [open, setOpen] = createSignal<{ agent: string; link: string; code?: string }>(),
    signed = () => Object.keys(here().accounts),
    begin = (agent: string) =>
      act(
        (async () => {
          setUnsigned();
          setOpen({ agent, ...(await signIn(agent)) });
        })(),
      );
  return (
    <Line
      icon="start"
      name="AI"
      says={
        signed().length
          ? `Works with ${BIG(signed().includes(here().agent) ? here().agent : signed()[0])}`
          : "Not signed in, so nothing can start"
      }
    >
      <For
        each={here().agents}
        fallback={<p>There’s no agent on this computer: install Claude Code or Codex.</p>}
      >
        {(a) => (
          <div class="row agent">
            <div>
              <b>{BIG(a)}</b>
              <small>
                {a in here().accounts ? here().accounts[a] || "Signed in" : "Not signed in"}
              </small>
            </div>
            <Show
              when={a in here().accounts}
              fallback={<Button onClick={() => void begin(a)}>Sign in</Button>}
            >
              <Show when={signed().length > 1}>
                <Chip
                  on={a === here().agent}
                  onPick={() => void act(set("agent", a, "workspace.md"))}
                >
                  {a === here().agent ? "In use" : "Use"}
                </Chip>
              </Show>
            </Show>
            <Show when={!(a in here().accounts) && open()?.agent === a && open()}>
              {(o) => (
                <div class="signin">
                  <a class="solid" href={o().link} target="_blank" rel="noreferrer">
                    Open {BIG(a)}’s page
                    <Icon name="arrow" />
                  </a>
                  <Show
                    when={o().code}
                    fallback={
                      <Say
                        name="The code it shows"
                        placeholder="Then paste the code it shows"
                        does="Sign in"
                        icon="check"
                        onSay={(code) => void act(signIn(a, code), "Signing in")}
                      />
                    }
                  >
                    <p>
                      Then type <code>{o().code}</code> there.
                    </p>
                  </Show>
                </div>
              )}
            </Show>
            <Show when={unsigned()?.signin === a && !(a in here().accounts) && unsigned()}>
              {(u) => <p role="alert">{u().wrong}</p>}
            </Show>
          </div>
        )}
      </For>
      <Show when={signed().length}>
        <p>Everyone in the workspace works with the same sign-in.</p>
      </Show>
    </Line>
  );
}
const APPS = [
  ["googledrive", "Google Drive", "Footage in, finished videos out"],
  ["dropbox", "Dropbox", "Footage in, finished videos out"],
  ["frame_io_v4", "Frame.io", "Footage in, finished videos out"],
  ["metaads", "Meta Ads", "How videos did as ads, in Learning"],
  ["tiktok_ads", "TikTok Ads", "How videos did as ads, in Learning"],
  ["slack", "Slack", "Says when something waits, or is ready"],
];
/** The apps this workspace works with, each by an account that's signed in once for everybody. */
const Apps = () => {
  const on = (a: string) => here().apps!.some((x) => x.id === a),
    names = () => APPS.filter(([a]) => on(a)).map(([, name]) => name);
  return (
    <Line icon="share" name="Apps" says={names().join(", ") || "None connected"}>
      <For each={APPS}>
        {([a, name, says]) => (
          <Row title={name} says={says}>
            <Show when={here().admin} fallback={<small>{on(a) ? "Connected" : ""}</small>}>
              <Button
                kind={on(a) ? "ghost" : "solid"}
                onClick={() =>
                  void act(
                    on(a)
                      ? apps("forget", { app: a })
                      : apps<{ link: string }>("connect", { app: a }).then((r) => {
                          location.href = r.link;
                        }),
                  )
                }
              >
                {on(a) ? "Disconnect" : "Connect"}
              </Button>
            </Show>
          </Row>
        )}
      </For>
    </Line>
  );
};
export function Settings() {
  const total = () => Object.values(here().spent).reduce((a, b) => a + b, 0),
    waiting = () => here().jobs.filter((j) => j.state === "waiting").length;
  const [dark, setDark] = createSignal(
    (localStorage.getItem("look") ?? "") === "dark" ||
      (!localStorage.getItem("look") && matchMedia("(prefers-color-scheme: dark)").matches),
  );
  const others = () =>
    here().people.filter((x) => !x.archived && ![x.name, x.title].includes(here().person));
  /** What somebody may do here, and whether they may at all. */
  const more = (e: MouseEvent, x: Written) => {
    const at = ["people", `${x.name}.md`],
      runs = x.role === "admin",
      away = (is: boolean) => set("archived", is ? "yes" : undefined, ...at);
    choices(
      e,
      [
        [
          {
            name: runs ? "Only let them work" : "Let them run it",
            icon: runs ? "user" : "settings",
            run: () => void act(set("role", runs ? undefined : "admin", ...at)),
          },
        ],
        [
          {
            name: "Take them out",
            icon: "close",
            danger: true,
            run: () =>
              void act(away(true), `${x.title} was taken out`, () => void act(away(false))),
          },
        ],
      ],
      x.email,
    );
  };
  return (
    <div class="scroll">
      <Top title="Settings">
        <Show when={here().email}>
          <Button onClick={() => void leave()}>Sign out</Button>
        </Show>
      </Top>
      <div class="page settings">
        <div class="rows">
          <Line
            face={<Face who={here().person} />}
            name={person(here().person).name}
            says="Your photo and your name"
          >
            <Who who={here().person} />
            <Show when={here().people.find((x) => x.name === here().person)?.email}>
              <label class="row">
                <div>
                  <b>Email me</b>
                  <small>When something has waited for you for a few minutes</small>
                </div>
                <input
                  type="checkbox"
                  role="switch"
                  checked={here().people.find((x) => x.name === here().person)!.mail}
                  onChange={(e) =>
                    void act(
                      set(
                        "mail",
                        e.currentTarget.checked ? undefined : "no",
                        "people",
                        `${here().person}.md`,
                      ),
                    )
                  }
                />
              </label>
            </Show>
          </Line>
          <label class="row">
            <span class="round">
              <Icon name={dark() ? "moon" : "sun"} />
            </span>
            <div>
              <b>Dark mode</b>
            </div>
            <input
              type="checkbox"
              role="switch"
              checked={dark()}
              onChange={(e) => {
                const look = e.currentTarget.checked ? "dark" : "light";
                setDark(look === "dark");
                localStorage.setItem("look", look);
                wear(look);
              }}
            />
          </label>
        </div>
        <h2>
          <Logo src={here().logo && file(here().logo!)} name={here().name} />
          {here().name}
        </h2>
        <div class="rows">
          <Line icon="layers" name="Workspace" says={here().name}>
            <div class="named">
              <Picture
                name="Change the logo"
                src={here().logo && file(here().logo!)}
                onPick={(f) =>
                  void act(
                    (async () => {
                      const name = `logo${/\.\w+$/.exec(f.name)?.[0] ?? ".png"}`;
                      await write(f, name);
                      await set("logo", name, "workspace.md");
                    })(),
                  )
                }
              />
              <input
                aria-label="Workspace name"
                value={here().name}
                onChange={(e) =>
                  e.currentTarget.value.trim() &&
                  void act(set("name", e.currentTarget.value, "workspace.md"))
                }
              />
            </div>
          </Line>
          <Line
            icon="user"
            name="People"
            says={[here().person, ...others().map((x) => x.name)]
              .map((w) => person(w).name)
              .join(", ")}
          >
            <For each={others()} keyed={(x) => x.name}>
              {(x) => (
                <Show
                  when={here().admin}
                  fallback={
                    <Row title={x().title} says={x().email} lead={<Face who={x().name} />} />
                  }
                >
                  <div class="row member">
                    <Who who={x().name} />
                    <input
                      aria-label={`${x().title}’s email`}
                      type="email"
                      placeholder="Email, to sign in with"
                      value={x().email ?? ""}
                      onChange={(e) =>
                        void act(
                          set(
                            "email",
                            e.currentTarget.value.trim().toLowerCase() || undefined,
                            "people",
                            `${x().name}.md`,
                          ),
                        )
                      }
                    />
                    <button type="button" class="versions" onClick={(e) => more(e, x())}>
                      {x().role === "admin" ? "Runs it" : x().email ? "Can work" : "Can’t sign in"}
                      <Icon name="chevron" />
                    </button>
                  </div>
                </Show>
              )}
            </For>
            <Show when={here().admin}>
              <Say
                name="Add someone by their email"
                placeholder="name@company.com"
                does="Add"
                icon="plus"
                onSay={(said) => {
                  const email = said.trim().toLowerCase(),
                    name = email
                      .replace(/@.*/, "")
                      .replace(/[._-]+/g, " ")
                      .replace(/\b\p{L}/gu, (c) => c.toUpperCase());
                  if (!/^\S+@\S+\.\S+$/.test(email))
                    return tell("That isn’t an email.", { wrong: true });
                  let page = folder(name);
                  while (here().people.some((x) => x.name === page && x.email !== email))
                    page += "-2";
                  return act(
                    write(`---\nname: ${name}\nemail: ${email}\n---\n`, "people", `${page}.md`),
                    `${name} can sign in with that email now`,
                  );
                }}
              />
            </Show>
          </Line>
          <Ai />
          <Show when={here().apps}>
            <Apps />
          </Show>
          <Line
            icon="money"
            name="Spending"
            says={`Lookups and Ideate ${dollars(total())}, agents ${dollars(here().used.month)} this month`}
          >
            <label class="row">
              Stop lookups and Ideate each month at
              <span class="money">
                $
                <input
                  inputmode="numeric"
                  placeholder="No limit"
                  value={here().limit ?? ""}
                  onChange={(e) =>
                    void act(
                      set("limit", e.currentTarget.value.replace(/[^\d.]/g, ""), "workspace.md"),
                    )
                  }
                />
              </span>
            </label>
            <label class="row">
              Stop agents each month at
              <span class="money">
                $
                <input
                  inputmode="numeric"
                  placeholder="No limit"
                  value={here().used.most ?? ""}
                  onChange={(e) =>
                    void act(
                      set("agents", e.currentTarget.value.replace(/[^\d.]/g, ""), "workspace.md"),
                    )
                  }
                />
              </span>
            </label>
            <For
              each={Object.entries(here().used.by)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)}
            >
              {([at, usd]) => {
                const [space, project] = at.split("/"),
                  is = here()
                    .spaces.find((s) => s.name === space)
                    ?.projects.find((x) => x.name === project);
                return (
                  <Row
                    title={is?.title ?? at}
                    opens={`Open ${is?.title}`}
                    onOpen={is && (() => go(space, project))}
                  >
                    <small>{dollars(usd)}</small>
                  </Row>
                );
              }}
            </For>
            <For each={Object.entries(here().spent).sort((a, b) => b[1] - a[1])}>
              {([who, usd]) => (
                <Row
                  title={
                    [...here().identities, ...here().spaces].find((i) => i.name === who)?.title ??
                    who
                  }
                >
                  <small>{dollars(usd)}</small>
                </Row>
              )}
            </For>
            <p>
              {here().lookups || here().ideates
                ? "Looking up brands, posts and ads costs a few cents each time, and so does talking an idea through. Claude and Codex are on your subscriptions: theirs is what the same work would cost without one."
                : "Nothing here costs anything yet. With a Monid key, raea can also look up brands, posts and ads."}
            </p>
          </Line>
          <Line
            icon={here().paused ? "pause" : "play"}
            name="Work"
            says={here().paused ? "Paused. Nothing new starts." : "Running"}
          >
            <label class="row">
              <div>
                <b>Start new work</b>
              </div>
              <input
                type="checkbox"
                role="switch"
                checked={!here().paused}
                onChange={(e) =>
                  void act(
                    set("paused", e.currentTarget.checked ? undefined : "yes", "workspace.md"),
                  )
                }
              />
            </label>
            <Show when={waiting()}>
              <p>
                {waiting() === 1 ? "One thing is" : `${waiting()} things are`} waiting to start.
              </p>
            </Show>
          </Line>
        </div>
      </div>
    </div>
  );
}
