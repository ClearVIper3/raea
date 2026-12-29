// What the page asks of raea serve: the same commands anyone types, and the files. What it shows is read again whenever a
// space changes, whoever changed it.
import { createMemo, createSignal, untrack } from "solid-js";
import type { Answers, Logged, Noted } from "../sdk/edit/commands.ts";
import type { Identity } from "../sdk/edit/project.ts";
import type { Folder } from "../sdk/apps.ts";
import type { Video } from "../sdk/edit/review.ts";
import type { Asked, Ears, Told } from "../sdk/ideate.ts";
import type { Job } from "../sdk/serve.ts";
import { type Filled, folder } from "../sdk/edit/form.ts";
import type { Flow, Stage } from "../sdk/edit/steps.ts";
import type { Start } from "../sdk/starts.ts";
import { arrange, many } from "./arrange.ts";

export type Page = {
  /** its folder */
  name: string;
  /** what it's called */
  title: string;
  /** put away */
  archived: boolean;
  /** a day, as 2027-01-09 */
  due?: string;
  text: string;
  factors: Record<string, string>;
  lists: Record<string, string[]>;
};
export type Space = Page & {
  projects: Page[];
  /** whom it watches, and pictures of what they posted */
  watching?: { name: string; title: string; link: string; logo?: string; posts: string[] }[];
};
/** Something written down for the whole workspace: a person, or a skill. */
export type Written = {
  name: string;
  title: string;
  text: string;
  photo?: string;
  /** a person's: what they sign in by, and `admin` if they run the workspace */
  email?: string;
  role?: string;
  /** whether they're written to when something waits for them */
  mail?: boolean;
  archived?: boolean;
};
export type Workspace = Flow & {
  name: string;
  /** every one there is here, if there's more than this */
  workspaces: { at: string; name: string; logo?: string; here: boolean }[];
  logo?: string;
  person: string;
  /** whoever something was made for, who has a link to that and nothing else */
  guest?: boolean;
  /** whether they run the workspace */
  admin: boolean;
  /** what they signed in by, where people do */
  email?: string;
  /** who does the work, of the agents there are */
  agent: string;
  agents: string[];
  /** the ones raea could fetch for them */
  fetched: string[];
  /** the ones signed in, and as whom */
  accounts: Record<string, string>;
  /** nothing new starts */
  paused: boolean;
  /** dollars a month, and what's been spent of them by what it was for */
  limit?: number;
  spent: Record<string, number>;
  /** what agents have used at their makers' prices: this month, the most they may, and on each project */
  used: { month: number; most?: number; by: Record<string, number> };
  /** how work comes in when nobody here asks for it, and what's wrong with one */
  starts: (Start & { wrong?: string })[];
  /** the form somebody has a link to, and nothing else */
  form?: { title: string; product?: string };
  /** whether brands, posts and ads can be looked up */
  lookups: boolean;
  /** whether an idea can be talked through here, and out loud */
  ideates: boolean;
  speaks: boolean;
  /** the apps that are connected, where any can be */
  apps?: { id: string; name: string; logo: string; who?: string }[];
  /** what raea has of its own for a step to use, and what generating came to this month */
  own: { id: string; name: string }[];
  generated: number;
  /** whether raea can write to somebody by itself */
  mails: boolean;
  /** in the app: the account signed in here, what its plan has, and the copy it keeps */
  account?: {
    user?: { email: string };
    has?: {
      plan: string;
      voice: number;
      lookups: boolean;
      posts: boolean;
      links: boolean;
      bytes: number;
      used: number;
    };
    copied: { at?: number; wrong?: string };
    copying: boolean;
    plans: string;
  };
  copies?: boolean;
  spaces: Space[];
  identities: Identity[];
  people: Written[];
  skills: Written[];
  jobs: Job[];
};
/** What takes long enough to be a job. */
type Heavy = Record<"add" | "render" | "work" | "identity" | "research" | "workflow", Job>;
type All = Answers & Heavy;
/** A second, in samples. */
export const RATE = 48000;

/** Where this workspace is: / by itself, or /@name/ beside others. */
const HOME = location.pathname;
const answer = async (r: Response) => {
  // their time here is up, or somebody took them out
  if (r.status === 401) location.reload();
  const is = await r.json();
  if (!r.ok) throw new Error(is.error);
  return is;
};
export const workspace = async (): Promise<Workspace> => {
  // the door knows which others there are, where there is one
  const [is, workspaces] = await Promise.all(
    ["api", "api/workspaces"].map((f) =>
      surely((signal) => fetch(`${HOME}${f}`, { signal }).then(answer)),
    ),
  );
  return { ...is, workspaces };
};
/** What's read from the server. When it's read again, what there was stays until the new is here, so nothing goes blank
 *  meanwhile. What it's `of` is another thing altogether, such as another space, and is waited for. */
export function steady<T>(read: () => Promise<T>, of: () => string = () => ""): () => T {
  let last: { of: string; is: T } | undefined,
    turn = 0;
  const [now, setNow] = createSignal<{ of: string; is: T }>(),
    run = createMemo(() => {
      const its = of(),
        mine = ++turn,
        reading = read().then((is) => {
          if (mine !== turn) return { of: its, is };
          const again = last?.of === its;
          last = { of: its, is };
          if (again) setNow(last);
          return last;
        });
      if (last?.of !== its) return reading;
      // what there is stays when it can't be read just now
      reading.catch(() => {});
      return last;
    });
  return () => {
    const first = run(),
      again = now();
    return (again?.of === first.of ? again : first).is;
  };
}
let held: () => Workspace;
/** The workspace as it is now. The page's first part reads it, and everything else asks for it here. */
export const here = () => held();
export const hold = (w: () => Workspace) => {
  held = w;
};
/** What somebody with a link said they're called, kept by their own browser. */
export const [called, call] = createSignal(localStorage.getItem("called") ?? "");
/** What's behind a link to an app, and what else is asked of the ones that are connected. */
/** Everything a step can use: raea's own, and what's connected. */
export const tools = () => [...here().own, ...(here().apps ?? [])];
/** The phone's: how it stands, or something done on it. */
export const phone = (what: string, body?: object) =>
  fetch(`${HOME}api/phone/${what}`, body && { method: "POST", body: JSON.stringify(body) }).then(
    answer,
  );
export const SCREEN = `${HOME}api/phone/see`;
export const apps = <T = unknown>(
  what: "look" | "connect" | "forget" | "found" | "all" | "sync",
  body: object = {},
): Promise<T> =>
  fetch(`${HOME}api/apps/${what}`, { method: "POST", body: JSON.stringify(body) }).then(answer);
export type Behind = { name: string; app: string; size: number; files: string[] };
/** Where an app's own picture is. */
export const picture = (app: string) => `${HOME}api/logos/${app}`;
/** What each folder a space keeps up with was, when it was last looked at. */
export const synced = async (space: Space): Promise<Record<string, Folder>> => {
  if (!space.lists.folders?.length) return {};
  const r = await fetch(file(space.name, "folders.json"));
  return r.ok ? r.json() : {};
};
/** Who a space is for: an identity, or several. */
export const whose = (s: Page) => s.lists.identity ?? [s.factors.identity].filter((x) => !!x);
export const stop = (job: number) =>
  fetch(`${HOME}api/stop/${job}`, { method: "POST" }).then(answer);
/** Starts signing an agent in, or gives it the code its page showed. */
export const signIn = (agent: string, code?: string): Promise<{ link: string; code?: string }> =>
  fetch(`${HOME}api/signin/${agent}`, { method: "POST", body: JSON.stringify({ code }) }).then(
    answer,
  );
/** Asks something of the account at raea: begin, leave, look, copy, computers or restore. */
export const account = <T = null>(what: string, body: object = {}): Promise<T> =>
  fetch(`${HOME}api/account/${what}`, { method: "POST", body: JSON.stringify(body) }).then(answer);
/** Has an agent that isn't on this computer fetched. */
export const fetchAgent = (agent: string) =>
  fetch(`${HOME}api/signin/${agent}`, {
    method: "POST",
    body: JSON.stringify({ fetch: true }),
  }).then(answer);
export type Olds = {
  at: string;
  projects: { name: string; at: number; videos: { id: string; name: string }[] }[];
};
/** What was made in raea 1 on this computer. */
export const raea1 = (): Promise<Olds> => fetch(`${HOME}api/raea1`).then(answer);
export const oldVideo = (id: string) => `${HOME}api/raea1/${id}`;
/** Gives raea to an agent outside it, or says what any other is to be told. */
export const give = (agent: string): Promise<string | null> =>
  fetch(`${HOME}api/give/${agent}`, { method: "POST", body: "{}" }).then(answer);
export const signOut = (agent: string) =>
  fetch(`${HOME}api/signin/${agent}`, { method: "POST", body: JSON.stringify({ out: true }) }).then(
    answer,
  );
export const ask = <K extends keyof All>(
  space: string,
  command: K,
  body: { project?: string; args?: string[] } & Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<All[K]> =>
  fetch(`${HOME}api/${encodeURIComponent(space)}/${command}`, {
    method: "POST",
    signal,
    headers: { "x-raea-guest": encodeURIComponent(called()) },
    body: JSON.stringify(body),
  }).then(answer);
/** Something that's only read is asked for again when no answer comes. One can get lost while the server starts over, and the
 *  whole page would wait for it. */
const surely = <T>(reads: (signal: AbortSignal) => Promise<T>): Promise<T> =>
  reads(AbortSignal.timeout(8000)).catch((e: Error) => {
    if (e.name !== "TimeoutError") throw e;
    return reads(AbortSignal.timeout(30000));
  });
/** Asks for something to be made, and says which project it is. */
export const begin = async (space: string, f: Filled): Promise<string> => {
  const { project } = await fetch(`${HOME}api/${encodeURIComponent(space)}/new`, {
    method: "POST",
    body: JSON.stringify(f),
  }).then(answer);
  bump(space);
  return project;
};
/** Says something to Ideate, and tells what it does about it as it does it. */
export async function* talk(space: string, body: Asked, signal: AbortSignal): AsyncGenerator<Told> {
  const r = await fetch(`${HOME}api/${encodeURIComponent(space)}/ideate`, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok) await answer(r);
  const from = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  for (let left = ""; ; ) {
    const { done, value } = await from.read();
    if (done) return;
    const l = (left + value).split("\n\n");
    left = l.pop()!;
    for (const x of l) yield JSON.parse(x.slice(6));
  }
}
/** A way to the voice that's good for one minute, or, with how long it listened, the count of that. */
export const ears = (space: string, body: { heard?: number } = {}): Promise<Ears> =>
  fetch(`${HOME}api/${encodeURIComponent(space)}/ideate/voice`, {
    method: "POST",
    body: JSON.stringify(body),
    keepalive: true,
  }).then(answer);
/** Where one of its ways in is, for somebody who isn't here. */
export const address = (link: string) => `${location.origin}${HOME}for/${link}/`;
/** Does what changes a space, and has it read again at once, before the server says that it changed. The server may be an
 *  ocean away, so with a `guess` at what a command will say then, that's shown right away, and until the server has said. */
export const act = async <K extends keyof All>(
  space: string,
  command: K,
  body: { project?: string; args?: string[] } & Record<string, unknown> = {},
  guess?: { of: keyof Answers; is: (was: any) => any },
) => {
  const key = guess && [space, body.project ?? "", guess.of].join("/");
  if (key) {
    guesses.set(key, [...(guesses.get(key) ?? []), guess.is]);
    again(space);
  }
  const over = () =>
    key &&
    guesses.set(
      key,
      guesses.get(key)!.filter((g) => g !== guess.is),
    );
  try {
    const is = await ask(space, command, body);
    over();
    // it says itself what was guessed at
    if (key && guess.of === (command as string)) {
      read.set(key, { at: changed(space), is: Promise.resolve(is) });
      again(space);
    } else bump(space);
    return is;
  } catch (e) {
    over();
    again(space);
    throw e;
  }
};
const guesses = new Map<string, ((was: any) => any)[]>();
/** Shows a space again without asking for anything that's known of it. */
const again = (space: string) => {
  const at = untrack(() => changed(space));
  for (const [k, r] of read) if (k.startsWith(`${space}/`) && r.at === at) r.at++;
  change((c) => ({ ...c, [space]: (c[space] ?? 0) + 1 }));
};
/** When everything that's being read has come. */
export const settled = () =>
  new Promise((r) => setTimeout(r)).then(() =>
    Promise.allSettled([...read.values()].map((x) => x.is)),
  );
export const file = (...parts: string[]) =>
  `${HOME}files/${parts
    .flatMap((p) => p.split("/"))
    .map(encodeURIComponent)
    .join("/")}`;
/** The most that's sent at once: what's between here and the server may take no more. */
const PART = 48e6;
export async function write(body: string | Blob, ...parts: string[]) {
  const put = (body: string | Blob, headers = {}) =>
    fetch(file(...parts), { method: "PUT", body, headers }).then(answer);
  let is: { file: string };
  if (typeof body === "string" || body.size <= PART) is = await put(body);
  else
    for (let at = 0; at < body.size; at += PART)
      is = await put(body.slice(at, at + PART), { "x-raea-part": `${at}/${body.size}` });
  bump(parts[0]);
  return is!;
}
export const leave = () => fetch("/sign-out", { method: "POST" }).then(() => location.reload());
/** Makes another workspace beside this one, and goes there. */
export const newWorkspace = async (name: string) => {
  location.href = (
    await fetch(`${HOME}api/workspace`, { method: "POST", body: JSON.stringify({ name }) }).then(
      answer,
    )
  ).at;
};
/** What's in a folder, or nothing if there's no such folder. */
export const list = (...parts: string[]): Promise<string[]> =>
  fetch(file(...parts)).then((r) => (r.ok ? r.json() : []));

/** Sets a name and its value in the first lines of a page, or takes it away, and leaves the rest as it's written. */
export async function set(name: string, value: string | undefined, ...parts: string[]) {
  const { head, rest } = await split(...parts),
    lines = head.filter((l) => !l.startsWith(`${name}:`));
  if (value) lines.push(`${name}: ${value.replaceAll("\n", " ").trim()}`);
  return write(`${lines.length ? `---\n${lines.join("\n")}\n---\n` : ""}${rest}`, ...parts);
}
/** Writes what a page says, and leaves its first lines. */
export async function say(text: string, ...parts: string[]) {
  const { head } = await split(...parts);
  return write(`${head.length ? `---\n${head.join("\n")}\n---\n` : ""}${text.trim()}\n`, ...parts);
}
async function split(...parts: string[]) {
  const r = await fetch(file(...parts)),
    text = r.ok ? await r.text() : "",
    head = /^---\n([^]*?)\n---\n?/.exec(text);
  return {
    head: (head?.[1] ?? "").split("\n").filter(Boolean),
    rest: text.slice(head?.[0].length ?? 0),
  };
}
export { folder };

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
const events = new EventSource(`${HOME}api/events`);
/** The sign-in that didn't work, and why. */
export const [unsigned, setUnsigned] = createSignal<{ signin: string; wrong: string }>();
events.onmessage = (e) => {
  const is = JSON.parse(e.data);
  if (is.signin) setUnsigned(is);
  // an agent outside raea has something for them to see
  else if (is.show) location.hash = `#/${is.show.split("/").map(encodeURIComponent).join("/")}`;
  else bump(is.changed);
};
let was = false;
events.onopen = () => {
  // back after being cut off: anything may have happened
  if (was) location.reload();
  was = true;
};

const read = new Map<string, { at: number; is: Promise<any> }>();
/** What a command says of a space, asked once until the space changes, however many parts of the page want it. */
export function of<K extends keyof Answers>(
  space: string,
  command: K,
  project = "",
): Promise<Answers[K]> {
  const at = changed(space),
    key = [space, project, command].join("/"),
    had = read.get(key),
    so = (is: Promise<any>) => {
      const l = guesses.get(key);
      return l?.length ? is.then((x) => l.reduce((a, g) => g(a), x)) : is;
    };
  if (had?.at === at) return so(had.is);
  const is = surely((signal) => ask(space, command, { project }, signal));
  is.catch(() => read.delete(key));
  read.set(key, { at, is });
  return so(is);
}
/** A project with all there is to show of it. */
export type Loaded = {
  id: string;
  space: Space;
  project: Page;
  videos: Video[];
  notes: Noted[];
  log: (Logged & { stands: boolean })[];
  /** where it is on its way */
  stage: Stage;
};
export const load = (spaces: Space[]): Promise<Loaded[]> =>
  Promise.all(
    spaces.flatMap((space) =>
      space.projects.map(async (project) => {
        const [videos, said, log, stage] = await Promise.all([
          of(space.name, "videos", project.name),
          of(space.name, "note", project.name),
          of(space.name, "log", project.name),
          of(space.name, "stage", project.name),
        ]);
        return {
          id: `${space.name}/${project.name}`,
          space,
          project,
          // numbered as they're read: along each row of the matrix, and down
          videos: arrange(videos, { off: [], hidden: {} }).cells.flatMap((c) => c.videos),
          notes: "notes" in said ? said.notes : [],
          log,
          stage,
        };
      }),
    ),
  );
/** The step a project is at, whether it's this person's turn, and the one after. */
export const placed = (l: Pick<Loaded, "stage">) => {
  const find = (n?: string) => here().steps.find((s) => s.name === n),
    { path, at, asks } = l.stage,
    step = find(at);
  return {
    step,
    /** through every step there is */
    done: path.length > 0 && !at,
    // what the client says, or what's sent, anyone here can see to
    mine: !!step && [here().person, "client", "send"].includes(step.by),
    next: at ? find(path[path.indexOf(at) + 1]) : undefined,
    asked: asks.find((a) => !a.answer),
  };
};
/** The agent's work on a project: what it's doing, or what it last did. */
export const workOn = (space: string, project: string) =>
  here().jobs.find(
    (j) => j.space === space && j.project === project && ["work", "send"].includes(j.args[0]),
  );
export const busy = (j?: Job) => ["waiting", "running"].includes(j?.state ?? "");
/** The newest of a video there's a file of, and pictures of it. */
export const newest = (v?: Video) => v?.versions.findLast((r) => r.there);
export const still = (l: { space: Space; project: Page }, v?: Video, at = 1) => {
  const r = newest(v);
  if (!r || ["game", "report"].includes(kind(r.file))) return;
  const to = file(l.space.name, l.project.name, r.file);
  return kind(r.file) === "picture" ? `${to}?r=${r.id}` : `${to}?still=${at}&r=${r.id}`;
};
/** What something that was made is, by its file. */
export const kind = (f: string) =>
  /\.html$/i.test(f)
    ? "game"
    : /\.md$/i.test(f)
      ? "report"
      : /\.(png|jpe?g|webp)$/i.test(f)
        ? "picture"
        : "video";
/** So many of what was made, by what it is: 5 videos, 1 report, or 3 files when they differ. */
export const counted = (videos: Video[], n = videos.length) => {
  const [is, ...more] = new Set(videos.map((v) => kind(v.versions.at(-1)?.file ?? "")));
  return many(n, more.length ? "file" : (is ?? "video"));
};
/** The video a project goes by: the first still to look at, or else its first. */
export const face = (l: Loaded) =>
  l.videos.find((v) => v.standing === "review" && newest(v)) ?? l.videos.find((v) => newest(v));
/** What a project made to be read, instead of watched. More than reports may be, one day: this is where that's said. */
export const toRead = (l: Loaded) => {
  const made = newest(face(l));
  return made && kind(made.file) === "report" ? made : undefined;
};
/** Whether it's still new to whoever is here: each version is, to everybody, until they've opened it. */
export const unread = (l: Loaded) => {
  const made = toRead(l),
    { person, guest } = here();
  return !!made && !guest && !l.stage.read?.some((r) => r.on === made.id && r.who === person);
};
/** Has the browser keep a file. */
export const download = (l: { space: Space; project: Page }, videos: Video[]) => {
  for (const v of videos) {
    const r = newest(v),
      a = document.createElement("a");
    if (!r) continue;
    a.href = file(l.space.name, l.project.name, r.file);
    a.download = r.file;
    a.click();
  }
};
