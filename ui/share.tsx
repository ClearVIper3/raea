// Work going out of a workspace, and footage coming in: the link a client has to a project and who it's sent to, and what's
// behind a link to an app.
import { createSignal, For, Show } from "solid-js";
import { act as change, apps, type Behind, here, set, type Space } from "./api.ts";
import { many, named } from "./arrange.ts";
import { act, Button, Chip, Icon, IconButton, Pop, Say, tell } from "./parts.tsx";
import type { Stage } from "../sdk/edit/steps.ts";

export const bytes = (n: number) =>
  n < 1e9 ? `${Math.max(1, Math.round(n / 1e6))} MB` : `${(n / 1e9).toFixed(1)} GB`;

export function Share(p: { space: Space; project: string; title: string; is?: Stage["shared"] }) {
  const does = (off = false) =>
      change(p.space.name, "share", { project: p.project, args: off ? ["off"] : [] }),
    copy = () => act(navigator.clipboard.writeText(p.is!.link), "Copied"),
    who = () => p.space.lists.clients ?? [],
    write = (l: string[]) =>
      act(set("clients", l.length ? `[${l.join(", ")}]` : undefined, p.space.name, "space.md")),
    /** what a step of this workspace needs to be told of a space */
    sends = (how: string) =>
      here().steps.some((s) => s.to.some((t) => t === how || t.startsWith(`${how} `)));
  return (
    <Pop
      class="share"
      button={(id) => (
        <button type="button" class="quiet" popovertarget={id} aria-label="Share" data-tip="Share">
          <Icon name="share" />
          <Show when={p.is?.newer}>
            <i class="dot" />
          </Show>
        </button>
      )}
    >
      <header>
        <b>Share</b>
        <Show when={p.is}>
          <IconButton
            icon="close"
            name="End the link"
            onClick={() => void act(does(true), "The link has ended", () => void act(does()))}
          />
        </Show>
      </header>
      <Show
        when={p.is}
        fallback={
          <>
            <p>Whoever has the link can watch, comment and approve. They see nothing else.</p>
            <Button kind="main" icon="share" onClick={() => void act(does())}>
              Make a link
            </Button>
          </>
        }
      >
        {(is) => (
          <>
            <button type="button" class="link" onClick={() => void copy()}>
              <span>{is().link.replace(/^https?:\/\//, "")}</span>
              <Icon name="copy" />
              Copy
            </button>
            <Show
              when={is().newer}
              fallback={
                <small>
                  It shows everything made up to {named(Date.parse(is().when!)).toLowerCase()}.
                </small>
              }
            >
              <p>Something newer has been made. They don’t see it yet.</p>
              <Button onClick={() => void act(does(), "They see the newest now")}>
                Show them the newest
              </Button>
            </Show>
          </>
        )}
      </Show>
      <fieldset class="chips">
        <legend>{p.space.title} gets it by email at</legend>
        <For each={who()}>
          {(e) => (
            <span class="chip">
              {e}
              <IconButton
                icon="close"
                name={`Take ${e} out`}
                onClick={() => void write(who().filter((x) => x !== e))}
              />
            </span>
          )}
        </For>
        <Say
          name={`Add an email for ${p.space.title}`}
          placeholder="name@company.com"
          does="Add"
          icon="plus"
          onSay={(said) => {
            const e = said.toLowerCase();
            if (!/^[^\s@,[\]]+@[^\s@,[\]]+\.[^\s@,[\]]+$/.test(e))
              return tell("That isn’t an email.", { wrong: true });
            return write([...new Set([...who(), e])]);
          }}
        />
      </fieldset>
      <Show when={sends("slack")}>
        <Put space={p.space} name="slack" says="Their Slack channel" like="#channel" />
      </Show>
      <Show when={["drive", "dropbox", "frame"].some(sends)}>
        <Put space={p.space} name="folder" says="Finished files go in" like="A link to a folder" />
      </Show>
    </Pop>
  );
}
/** One thing a space is told, once, about where its work goes. */
const Put = (p: { space: Space; name: string; says: string; like: string }) => (
  <label class="field">
    {p.says}
    <input
      autocomplete="off"
      placeholder={p.like}
      value={p.space.factors[p.name] ?? ""}
      onChange={(e) =>
        void act(set(p.name, e.currentTarget.value.trim() || undefined, p.space.name, "space.md"))
      }
    />
  </label>
);

/** Files that are in an app already, by the link to them. What's behind it is looked at before anything's brought. */
export function ByLink(p: { onLink: (l: Behind & { link: string }) => unknown }) {
  const [looking, setLooking] = createSignal(false);
  return (
    <Pop
      class="share"
      button={(id) => (
        <Chip opens={id}>
          <Icon name="share" />
          Add a link
        </Chip>
      )}
    >
      <Say
        name="A link to a folder or a file"
        placeholder="Google Drive, Dropbox or Frame.io"
        does="Add"
        icon="plus"
        onSay={async (link) => {
          setLooking(true);
          const ok = await act(
            (async () => {
              const is = await apps<Behind>("look", { link });
              if (!is.files.length) throw new Error("There’s no footage or pictures in there.");
              await p.onLink({ ...is, link });
              tell(`${many(is.files.length, "file")} in ${is.name}`);
            })(),
          );
          setLooking(false);
          return ok;
        }}
      />
      <small aria-live="polite">
        {looking()
          ? "Looking at what’s there"
          : here().apps?.length
            ? "Copy it from the address bar, or with Copy link."
            : "Somebody who runs the workspace connects the app first, in Settings."}
      </small>
    </Pop>
  );
}
