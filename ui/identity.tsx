// Who an identity is: a link says it all to begin with, and what was found from it is shown as it's found. What a person
// writes here goes over that, for whoever works on something of theirs.
import { createMemo, createSignal, For, Show } from "solid-js";
import type { Found, Post } from "../sdk/identity.ts";
import type { Identity } from "../sdk/edit/project.ts";
import { ask, busy, changed, file, folder, here, set, stop, write } from "./api.ts";
import { go } from "./main.tsx";
import { act, Ask, Cat, choices, Icon, IconButton } from "./parts.tsx";

const one = (v?: string | string[]) => (typeof v === "string" ? v : undefined);
/** Its files are listed for the page as they are in the workspace. */
const beside = (i: Identity, name?: string) => name && file("identities", i.name, name);

export const NewIdentity = (p: { onClose: () => void }) => (
  <Ask
    title="Where are they online?"
    does="Continue"
    onClose={p.onClose}
    onDo={async ({ where }) => {
      const it = where.trim();
      // someone who isn't online yet has only a name
      if (/\s/.test(it) || !it.includes(".")) {
        const at = folder(it);
        if (here().identities.some((i) => i.name === at))
          throw new Error("There’s an identity by that name already.");
        await write(`---\nname: ${it}\n---\n`, "identities", at, "identity.md");
        return go("~library", "identities", at);
      }
      const job = await ask("identities", "identity", { link: it });
      go("~library", "identities", job.project);
    }}
  >
    <p>Their website, app store page, TikTok, Instagram or YouTube. raea finds the rest.</p>
    <input
      name="where"
      autofocus
      required
      aria-label="Their link"
      placeholder="acme.com"
      autocomplete="off"
    />
  </Ask>
);

/** The newest look at who it is. */
const looking = (i: Identity) =>
  here().jobs.find((j) => j.space === "identities" && j.project === i.name);
const again = (i: Identity) => act(ask("identities", "identity", { project: i.name }));

/** What raea is doing to find out who this is, or why it couldn't. */
export const Looking = (p: { identity: Identity }) => (
  <Show when={looking(p.identity)}>
    {(j) => (
      <Show
        when={busy(j())}
        fallback={
          <Show when={j().state === "failed"}>
            <p class="doing" role="status">
              <Icon name="alert" />
              <span>{j().said.split("\n\n").at(-1)}</span>
              <button type="button" onClick={() => void again(p.identity)}>
                Try again
              </button>
            </p>
          </Show>
        }
      >
        <p class="doing" role="status">
          <Cat of={p.identity.name} live={j().state === "running"} />
          <span>
            {j().said.split("\n\n").at(-1) || (here().paused ? "Work is paused" : "Starting")}
          </span>
          <IconButton icon="stop" name="Stop" onClick={() => void act(stop(j().id))} />
        </p>
      </Show>
    )}
  </Show>
);
/** What else can be done with it. */
export const More = (p: { identity: Identity }) => (
  <button
    type="button"
    class="quiet"
    aria-label="More"
    data-tip="More"
    onClick={(e) => {
      const i = p.identity,
        away = (is: boolean) =>
          set("archived", is ? "yes" : undefined, "identities", i.name, "identity.md");
      choices(e, [
        [
          one(i.link) && {
            name: "Look again",
            icon: "restore",
            run: () => void again(i),
          },
          {
            name: "Remove",
            icon: "trash",
            danger: true,
            run: () => {
              go("~library", "identities");
              void act(away(true), `${i.title} was removed`, () => void act(away(false)));
            },
          },
        ],
      ]);
    }}
  >
    <Icon name="more" />
  </button>
);

const FIELDS = [
  ["link", "Link"],
  ["slogan", "Slogan"],
  ["email", "Email"],
  ["tiktok", "TikTok"],
  ["instagram", "Instagram"],
  ["youtube", "YouTube"],
  ["heading", "Headings"],
  ["font", "Text"],
] as const;
/** What it says of itself in a line each, which anyone can put right. */
export const Kit = (p: { identity: Identity }) => (
  <section>
    <h2>Details</h2>
    <div class="kit">
      <For each={FIELDS}>
        {([k, name]) => (
          <label>
            <span>{name}</span>
            <input
              value={one(p.identity[k]) ?? ""}
              placeholder="Not known"
              autocomplete="off"
              onChange={(e) =>
                void act(
                  set(
                    k,
                    e.currentTarget.value.trim() || undefined,
                    "identities",
                    p.identity.name,
                    "identity.md",
                  ),
                )
              }
            />
          </label>
        )}
      </For>
    </div>
  </section>
);

const CITED = /\[((?:tiktok|instagram|youtube|ads)-[\w-]+)\]/g;
const ran = (p: Post) => (p.until ?? Date.now()) - p.at;
const PLACES = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", ads: "Meta ads" };
/** What its agent wrote, a part at a time, with the posts it says it of. And what did best. */
export function Findings(p: { identity: Identity }) {
  const read = createMemo(async () => {
    changed("identities");
    const { identity: i } = p,
      get = (f: string) => fetch(beside(i, f)!, { cache: "no-cache" }),
      [said, found] = await Promise.all([get("found.md"), get("found.json")]);
    return {
      parts: (said.ok ? await said.text() : "")
        .split(/^## /m)
        .slice(1)
        .map((t) => {
          const [name, ...lines] = t.trim().split("\n");
          return { name, lines: lines.map((l) => l.replace(/^- /, "").trim()).filter(Boolean) };
        }),
      posts: found.ok ? ((await found.json()) as Found).posts : [],
    };
  });
  const [ads, setAds] = createSignal(false),
    shown = (of: boolean) =>
      read()
        .posts.filter((x) => x.picture && (x.on === "ads") === of)
        // ads by how long they ran, since few say how else they did
        .sort((a, b) => (of ? ran(b) - ran(a) : (b.score ?? -1) - (a.score ?? -1)));
  const Shot = (q: { post: Post }) => (
    <a
      href={q.post.url}
      target="_blank"
      rel="noreferrer"
      data-tip={[PLACES[q.post.on], q.post.says].filter(Boolean).join(" · ")}
    >
      <img src={beside(p.identity, q.post.picture)} alt={q.post.text.slice(0, 120)} />
    </a>
  );
  return (
    <>
      <Show when={shown(false).length + shown(true).length}>
        <section>
          <h2>What did best</h2>
          <Show when={shown(false).length && shown(true).length}>
            <div class="chips">
              <For each={[false, true]}>
                {(is) => (
                  <button
                    type="button"
                    class="chip"
                    aria-pressed={is === ads() ? "true" : "false"}
                    onClick={() => setAds(is)}
                  >
                    {is ? "Ads" : "Posts"}
                  </button>
                )}
              </For>
            </div>
          </Show>
          <div class="works">
            <For each={shown(shown(false).length ? ads() : true)} keyed={(x) => x.id}>
              {(x) => (
                <figure>
                  <Shot post={x()} />
                  <figcaption>{x().says ?? PLACES[x().on]}</figcaption>
                </figure>
              )}
            </For>
          </div>
        </section>
      </Show>
      <div class="found">
        <For each={read().parts} keyed={(x) => x.name}>
          {(part) => (
            <section>
              <h2>{part().name}</h2>
              <ul>
                <For each={part().lines}>
                  {(l) => (
                    <li>
                      {l
                        .replace(CITED, "")
                        .replace(/\*\*/g, "")
                        .replace(/\s+([.,;:])/g, "$1")}
                      <span class="cited">
                        <For
                          each={[...l.matchAll(CITED)].flatMap(
                            ([, id]) => read().posts.find((x) => x.id === id && x.picture) ?? [],
                          )}
                        >
                          {(x) => <Shot post={x} />}
                        </For>
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          )}
        </For>
      </div>
    </>
  );
}
