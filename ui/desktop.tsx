// What there is only in the app (deploy/app): the folder it works in, and the raea that's ready to go in.
import { createSignal, Show } from "solid-js";
import { act, Button, Icon, Part } from "./parts.tsx";

type Tauri = {
  core: { invoke: <T>(name: string, args?: object) => Promise<T> };
  event: { listen: (name: string, does: (e: { payload: string }) => void) => Promise<unknown> };
};
const app = (globalThis as { __TAURI__?: Tauri }).__TAURI__;
const [newer, setNewer] = createSignal<string | null>(null),
  [folder, setFolder] = createSignal("");
if (app) {
  void app.event.listen("newer", (e) => setNewer(e.payload));
  void app.core.invoke<string | null>("update").then(setNewer);
  void app.core.invoke<string>("folder", { pick: false }).then(setFolder);
}
const restart = () => void act(app!.core.invoke("restart"));

/** At the foot of the sidebar, once there's a newer one. */
export const Newer = () => (
  <Show when={newer()}>
    {(v) => (
      <button type="button" aria-label="Restart to update" onClick={restart}>
        <span>
          <Icon name="rise" />
        </span>
        <b>Restart for raea {v()}</b>
      </button>
    )}
  </Show>
);
export const Desktop = () => (
  <Show when={app}>
    <Part title="This computer">
      <div class="rows">
        <div class="row">
          <span class="round">
            <Icon name="folder" />
          </span>
          <div>
            <b>Everything is kept in</b>
            <small>{folder()}</small>
          </div>
          <Button onClick={() => void act(app!.core.invoke("folder", { pick: true }))}>
            Change
          </Button>
        </div>
      </div>
    </Part>
  </Show>
);
