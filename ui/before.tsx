// A project before there's anything to look at, on one card: what it's about, and under that the one thing that's going
// on or that somebody has to do.
import { For, Show } from "solid-js";
import { act, agentOf, Button, Cat, Icon, type IconName, Words } from "./parts.tsx";
import { busy, here, type Loaded, stop, workOn } from "./api.ts";
import { asked } from "../sdk/edit/form.ts";
import { many } from "./arrange.ts";
import { productOf } from "./flow.tsx";
import { go } from "./main.tsx";
import { Plan } from "./plan.tsx";
import { Questions } from "./questions.tsx";
import { says } from "./starts.tsx";
import { after, Subject, Whom, whom } from "./subject.tsx";

export function Before(p: { l: Loaded; guest: boolean; onStart: () => void }) {
  const job = () => workOn(p.l.space.name, p.l.project.name),
    asks = () => p.l.stage.asks.filter((a) => !a.answer),
    step = () => here().steps.find((s) => s.name === p.l.stage.at),
    name = () => agentOf(p.l.id).name,
    brief = () => asked(p.l.project.text),
    last = () => job()?.said.split(/\n+/).filter(Boolean).at(-1)?.replaceAll("**", ""),
    looks = () => whom(p.l),
    facts = (): [IconName, string][] => {
      const { factors } = p.l.project,
        by = here().starts.find((s) => s.name === factors.start),
        size = factors.size;
      return [
        ...(by && !after(p.l) ? [["calendar", says(by)] as [IconName, string]] : []),
        ...(size ? [["wide", size.replace("x", " × ")] as [IconName, string]] : []),
      ];
    };
  return (
    <div class="before">
      <article>
        <header>
          <Subject l={p.l} />
          <div>
            <small>
              {[productOf(p.l)?.title, after(p.l)]
                .filter((x, i, all) => x && all.indexOf(x) === i)
                .join(" · ") || "New"}
            </small>
            <h2>{brief().head || p.l.project.title}</h2>
            <Show when={brief().more}>
              <p>{brief().more}</p>
            </Show>
          </div>
        </header>
        <Show when={looks().length || facts().length}>
          <div class="facts">
            <Show when={looks().length}>
              <span>
                <span class="crew">
                  <For each={looks().slice(0, 5)}>{(w) => <Whom space={p.l.space} of={w} />}</For>
                </span>
                {looks().length > 2
                  ? `Looking at ${many(looks().length, "brand")}`
                  : looks()
                      .map((w) => w.title)
                      .join(" and ")}
              </span>
            </Show>
            <For each={facts()}>
              {(f) => (
                <span>
                  <Icon name={f[0]} />
                  {f[1]}
                </span>
              )}
            </For>
          </div>
        </Show>
        <Show when={!p.guest}>
          <section aria-live="polite">
            {busy(job()) ? (
              <div class="doing">
                <Cat of={p.l.id} live />
                <div>
                  <b>{name()} is on it</b>
                  <p>
                    {last() || (job()!.state === "waiting" ? "Waiting its turn" : "Getting ready")}
                  </p>
                </div>
                <Button icon="stop" onClick={() => void act(stop(job()!.id), "Stopped")}>
                  Stop
                </Button>
              </div>
            ) : asks().length ? (
              <Questions
                of={asks()}
                id={p.l.id}
                space={p.l.space.name}
                project={p.l.project.name}
              />
            ) : job()?.state === "failed" ? (
              <div class="doing bad">
                <Icon name="alert" />
                <div>
                  <b>It couldn’t finish</b>
                  <p>{last()}</p>
                </div>
                <Show when={after(p.l)}>
                  <Button onClick={() => go(p.l.space.name, "~learning")}>Change who</Button>
                </Show>
                <Button kind="main" onClick={p.onStart}>
                  Try again
                </Button>
              </div>
            ) : !step() || step()!.by === "raea" ? (
              <div class="doing">
                <Cat of={p.l.id} />
                <div>
                  <b>Ready when you are</b>
                  <p>{name()} asks here if anything’s missing.</p>
                </div>
                <Button kind="main" icon="send" onClick={p.onStart}>
                  Start
                </Button>
              </div>
            ) : (
              <div class="doing">
                <Cat of={p.l.id} />
                <div>
                  <b>{step()!.title}</b>
                  <p>{step()!.says}</p>
                </div>
              </div>
            )}
          </section>
        </Show>
        <Show when={!p.guest && after(p.l)}>
          <Plan l={p.l} />
        </Show>
        <Show when={brief().rest}>
          <details>
            <summary>
              Read the brief
              <Icon name="chevron" />
            </summary>
            <Words of={brief().rest} />
          </details>
        </Show>
      </article>
    </div>
  );
}
