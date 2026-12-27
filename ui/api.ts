// What the page asks of raea serve: the same commands anyone types, and the files. What it shows is read again whenever a
// space changes, whoever changed it.
import { createSignal } from "solid-js";
import type { Answers } from "../sdk/edit/commands.ts";
import type { Identity } from "../sdk/edit/project.ts";
import type { Job } from "../sdk/serve.ts";

type Page = {
  /** its folder */
  name: string;
  /** what it's called */
  title: string;
  /** put away */
  archived: boolean;
  text: string;
  factors: Record<string, string>;
};
export type Space = Page & { projects: Page[] };
export type Workspace = {
  name: string;
  person: string;
  /** who does the work, of the agents there are */
  agent: string;
  agents: string[];
  spaces: Space[];
  identities: Identity[];
  jobs: Job[];
};
/** What takes long enough to be a job. */
type Heavy = { add: Job; render: Job; work: Job };
/** A second, in samples. */
export const RATE = 48000;

const answer = async (r: Response) => {
  const is = await r.json();
  if (!r.ok) throw new Error(is.error);
  return is;
};
export const workspace = (): Promise<Workspace> => fetch("/api").then(answer);
export const stop = (job: number) => fetch(`/api/stop/${job}`, { method: "POST" }).then(answer);
export const ask = <K extends keyof (Answers & Heavy)>(
  space: string,
  command: K,
  body: { project?: string; args?: string[] } & Record<string, unknown> = {},
): Promise<(Answers & Heavy)[K]> =>
  fetch(`/api/${encodeURIComponent(space)}/${command}`, {
    method: "POST",
    body: JSON.stringify(body),
  }).then(answer);
export const file = (...parts: string[]) =>
  `/files/${parts
    .flatMap((p) => p.split("/"))
    .map(encodeURIComponent)
    .join("/")}`;
export const write = (body: BodyInit, ...parts: string[]) =>
  fetch(file(...parts), { method: "PUT", body }).then(answer);

/** Sets a name and its value in the first lines of a page, or takes it away, and leaves the rest as it's written. */
export async function set(name: string, value: string | undefined, ...parts: string[]) {
  const r = await fetch(file(...parts)),
    text = r.ok ? await r.text() : "",
    head = /^---\n([^]*?)\n---\n?/.exec(text),
    lines = (head?.[1] ?? "").split("\n").filter((l) => l && !l.startsWith(`${name}:`));
  if (value) lines.push(`${name}: ${value.replaceAll("\n", " ").trim()}`);
  const rest = text.slice(head?.[0].length ?? 0);
  return write(`${lines.length ? `---\n${lines.join("\n")}\n---\n` : ""}${rest}`, ...parts);
}

const [changes, change] = createSignal<Record<string, number>>({});
/** Read inside whatever shows a space, this has it read again when the space changes. */
export const changed = (space: string) => changes()[space] ?? 0;
/** Anything at all. */
export const anything = () => changes()[""] ?? 0;
const bump = (space?: string) =>
  change((c) => ({
    ...c,
    "": (c[""] ?? 0) + 1,
    ...(space && { [space]: (c[space] ?? 0) + 1 }),
  }));
const events = new EventSource("/api/events");
events.onmessage = (e) => bump(JSON.parse(e.data).changed);
let was = false;
events.onopen = () => {
  // back after being cut off: anything may have happened
  if (was) location.reload();
  was = true;
};
