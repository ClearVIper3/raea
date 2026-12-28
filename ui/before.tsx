// A project before there's anything to look at: what it will be, how far it's got, and whatever it needs from somebody.
import { For, Show } from "solid-js";
import { agentOf, Button, Cat, Icon, None, Part, Words } from "./parts.tsx";
import { busy, face, here, type Loaded, placed, still, workOn } from "./api.ts";
import { cover, hue, Whose } from "./flow.tsx";
import { Questions } from "./questions.tsx";

export const product = (l: Pick<Loaded, "stage">) =>
  here().products.find((x) => x.name === l.stage.product);
/** What a project goes by: a moment of what was made, or else a picture of the kind of thing it is. */
export const look = (l: Loaded) => {
  const is = product(l);
  return still(l, face(l)) ?? (is && cover(is));
};
export function Before(p: { l: Loaded; guest: boolean; onStart: () => void }) {
  const job = () => workOn(p.l.space.name, p.l.project.name),
    asks = () => p.l.stage.asks.filter((a) => !a.answer),
    path = () => p.l.stage.path.flatMap((n) => here().steps.find((s) => s.name === n) ?? []),
    at = () => path().findIndex((s) => s.name === p.l.stage.at),
    name = () => agentOf(p.l.id).name,
    brief = () => p.l.project.text.trim();
  return (
    <div class="before">
      <header style={product(p.l) && { "--hue": hue(product(p.l)!) }}>
        <Show when={product(p.l) && cover(product(p.l)!)}>
          {(src) => <img src={src()} alt="" />}
        </Show>
        <div>
          <h2>{product(p.l)?.title ?? "Something new"}</h2>
          <Show when={product(p.l)?.makes}>{(makes) => <small>{makes()}</small>}</Show>
        </div>
      </header>
      <Show when={path().length > 1}>
        <ol class="along">
          <For each={path()}>
            {(s, i) => (
              <li
                class={{ now: i() === at(), past: placed(p.l).done || i() < at() }}
                aria-current={i() === at() ? "step" : undefined}
              >
                <span>
                  <Show when={placed(p.l).done || i() < at()} fallback={<Whose step={s} />}>
                    <Icon name="check" />
                  </Show>
                </span>
                {s.title}
              </li>
            )}
          </For>
        </ol>
      </Show>
      <Show when={busy(job())}>
        <section class="doing" aria-live="polite">
          <Cat of={p.l.id} live />
          <div>
            <b>{name()} is on it</b>
            <p>
              {job()!.said.split("\n\n\n").at(-1)?.replaceAll("**", "") ||
                (job()!.state === "waiting" ? "Waiting its turn" : "Getting ready")}
            </p>
          </div>
        </section>
      </Show>
      <Show when={!p.guest && !busy(job()) && asks().length}>
        <Part
          title={
            <>
              <Cat of={p.l.id} />
              {name()} needs to know
            </>
          }
        >
          <Questions of={asks()} space={p.l.space.name} project={p.l.project.name} name={name()} />
        </Part>
      </Show>
      <Show when={!p.guest && job()?.state === "failed"}>
        <section class="doing bad">
          <Icon name="alert" />
          <div>
            <b>It couldn’t finish</b>
            <p>{job()!.said.split("\n").filter(Boolean).at(-1)}</p>
          </div>
          <Button onClick={p.onStart}>Try again</Button>
        </section>
      </Show>
      <Show when={brief()} fallback={<None>The brief is empty.</None>}>
        <Part title="Brief">
          <div class="wrote">
            <Words of={brief()} />
          </div>
        </Part>
      </Show>
    </div>
  );
}
