// Ideate: say what you have in mind, or type it, and the brief is written while you talk. The brief is the page, and yours
// to change. The voice is never needed: without a microphone, or a voice here at all, it's the same thing by typing.
import { createSignal, For, onCleanup, Show } from "solid-js";
import { ANYTHING, type Draft, filled, lacks, rewritten, wordsOf } from "../sdk/edit/form.ts";
import type { Ears, Need, Told, Turn } from "../sdk/ideate.ts";
import { apps, ask, begin, ears, here, type Space, talk } from "./api.ts";
import { bring } from "./files.tsx";
import { go, logo } from "./main.tsx";
import { ByLink } from "./share.tsx";
import {
  act,
  Button,
  Chip,
  choices,
  Icon,
  IconButton,
  type IconName,
  Logo,
  Row,
  Say,
  tell,
  Top,
} from "./parts.tsx";

const NEW = {
  title: "",
  parts: [] as Draft["parts"],
  product: undefined as string | undefined,
  said: {} as Draft["said"],
  files: [] as string[],
  links: [] as Draft["links"],
  turns: [] as Turn[],
  /** what was said last, by them and by it */
  you: "",
  it: "",
  offer: [] as string[],
  needs: [] as Need[],
  ready: false,
  /** the page is there to write on */
  begun: false,
};
type Kept = typeof NEW;

/** Something that goes with the brief, and can be taken out. */
const Held = (p: { icon?: IconName; of?: string; name: string; onOut: () => void }) => (
  <span class="chip">
    <Show when={p.icon} fallback={<small>{p.of}</small>}>
      <Icon name={p.icon!} />
    </Show>
    <span>{p.name}</span>
    <IconButton icon="close" name={`Leave out ${p.of ?? p.name}`} onClick={() => p.onOut()} />
  </span>
);
export function Ideate(p: { space: Space }) {
  const space = p.space.name,
    key = `ideate ${location.pathname}${space} ${here().person}`;
  let is: Kept = { ...NEW, ...JSON.parse(localStorage.getItem(key) ?? "{}") },
    now: AbortController | undefined,
    aloud: Voice | undefined,
    /** the last time they asked for the microphone, unless they've thought better of it */
    wanted: object | undefined,
    orb!: HTMLButtonElement;
  const [d, show] = createSignal(is),
    [state, setState] = createSignal<"off" | "opening" | "listening" | "speaking">("off"),
    [thinking, setThinking] = createSignal(false),
    [hearing, setHearing] = createSignal(""),
    [why, setWhy] = createSignal(
      !here().ideates
        ? "Nobody can talk it through here yet. Write it down, and make it."
        : here().speaks
          ? ""
          : "The voice isn’t set up here, so type.",
    ),
    [making, setMaking] = createSignal(false);
  /** Kept by their own browser until it's made: one to a person in each space. */
  const put = (x: Partial<Kept>) => {
      is = { ...is, ...x };
      show(is);
      localStorage.setItem(key, JSON.stringify(is));
    },
    begun = () => d().begun || !here().ideates,
    offered = () => here().products.filter((x) => !x.archived),
    product = () => offered().find((x) => x.name === d().product),
    form = () => (product()?.form.length ? product()!.form : ANYTHING);

  async function say(said: string, spoken = false) {
    if (now) {
      now.abort();
      // they only stopped for breath, or it was cut off in the middle of an answer
      if (!is.it) said = spoken ? `${is.you} ${said}` : said;
      else
        put({
          turns: [
            ...is.turns,
            { role: "user", content: is.you },
            { role: "assistant", content: `${is.it}…` },
          ],
        });
    }
    aloud?.hush();
    const mine = (now = new AbortController()),
      { turns, title, parts, product, said: answers, files, links } = is,
      brief = { title, parts, product, said: answers, files, links };
    put({ you: said, it: "", offer: [], begun: true });
    setThinking(true);
    try {
      const body = { said, turns, brief, aloud: !!aloud, heard: aloud?.heard() };
      for await (const t of talk(space, body, mine.signal)) if (now === mine) take(t, brief);
    } catch (e) {
      if (now !== mine) return;
      put({ offer: [said] });
      tell((e as Error).message, { wrong: true });
    }
    if (now !== mine) return;
    aloud?.end();
    now = undefined;
    setThinking(false);
  }
  /** Lets go of an answer that's on its way. */
  const drop = () => {
    now?.abort();
    now = undefined;
    setThinking(false);
  };
  function take(t: Told, was: Draft) {
    if (t.say) {
      aloud?.say(t.say);
      put({ it: is.it + t.say });
    }
    if (t.write) {
      // what they changed by hand meanwhile stays as they left it
      const at = (l: Draft["parts"], name: string) => l.find((x) => x.name === name)?.text;
      put(
        rewritten(is, {
          title: is.title === was.title ? t.write.title : "",
          parts: t.write.parts?.filter((x) => at(is.parts, x.name) === at(was.parts, x.name)),
        }),
      );
    }
    if (t.offer) put({ offer: t.offer });
    if (t.pick) put(t.pick);
    if (t.suggest)
      put({
        needs: [
          ...is.needs.filter((n) => n.what !== t.suggest!.what || n.app?.id !== t.suggest!.app?.id),
          t.suggest,
        ],
      });
    if (t.ready !== undefined) put({ ready: t.ready });
    if (t.turns) put({ turns: [...is.turns, ...t.turns] });
    if (t.wrong) {
      put({ offer: [is.you] });
      tell(t.wrong, { wrong: true });
    }
  }

  const quiet = (because = "") => {
    wanted = undefined;
    aloud?.close();
    aloud = undefined;
    setState("off");
    setHearing("");
    setWhy(because);
  };
  async function listen() {
    if (wanted) return quiet();
    const mine = (wanted = {});
    setWhy("");
    setState("opening");
    try {
      const v = await voice(space, {
        level: (n) => orb.style.setProperty("--level", n.toFixed(2)),
        speaks: (on) => setState(on ? "speaking" : "listening"),
        hears: setHearing,
        said: (text) => void say(text, true),
        off: quiet,
      });
      // they left, or thought better of it, while it was asked for
      if (wanted !== mine) return v.close();
      aloud = v;
      setState("listening");
    } catch (e) {
      if (wanted !== mine) return;
      quiet(
        {
          NotAllowedError:
            "The microphone isn’t allowed here, so type. Your browser’s settings can change that.",
          NotFoundError: "There’s no microphone here, so type.",
        }[(e as Error).name] ?? (e as Error).message,
      );
    }
  }
  // it was on its way to an answer when the page was closed
  if (is.you && !is.it) queueMicrotask(() => put({ offer: [is.you] }));
  // somebody who comes back from signing in to an app has it now
  const back = () => is.needs.some((n) => n.app) && void apps("found");
  addEventListener("focus", back);
  onCleanup(() => {
    removeEventListener("focus", back);
    drop();
    wanted = undefined;
    aloud?.close();
  });

  async function make() {
    const wants = filled(form(), is),
      missing = lacks(form(), wants);
    if (missing) return tell(`It needs an answer first: ${missing.name}`, { wrong: true });
    setMaking(true);
    drop();
    quiet();
    const made = begin(space, wants);
    if (!(await act(made))) return setMaking(false);
    localStorage.removeItem(key);
    go(space, await made);
  }
  const over = () => {
      const was = is;
      drop();
      aloud?.hush();
      put(NEW);
      tell("Started over", { undo: () => put(was) });
    },
    without = (n: Need) => put({ needs: is.needs.filter((x) => x !== n) }),
    needs = () =>
      d().needs.filter((n) =>
        n.app
          ? !here().apps?.some((a) => a.id === n.app!.id)
          : n.what !== "files" || !(d().files.length + d().links.length),
      ),
    part = (i: number, x: object) =>
      put({ parts: is.parts.map((y, k) => (k === i ? { ...y, ...x } : y)) }),
    Files = () => (
      <label class="chip">
        <Icon name="plus" />
        Add files
        <input
          type="file"
          multiple
          onChange={async (e) => {
            const l = [...(e.currentTarget.files ?? [])];
            if (await act(bring(space, l))) put({ files: [...is.files, ...l.map((f) => f.name)] });
          }}
        />
      </label>
    );
  return (
    <div class={["scroll", "ideate", { begun: begun() }]}>
      <Top
        title="Ideate"
        logo={<Logo src={logo(p.space)} name={p.space.title} />}
        onBack={() => go(space, "~new")}
      >
        <Show when={begun()}>
          <IconButton icon="undo" name="Start over" onClick={over} />
          <Button
            kind={d().ready ? "main" : "solid"}
            off={making() || !d().parts.some((x) => x.text.trim())}
            onClick={() => void make()}
          >
            Make it
          </Button>
        </Show>
      </Top>
      <Show
        when={begun()}
        fallback={
          <header>
            <h2>What do you have in mind?</h2>
            <p>Half an idea is enough. Talk it through, and the brief gets written as you go.</p>
          </header>
        }
      >
        <article class="page">
          <input
            class="title"
            aria-label="What it’s called"
            placeholder="Untitled"
            autocomplete="off"
            value={d().title}
            onInput={(e) => put({ title: e.currentTarget.value })}
          />
          <div class="chips">
            <Button
              kind="ghost"
              onClick={(e) =>
                choices(e, [
                  offered().map((x) => ({
                    name: x.title,
                    hint: x.name === is.product ? "✓" : undefined,
                    run: () => put({ product: x.name }),
                  })),
                  [
                    {
                      name: "Something of its own",
                      hint: is.product ? undefined : "✓",
                      run: () => put({ product: undefined }),
                    },
                  ],
                ])
              }
            >
              {product()?.title ?? "Something of its own"}
              <Icon name="chevron" />
            </Button>
            <For each={form().filter((q) => d().said[q.name])}>
              {(q) => (
                <Held
                  of={q.name}
                  name={d().said[q.name]}
                  onOut={() => put({ said: { ...is.said, [q.name]: "" } })}
                />
              )}
            </For>
            <For each={d().files}>
              {(f) => (
                <Held
                  icon="clip"
                  name={f}
                  onOut={() => put({ files: is.files.filter((x) => x !== f) })}
                />
              )}
            </For>
            <For each={d().links}>
              {(l) => (
                <Held
                  icon="folder"
                  name={l.name}
                  onOut={() => put({ links: is.links.filter((x) => x !== l) })}
                />
              )}
            </For>
            <Show when={!needs().some((n) => n.what === "files")}>
              <Files />
            </Show>
            <Show when={here().apps}>
              <ByLink onLink={({ name, link }) => put({ links: [...is.links, { name, link }] })} />
            </Show>
          </div>
          <For
            each={d().parts}
            keyed={false}
            fallback={
              <textarea
                aria-label="The brief"
                placeholder={
                  here().ideates
                    ? "The brief is written here as you talk. You can write in it too."
                    : "Write the brief here."
                }
                onChange={(e) =>
                  put({ parts: [{ name: "The idea", text: e.currentTarget.value }] })
                }
              />
            }
          >
            {(x, i) => (
              <section>
                <input
                  aria-label="What this part is"
                  autocomplete="off"
                  value={x().name}
                  onInput={(e) => part(i, { name: e.currentTarget.value })}
                />
                <textarea
                  aria-label={x().name}
                  value={x().text}
                  onInput={(e) => part(i, { text: e.currentTarget.value })}
                  onChange={() => put(rewritten(is, {}))}
                />
              </section>
            )}
          </For>
        </article>
      </Show>
      <div class="bar">
        <Show when={needs().length}>
          <div class="rows">
            <For each={needs()}>
              {(n) => (
                <Row
                  title={n.app?.name ?? (n.what === "files" ? "Your files" : "A workflow for this")}
                  says={n.why}
                >
                  <Show when={n.what === "files"}>
                    <Files />
                  </Show>
                  <Show when={n.what === "workflow"}>
                    <Button
                      onClick={async () => {
                        const wish = `${n.why}\n\nThe first of them, ${is.title}:\n${wordsOf(is)}`,
                          sent = ask("workflow", "workflow", { args: [wish] });
                        if (await act(sent, "It’s being added to Workflow")) without(n);
                      }}
                    >
                      Set it up
                    </Button>
                  </Show>
                  <Show when={n.app}>
                    <Show
                      when={here().admin}
                      fallback={<small>Ask whoever runs the workspace</small>}
                    >
                      <Button
                        onClick={() =>
                          void act(
                            apps<{ link: string }>("connect", { app: n.app!.id }).then((r) => {
                              // in a tab of its own, so the talk goes on
                              if (!window.open(r.link)) location.href = r.link;
                            }),
                          )
                        }
                      >
                        Connect
                      </Button>
                    </Show>
                  </Show>
                  <IconButton icon="close" name="Not now" onClick={() => without(n)} />
                </Row>
              )}
            </For>
          </div>
        </Show>
        <div class="last" aria-live="polite">
          <Show when={hearing() || d().you}>
            <small>{hearing() || d().you}</small>
          </Show>
          <Show when={d().it && !hearing()}>
            <p>{d().it}</p>
          </Show>
        </div>
        <Show when={d().offer.length}>
          <div class="chips">
            <For each={d().offer}>{(o) => <Chip onPick={() => void say(o)}>{o}</Chip>}</For>
          </div>
        </Show>
        <Show when={here().ideates}>
          <div class="talks">
            <button
              type="button"
              ref={orb}
              class={["orb", state(), { thinking: thinking() }]}
              disabled={!here().speaks}
              aria-label={state() === "off" ? "Talk" : "Stop listening"}
              data-tip={state() === "off" ? "Talk" : "Stop listening"}
              onClick={() => void listen()}
            >
              <Icon name="mic" />
            </button>
            <Say
              name="Say what you have in mind"
              placeholder={state() === "off" ? "Say what you have in mind" : "Talk, or type"}
              does="Send"
              onSay={(text) => {
                void say(text);
                return true;
              }}
            />
          </div>
        </Show>
        <Show when={why()}>
          <small role="status">{why()}</small>
        </Show>
      </div>
    </div>
  );
}

/* ---- the voice: the microphone to Ink, which says when they've finished, and the answer to Sonic as it's written ---- */
const AT = "wss://api.cartesia.ai",
  RATE = 24000,
  /** it stops listening once nobody has said anything for so long, since listening is paid for */
  IDLE = 90e3,
  /** how long its last words may still come back through the room */
  ECHO = 2.5;
/** What the microphone hears, at 16 or so thousand a second, a twentieth of a second at a time. */
const WORKLET = `registerProcessor("ears", class extends AudioWorkletProcessor {
  per = Math.max(1, Math.floor(sampleRate / 16000)); out = new Int16Array(800); at = 0; sum = 0; n = 0;
  process([[heard = []]]) {
    for (const x of heard) {
      this.sum += x;
      if (++this.n < this.per) continue;
      this.out[this.at++] = Math.max(-1, Math.min(1, this.sum / this.n)) * 32767;
      this.sum = this.n = 0;
      if (this.at === 800) { this.port.postMessage(this.out); this.at = 0; }
    }
    return true;
  }
});`;
const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""),
  wordsIn = (t: string) => t.split(/\s+/).filter(plain);
/** What was heard, less its own voice come back: what they said, and how many of the words it never said itself. */
function theirs(heard: string, own: string) {
  const l = wordsIn(heard),
    mine = wordsIn(own).map(plain),
    pairs = new Set(mine.slice(1).map((w, i) => `${mine[i]} ${w}`)),
    its = (i: number) => pairs.has(`${plain(l[i])} ${plain(l[i + 1])}`),
    fresh = l.filter((w) => !mine.includes(plain(w))).length;
  let n = 0;
  while (n + 1 < l.length && its(n)) n++;
  const same = l.slice(1).filter((_, i) => its(i)).length / (l.length - 1);
  return {
    text: l.length > 2 && same >= 0.7 && fresh < 2 ? "" : l.slice(n > 1 ? n + 1 : 0).join(" "),
    fresh,
  };
}
type Voice = Awaited<ReturnType<typeof voice>>;
async function voice(
  space: string,
  on: {
    level: (n: number) => void;
    speaks: (is: boolean) => void;
    /** what they're saying, as they say it, and all of it once they've finished */
    hears: (text: string) => void;
    said: (text: string) => void;
    off: (why: string) => void;
  },
) {
  if (!navigator.mediaDevices) throw new Error("This browser has no microphone to give, so type.");
  const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }),
    sound = new AudioContext(),
    closed = new AbortController(),
    playing = new Set<AudioBufferSourceNode>(),
    meter = () => new AnalyserNode(sound, { fftSize: 512 }),
    [into, out] = [meter(), meter()],
    loud = new GainNode(sound);
  let heard = 0,
    last = Date.now(),
    turn = crypto.randomUUID(),
    open = false,
    own = "",
    until = 0,
    mouth: Promise<[WebSocket, Ears]> | undefined;
  const count = () => {
      const n = heard;
      heard = 0;
      return n;
    },
    hush = () => {
      turn = crypto.randomUUID();
      open = false;
      for (const s of playing) s.stop();
      playing.clear();
      loud.gain.value = 1;
      until = Math.min(until, sound.currentTime);
      on.speaks(false);
    },
    close = () => {
      if (closed.signal.aborted) return;
      closed.abort();
      for (const t of mic.getTracks()) t.stop();
      void sound.close();
      void mouth?.then(([ws]) => ws.close());
      hear?.close();
      on.level(0);
      const n = count();
      if (n) void ears(space, { heard: n });
    },
    socket = async (path: string, more: Record<string, string> = {}) => {
      const e = await ears(space),
        q = new URLSearchParams({ cartesia_version: e.version, access_token: e.token, ...more }),
        ws = new WebSocket(`${AT}/${path}?${q}`);
      await new Promise((yes, no) => {
        ws.onopen = yes;
        ws.onerror = () => no(new Error("The voice can’t be reached, so type."));
      });
      return [ws, e] as [WebSocket, Ears];
    };
  let hear: WebSocket | undefined;
  const speaker = () =>
    (mouth ??= socket("tts/websocket").then((is) => {
      is[0].onmessage = (m) => play(JSON.parse(m.data));
      // it hangs up when it hasn't been asked for anything in a while
      is[0].onclose = () => (mouth = undefined);
      return is;
    }));
  /** It speaks from the words as they're written. One answer is one breath, so it's said as a whole. */
  const speak = async (text: string, more: boolean) => {
    const id = turn,
      [ws, e] = await speaker();
    if (id !== turn) return;
    ws.send(
      JSON.stringify({
        model_id: e.speaks,
        voice: { mode: "id", id: e.voice },
        language: "en",
        output_format: { container: "raw", encoding: "pcm_f32le", sample_rate: RATE },
        max_buffer_delay_ms: 300,
        context_id: id,
        transcript: text,
        continue: more,
      }),
    );
  };
  const failed = () => {
    mouth = undefined;
    on.off("The voice can’t be reached, so type.");
  };
  function play(m: { type: string; data?: string; context_id?: string }) {
    if (m.type !== "chunk" || !m.data || m.context_id !== turn) return;
    const x = new Float32Array(Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0)).buffer),
      b = sound.createBuffer(1, x.length, RATE),
      s = new AudioBufferSourceNode(sound, { buffer: b }),
      at = Math.max(sound.currentTime + 0.04, until);
    b.copyToChannel(x, 0);
    s.connect(out);
    s.start(at);
    until = at + b.duration;
    playing.add(s);
    on.speaks(true);
    s.onended = () => {
      playing.delete(s);
      last = Date.now();
      if (!playing.size && !closed.signal.aborted) on.speaks(false);
    };
  }
  try {
    await sound.resume();
    const code = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await sound.audioWorklet.addModule(code);
    URL.revokeObjectURL(code);
    const per = Math.max(1, Math.floor(sound.sampleRate / 16000)),
      rate = sound.sampleRate / per,
      node = new AudioWorkletNode(sound, "ears"),
      from = sound.createMediaStreamSource(mic);
    [[hear]] = await Promise.all([
      socket("stt/turns/websocket", {
        model: "ink-2",
        encoding: "pcm_s16le",
        sample_rate: `${rate}`,
      }),
      speaker(),
    ]);
    node.port.onmessage = ({ data }) => {
      if (hear!.readyState !== WebSocket.OPEN) return;
      hear!.send(data);
      heard += data.length / rate;
    };
    // it only runs while something listens to it
    from.connect(into);
    from
      .connect(node)
      .connect(new GainNode(sound, { gain: 0 }))
      .connect(sound.destination);
    out.connect(loud).connect(sound.destination);
  } catch (e) {
    close();
    throw e;
  }
  hear.onmessage = (e) => {
    const { type, transcript = "" } = JSON.parse(e.data) as { type: string; transcript?: string },
      near = playing.size > 0 || sound.currentTime < until + ECHO,
      is = near ? theirs(transcript, own) : { text: transcript.trim(), fresh: 9 };
    if (is.text) last = Date.now();
    // it lowers its voice when it hears somebody, and stops once it knows it isn't hearing itself
    if (type === "turn.start") loud.gain.value = 0.25;
    if (type === "turn.end") {
      loud.gain.value = 1;
      on.hears("");
      if (is.text) on.said(is.text);
    } else if (type === "turn.update") {
      // two words that aren't its own are somebody talking over it
      if (playing.size && is.fresh > 1) hush();
      if (!playing.size) on.hears(is.text);
    }
  };
  hear.onclose = () => !closed.signal.aborted && on.off("The voice was cut off. Tap to go on.");
  const wave = new Uint8Array(512);
  let level = 0;
  const draw = () => {
    if (closed.signal.aborted) return;
    (playing.size ? out : into).getByteTimeDomainData(wave);
    const peak = wave.reduce((a, x) => Math.max(a, Math.abs(x - 128)), 0) / 128;
    level += (Math.min(1, peak * 1.8) - level) * (peak > level ? 0.5 : 0.12);
    on.level(level);
    if (Date.now() - last > IDLE) return on.off("It stopped listening. Tap to go on.");
    requestAnimationFrame(draw);
  };
  draw();
  return {
    say(text: string) {
      // what's only written is never said
      const said = text.replace(/[*_#`]/g, "");
      if (!said) return;
      open = true;
      own = (own + said).slice(-1200);
      last = Date.now();
      speak(said, true).catch(failed);
    },
    end() {
      if (open) speak("", false).catch(failed);
      open = false;
    },
    hush,
    heard: count,
    close,
  };
}
