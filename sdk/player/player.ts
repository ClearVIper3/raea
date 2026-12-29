// A film playing in a page. Its code runs in a frame of its own with nothing of the page's: no cookies, no network, no way
// to reach around it. The frame asks for parts of files, and this side reads the ones the film was bundled with.
import type { Bundle } from "./build";

export type { Bundle };
type Read = {
  read: (file: string, from: number, to?: number) => Promise<ArrayBuffer>;
  size: (file: string) => Promise<number>;
};
export type State = { frame: number; playing: boolean; frames: number; fps: number } & Record<
  string,
  any
>;

/** What may load in the frame: the engine's own files, a film's code, and nothing from anywhere else. The page itself has to
 *  say `frame-src 'none'` in its own policy, or a film could send its frame to another address with something in it. */
const policy = (engine: string, names: string) =>
  [
    "default-src 'none'",
    `script-src ${engine} blob: 'sha256-${names}' 'wasm-unsafe-eval'`,
    "style-src 'unsafe-inline'",
    "worker-src blob:",
  ].join("; ");

export function mount(
  into: HTMLElement,
  {
    engine,
    names,
    read,
    size,
    told,
    own,
  }: {
    /** where the engine's files are, as a whole address ending in "/" */
    engine: string;
    names: string[];
    /** the film is the page's own, as everything else on it is; one of anybody's is kept away from it */
    own?: boolean;
    told?: (what: string, more: any) => void;
  } & Read,
) {
  const frame = document.createElement("iframe"),
    { port1: line, port2 } = new MessageChannel(),
    waiting = new Map<number, { yes: (v: any) => void; no: (e: Error) => void }>();
  let asked = 0,
    here: () => void,
    cannot: (e: Error) => void;
  const ready = new Promise<void>((yes, no) => {
    here = yes;
    cannot = no;
  });
  ready.catch(() => {}); // whoever asks for something is told
  frame.sandbox.add("allow-scripts", ...(own ? ["allow-same-origin"] : []));
  frame.allow = "autoplay";
  frame.style.cssText = "border:0;width:100%;height:100%;display:block";
  const imports = JSON.stringify({
    imports: Object.fromEntries(names.map((n) => [n, `${engine}${n.replace("/", "-")}.js`])),
  });
  void crypto.subtle.digest("SHA-256", new TextEncoder().encode(imports)).then((sum) => {
    const hash = btoa(String.fromCharCode(...new Uint8Array(sum)));
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy(engine, hash)}">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{width:100%;height:100%;object-fit:contain;display:block}</style>
<canvas></canvas><script type="importmap">${imports}</script>
<script type="module" crossorigin src="${engine}start.js"></script>`;
  });
  const hello = (e: MessageEvent) => {
    if (e.source !== frame.contentWindow || e.data !== "raea is ready") return;
    removeEventListener("message", hello);
    frame.contentWindow!.postMessage("hello", "*", [port2]);
  };
  addEventListener("message", hello);
  // whatever comes from the frame may be the film's doing: it can ask for files by name, and it can say how it goes
  line.onmessage = async ({ data }) => {
    const { id, what, args } = data;
    if (!what) {
      const w = waiting.get(id);
      waiting.delete(id);
      return data.error === undefined ? w?.yes(data.ok) : w?.no(new Error(`${data.error}`));
    }
    if (id === undefined) {
      if (what === "here") here();
      if (what === "cannot") cannot(new Error(`${data.why}`));
      return told?.(what, data);
    }
    try {
      if (what === "read") {
        const [file, from, to] = args,
          ok = await read(`${file}`, Number(from), to === undefined ? undefined : Number(to));
        line.postMessage({ id, ok }, [ok]);
      } else if (what === "size") line.postMessage({ id, ok: await size(`${args[0]}`) });
      else throw new Error(`a film can't ask for ${what}`);
    } catch (e: any) {
      line.postMessage({ id, error: `${e.message}` });
    }
  };
  into.append(frame);
  let beat = requestAnimationFrame(function on() {
    beat = requestAnimationFrame(on);
    line.postMessage({ what: "screen" });
  });
  const ask = async <T>(what: string, ...args: unknown[]): Promise<T> => {
    await ready;
    line.postMessage({ id: ++asked, what, args });
    return new Promise((yes, no) => waiting.set(asked, { yes, no }));
  };
  return {
    frame,
    ready,
    /** Resolves once its first frame is shown. */
    load: (bundle: Bundle, at = 0) => ask<any>("load", bundle, at),
    /** Another bundle in its place, where the last one was, playing if it was playing. */
    swap: (bundle: Bundle) => ask<any>("load", bundle),
    play: () => ask<void>("play"),
    pause: () => ask<number>("pause"),
    seek: (at: number) => ask<any>("seek", at),
    state: () => ask<State>("state"),
    ask,
    remove() {
      removeEventListener("message", hello);
      cancelAnimationFrame(beat);
      line.close();
      frame.remove();
    },
  };
}
