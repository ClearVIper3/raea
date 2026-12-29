// The account somebody has at raea, for the app on a computer of their own: what their plan has in it, a link others can
// open, where they post, and room for a copy of it all. A workspace on a server has keys of its own and no account.
//
// It's the service raea 1 has always asked, so a plan, a sign-in and a link are the same in both. Its keys stay with it:
// what's asked for goes there, and it says what a plan has.
import { createHash, randomBytes } from "node:crypto";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, hostname } from "node:os";
import { basename, dirname, join } from "./path.ts";
import { type App, NETWORKS } from "./market.ts";
import { drop, keep, read } from "./secret.ts";

const API = () => process.env.RAEA_API ?? "https://api.renderanything.ai",
  /** where Google and Apple bring somebody back to: the address they know raea by */
  DOOR = () => process.env.RAEA_API ?? "https://api.raea.io",
  HOME = () => process.env.RAEA_HOME ?? join(homedir(), ".raea"),
  FILE = () => join(HOME(), "account.json");
/** What a plan has in it. */
type Has = {
  plan: string;
  /** minutes a month of talking with Ideate */
  voice: number;
  lookups: boolean;
  posts: boolean;
  links: boolean;
  /** room for copies, and how much of it is taken */
  bytes: number;
  used: number;
};
export type Account = { user: { email: string; login?: string }; device: string; has?: Has };

/** Whether this is the app, on somebody's own computer. */
export const own = () => !!process.env.RAEA_APP;
/** Who's signed in here, if anybody is. */
export function mine(): Account | undefined {
  if (!own()) return;
  try {
    return JSON.parse(readFileSync(FILE(), "utf8"));
  } catch {} // nobody is
}
const write = (is: Account) => {
  mkdirSync(HOME(), { recursive: true });
  writeFileSync(FILE(), `${JSON.stringify(is, null, 2)}\n`);
};
let pass: Promise<string | undefined> | undefined;
type Told = { error?: string; message?: string };
const said = (is: Told, status: number) =>
  is.message ??
  (status === 401
    ? "your raea account is signed out here: sign in again under Settings"
    : `your raea account couldn't be asked (${is.error ?? status}): try again in a minute`);
/** Asks the account's service something, and gives back whatever it answers. */
async function reach(path: string, init: RequestInit = {}) {
  const token = await (pass ??= read());
  if (!token) pass = undefined;
  return fetch(`${API()}/${path}`, {
    signal: AbortSignal.timeout(90e3),
    ...init,
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
  });
}
export async function ask<T = any>(path: string, body?: object, method = "POST"): Promise<T> {
  const r = await reach(path, body && { method, body: JSON.stringify(body) }).catch(() => {
      throw new Error("raea's service can't be reached: is this computer online?");
    }),
    is: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(said(is, r.status)), { status: r.status });
  return is;
}

/** Has what the plan has in it said again: it's asked for now and then, since plans change elsewhere. */
export async function look() {
  const is = mine();
  if (!is) return;
  const b = await ask("v1/billing");
  write({
    ...is,
    has: {
      plan: b.voice.plan,
      voice: b.voice.unlimited ? 1e6 : b.voice.included,
      lookups: b.pool.included_cents > 0 || b.voice.unlimited,
      posts: b.included.publish || b.voice.unlimited,
      links: b.included.share || b.voice.unlimited,
      bytes: b.included.storage_gb * 1024 ** 3,
      used: b.usage.storage_bytes,
    },
  });
}
/** What this computer is to the service: the same in raea 1, so the two together are one computer. */
function machine() {
  const said = (line: string[], is: RegExp) => is.exec(`${Bun.spawnSync(line).stdout}`)?.[1],
    id =
      process.env.RAEA_MACHINE_ID ??
      (process.platform === "darwin"
        ? said(
            ["/usr/sbin/ioreg", "-rd1", "-c", "IOPlatformExpertDevice"],
            /"IOPlatformUUID"\s*=\s*"([^"]+)"/,
          )
        : process.platform === "win32"
          ? said(
              ["reg", "query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
              /MachineGuid\s+REG_SZ\s+(\S+)/,
            )
          : ["/etc/machine-id", "/var/lib/dbus/machine-id"]
              .filter((f) => existsSync(f))
              .map((f) => readFileSync(f, "utf8").trim())[0]);
  return id && createHash("sha256").update(`raea-machine/1:${id}`).digest("hex");
}
async function arrived(is: Account & { token: string }) {
  await keep(is.token);
  pass = undefined;
  write({ user: is.user, device: is.device });
  await look();
}
const open = async (path: string, body: object) => {
    const r = await fetch(`${DOOR()}/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20e3),
      }).catch(() => {
        throw new Error("raea's service can't be reached: is this computer online?");
      }),
      is: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(said(is, r.status));
    return { status: r.status, is };
  },
  url64 = (b: Buffer) => b.toString("base64url");
let going: { state: string; verifier: string } | undefined,
  turn = 0;
/** Starts signing somebody in: a page to open, which leads back to `back`, or a code to type on it. */
export async function begin(by: string, back: string, done: (wrong?: string) => void) {
  const mine = ++turn;
  if (by !== "github") {
    going = { state: url64(randomBytes(24)), verifier: url64(randomBytes(32)) };
    const q = new URLSearchParams({
      redirect: back,
      challenge: url64(createHash("sha256").update(going.verifier).digest()),
      state: going.state,
      device_name: hostname(),
    });
    return { link: `${DOOR()}/auth/${by === "apple" ? by : "google"}/desktop?${q}` };
  }
  const { is } = await open("auth/github/code", {});
  void (async () => {
    for (
      let every = is.interval ?? 5, t = Date.now();
      mine === turn && Date.now() - t < is.expires_in * 1000;
    ) {
      await new Promise((f) => setTimeout(f, every * 1000));
      const r = await open("auth/github/token", {
        device_code: is.device_code,
        device_name: hostname(),
        machine: machine(),
      });
      if (r.status === 202) every = Math.max(every, r.is.interval ?? every);
      else return arrived(r.is).then(() => done());
    }
  })().catch((e) => done(e.message));
  return { link: is.verification_uri as string, code: is.user_code as string };
}
/** Somebody came back from the page they signed in on. */
export async function back(q: URLSearchParams) {
  const was = going;
  going = undefined;
  if (!was || q.get("state") !== was.state)
    throw new Error("that sign-in was started somewhere else: start again in raea");
  if (!q.get("code")) throw new Error(q.get("message") ?? "you weren't signed in: try again");
  const { is } = await open("auth/desktop/token", {
    code: q.get("code"),
    verifier: was.verifier,
    machine: machine(),
  });
  await arrived(is);
}
export async function leave() {
  await ask("auth/signout", {}).catch(() => {}); // it's forgotten here either way
  await drop();
  pass = undefined;
  rmSync(FILE(), { force: true });
}
/** Where a plan is picked, paid for or changed. */
export const plans = () => "https://raea.io/account";

/** Sends a file to the account's room, where one that's there already isn't sent again. Gives back what it's called. */
export async function put(file: string, why?: "publish"): Promise<string> {
  const hash = createHash("sha256"),
    is = Bun.file(file);
  for await (const b of createReadStream(file)) hash.update(b);
  const sha256 = hash.digest("hex"),
    to = await ask("v1/storage/uploads", { sha256, size: is.size, ...(why && { purpose: why }) }),
    send = async (url: string, part: Blob) => {
      for (let tries = 0; ; tries++) {
        const r = await fetch(url, { method: "PUT", body: part }).catch(() => undefined);
        if (r?.ok) return r.headers.get("etag") ?? "";
        if (tries === 3) throw new Error(`${basename(file)} couldn't be sent: try again`);
        await new Promise((f) => setTimeout(f, 1000 * 2 ** tries));
      }
    };
  if (to.exists) return sha256;
  if (to.url) {
    await send(to.url, is);
    await ask("v1/storage/uploads/complete", { sha256 });
    return sha256;
  }
  const parts: { n: number; etag: string }[] = [];
  for (const { n, url } of to.parts)
    parts.push({ n, etag: await send(url, is.slice((n - 1) * to.part_size, n * to.part_size)) });
  await ask("v1/storage/uploads/complete", { sha256, upload_id: to.upload_id, parts });
  return sha256;
}

const TYPES: Record<string, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};
const type = (file: string) => TYPES[file.split(".").at(-1)!.toLowerCase()];
/** Whether somebody outside can be shown it by a link. */
export const shows = (file: string) => !!type(file);
type Link = {
  id: string;
  url: string;
  item?: string;
  project?: string;
  state: string;
  version: { n: number };
  guest_comments: number;
  last_guest_comment_at?: number;
  approved?: { by: string; at: number; version: number };
};
/** One link to all of these, where the newest of each is a version beside the ones before it. `sent` is which of a
 *  project's videos each version is. */
export async function share(
  o: { key: string; project: string; title: string; was?: string },
  videos: { id: number; name: string; file: string }[],
): Promise<{ link: string; sent: Record<string, number> }> {
  const sent: Record<string, number> = {},
    links: Link[] = [];
  for (const v of videos) {
    const l = await ask<Link>("v1/review-links", {
      sha256: await put(v.file),
      type: type(v.file),
      title: videos.length > 1 ? `${o.title}, ${v.name}` : o.title,
      item: `raea-2/${o.key}/${v.name}`,
      project: o.project,
    });
    links.push(l);
    sent[`${l.id}/${l.version.n}`] = v.id;
  }
  if (links.length === 1) return { link: links[0].url, sent };
  const ids = links.map((l) => l.id),
    { sets } = await ask("v1/review-sets"),
    old = sets.find((s: any) => s.url === o.was && s.state === "live");
  if (old && `${old.links}` === `${ids}`) return { link: old.url, sent };
  const set = await ask("v1/review-sets", { title: o.title, links: ids });
  if (old) await ask(`v1/review-sets/${old.id}`, {}, "DELETE");
  return { link: set.url, sent };
}
/** Ends a link, and those behind it. */
export async function unshare(link: string, sent: Record<string, number>) {
  const { sets } = await ask("v1/review-sets");
  for (const s of sets)
    if (s.url === link && !s.stopped_at) await ask(`v1/review-sets/${s.id}`, {}, "DELETE");
  for (const id of new Set(Object.keys(sent).map((k) => k.split("/")[0])))
    await ask(`v1/review-links/${id}`, {}, "DELETE").catch((e) => {
      if (e.status !== 404) throw e;
    });
}
export type Heard = {
  key: string;
  project: string;
  /** which version, as `share` told it */
  of: string;
  who: string;
  /** what they said and when in it, in seconds, and where on it; a yes says nothing */
  text?: string;
  at?: number;
  x?: number;
  y?: number;
};
const asked = new Map<string, string>();
/** What people said by the links there are, since it was last asked. */
export async function heard(): Promise<Heard[]> {
  const { links } = await ask<{ links: Link[] }>("v1/review-links"),
    out: Heard[] = [];
  for (const l of links) {
    const { id, project } = l,
      now = `${l.guest_comments} ${l.last_guest_comment_at} ${l.approved?.at}`;
    if (!l.item?.startsWith("raea-2/") || !project || asked.get(id) === now) continue;
    if (l.guest_comments)
      // it says a yes as a comment too
      for (const c of (await ask(`v1/review-links/${id}`)).comments)
        if (c.guest && !/^Approved v\d+$/.test(c.body))
          out.push({
            key: c.id,
            project,
            of: `${id}/${c.version}`,
            who: c.name,
            text: c.body,
            at: c.t ?? undefined,
            x: c.x ?? undefined,
            y: c.y ?? undefined,
          });
    if (l.approved)
      out.push({
        key: `yes ${id}/${l.approved.version}`,
        project,
        of: `${id}/${l.approved.version}`,
        who: l.approved.by,
      });
    asked.set(id, now);
  }
  return out;
}

/** The networks it can post to, by the service's own connections. */
const POSTS = ["youtube", "linkedin"];
const apps: Record<string, (body: any) => Promise<unknown>> = {
  accounts: async () =>
    (await ask("v1/connections")).connections
      .filter((c: any) => POSTS.includes(c.provider) && !c.broken)
      .map((c: any) => ({
        id: c.id,
        app: c.provider,
        since: new Date(c.created_at).toISOString(),
        who: c.name,
      })),
  catalogue: async (): Promise<App[]> =>
    POSTS.map((id) => ({
      id,
      name: NETWORKS[id].name,
      says: "Finished videos, posted",
      group: "Social",
      logo: NETWORKS[id].logo,
    })),
  connect: async ({ app }) => ({ link: (await ask(`v1/connections/${app}/start`, {})).url }),
  forget: async ({ app }) => {
    for (const a of (await apps.accounts({})) as { id: string; app: string }[])
      if (a.app === app) await ask(`v1/connections/${a.id}`, {}, "DELETE");
  },
  adaccounts: async () =>
    ((await apps.accounts({})) as { id: string; app: string; who: string }[]).map((a) => ({
      id: `${a.app}/${a.id}`,
      name: a.who,
    })),
  /** Posts a file, and waits until the network has it or says why it won't. */
  post: async ({ account, url, title, text }) => {
    let { post } = await ask("v1/posts", {
      media: await put(url, "publish"),
      type: type(url),
      caption: text,
      targets: [
        {
          connection: account,
          fields: { title: title.slice(0, 100), privacy: "public", visibility: "PUBLIC" },
        },
      ],
    });
    for (let i = 0; i < 120; i++) {
      const [t] = post.targets;
      if (t.status === "published") return { id: post.id };
      if (t.status === "failed" || t.status === "canceled")
        throw new Error(t.error ?? "it wasn't taken");
      await new Promise((f) => setTimeout(f, 3000));
      ({ post } = await ask(`v1/posts/${post.id}`));
    }
    return { id: post.id };
  },
  /** What was posted from here, with what came of it. */
  posted: async ({ account }) => {
    const { posts } = await ask("v1/posts"),
      out = posts.flatMap((p: any) =>
        p.targets
          .filter((t: any) => t.connection === account && t.status === "published")
          .map((t: any) => ({ p, t })),
      ),
      { stats } = out.length
        ? await ask(`v1/posts/stats?ids=${out.map((x: any) => x.p.id)}`)
        : { stats: {} };
    return {
      rows: out.map(({ p, t }: any) => ({
        platformPostId: t.remote_id,
        platformPostUrl: t.remote_url,
        publishedAt: new Date(t.updated_at).toISOString(),
        postId: p.id,
        post: { content: t.caption ?? p.caption },
        metrics: stats[t.id] ?? {},
      })),
      more: false,
    };
  },
  ads: async () => ({ rows: [], more: false }),
};

/** What an account has of what a workspace asks others for. */
export const covers = (kind: string) => {
  const is = mine()?.has;
  return (
    !!is &&
    { voice: is.voice > 0, brain: is.voice > 0, monid: is.lookups, seen: is.lookups, apps: true }[
      kind
    ] === true
  );
};
/** Answers for one of them, in the words a workspace knows it by. */
export async function stand(kind: string, path: string, req: Request): Promise<Response> {
  try {
    if (kind === "apps") {
      if (!Object.hasOwn(apps, path))
        throw new Error("that app can't be used from this computer yet");
      return Response.json((await apps[path](req.method === "POST" ? await req.json() : {})) ?? {});
    }
    const to = (
      {
        "voice/access-token": "v1/voice/token",
        "voice/heard": "v1/voice/heard",
        "brain/chat/completions": "v1/voice/complete",
        "seen/embeddings": "v1/embeddings",
        "monid/run": "v1/lookups",
      } as Record<string, string>
    )[`${kind}/${path}`];
    if (!to) throw new Error(`${kind} isn't set up here`);
    const r = await reach(to, {
      method: "POST",
      body: await req.text(),
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(180e3)]),
    });
    if (r.ok) return r;
    return Response.json(
      { error: said((await r.json().catch(() => ({}))) as Told, r.status) },
      { status: r.status },
    );
  } catch (e: any) {
    return Response.json({ error: e.message }, { status: 502 });
  }
}

// A copy of the workspace, in the account's room: each file once by what's in it, and a list of them all. The service
// remembers the newest list of each computer, and raea 1's is named in ours, so neither loses the other's.
type List = { v: 1; raea: 2; name: string; made_at: number; before?: string; files: Copy[] };
type Copy = { path: string; size: number; sha256: string };
type Copies = {
  at?: number;
  wrong?: string;
  list?: string;
  files: Record<string, Copy & { stamp: string }>;
};
const copies = (root: string) => join(root, ".raea-copies.json"),
  had = (root: string): Copies =>
    existsSync(copies(root)) ? JSON.parse(readFileSync(copies(root), "utf8")) : { files: {} };
/** When a copy was last made, and what went wrong with the last one. */
export const copied = (root: string) => {
  const { at, wrong } = had(root);
  return { at, wrong };
};
export async function copy(
  root: string,
  files: string[],
  whole: (db: string) => { file: string; done: () => void },
) {
  const was = had(root),
    now: Copies = { ...was, files: {} };
  try {
    for (const path of files) {
      const at = join(root, path);
      if (!existsSync(at)) continue;
      const s = statSync(at),
        stamp = `${s.size} ${Math.floor(s.mtimeMs)}`;
      if (was.files[path]?.stamp === stamp) {
        now.files[path] = was.files[path];
        continue;
      }
      // a database is sent as it is between two changes
      const one = path.endsWith(".db") ? whole(at) : { file: at, done() {} };
      try {
        const size = statSync(one.file).size;
        now.files[path] = { path, size, stamp, sha256: await put(one.file) };
      } finally {
        one.done();
      }
    }
    const { backups } = await ask("v1/storage/backups"),
      last = backups.find((b: any) => b.device === mine()!.device),
      all = Object.values(now.files).map(({ stamp: _, ...f }) => f),
      list: List = {
        v: 1,
        raea: 2,
        name: hostname(),
        made_at: Date.now(),
        files: all,
        ...(last && {
          before: last.manifest === was.list ? (await listed(last.manifest)).before : last.manifest,
        }),
      },
      at = join(root, ".raea-copies.list");
    writeFileSync(at, JSON.stringify(list));
    const sha256 = await put(at);
    rmSync(at);
    await ask("v1/storage/backups", {
      sha256,
      files: all.length,
      bytes: all.reduce((n, f) => n + f.size, 0),
      name: hostname(),
    });
    // only what nothing else can be pointing at: databases as they were, and the list before this one
    const kept = new Set(all.map((f) => f.sha256)),
      gone = Object.values(was.files).filter((f) => f.path.endsWith(".db"));
    for (const sha of [...gone.map((f) => f.sha256), was.list])
      if (sha && sha !== sha256 && !kept.has(sha))
        await ask(`v1/storage/blobs/${sha}`, {}, "DELETE").catch(() => {});
    Object.assign(now, { at: Date.now(), wrong: undefined, list: sha256 });
  } catch (e: any) {
    // what did go isn't sent again
    Object.assign(now, { wrong: e.message, files: { ...was.files, ...now.files } });
  }
  writeFileSync(copies(root), JSON.stringify(now));
}
async function stored(sha256: string) {
  const { url } = await ask(`v1/storage/blobs/${sha256}`),
    r = await fetch(url);
  if (!r.ok) throw new Error("a file of the copy can't be had right now: try again");
  return r;
}
const listed = async (sha: string) => (await (await stored(sha)).json()) as List;
/** The copies there are, this computer's and others', that raea 2 made. */
export async function computers() {
  const { backups } = await ask("v1/storage/backups"),
    all = await Promise.all(
      backups.map(async (b: any) => ({
        ...b,
        is: await listed(b.manifest).catch(() => undefined),
      })),
    );
  return all
    .filter((b) => b.is?.raea === 2)
    .map((b) => ({
      list: b.manifest as string,
      name: b.name as string,
      at: b.at as number,
      bytes: b.bytes as number,
    }));
}
/** Brings back whatever isn't here any more. What is here stays as it is. */
export async function restore(root: string, list: string) {
  let n = 0;
  for (const f of (await listed(list)).files) {
    const at = join(root, f.path);
    // a list is only ever ours, but a path that leads out of the folder isn't one
    if (!at.startsWith(join(root, "/")) || existsSync(at)) continue;
    const part = `${at}.part`,
      hash = createHash("sha256"),
      r = await stored(f.sha256);
    mkdirSync(dirname(at), { recursive: true });
    const to = Bun.file(part).writer();
    for await (const b of r.body as unknown as AsyncIterable<Uint8Array>) {
      hash.update(b);
      to.write(b);
      await to.flush();
    }
    await to.end();
    if (hash.digest("hex") !== f.sha256) {
      rmSync(part);
      throw new Error(`${f.path} arrived damaged: try again`);
    }
    renameSync(part, at);
    n++;
  }
  return n;
}
