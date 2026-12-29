// Pictures, film, voices, music and sounds that a model makes: raea generate. made.app has the models, behind a key that's
// raea's own, so a workspace has nothing to connect: what it used is a line in its spent.csv, at the price made.app asked.
// Each is priced before it's made, and never costs more than that.
import { existsSync, lstatSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, real, resolve, sep } from "./path.ts";
import { Spent } from "./budget.ts";
import { Refused } from "./edit/project.ts";
import { ffmpeg } from "./ffmpeg.ts";
import { ledger, purse } from "./identity.ts";
import { has, outside } from "./outside.ts";

export type Wanted = {
  model?: string;
  prompt?: string;
  out?: string;
  /** pictures, film or sound it goes by, in order */
  with?: string[];
  seconds?: number;
  shape?: string;
  size?: string;
  set?: Record<string, unknown>;
  /** only what it would cost */
  price?: boolean;
};
/** The most one may cost, and what a project may spend before somebody says whether to go on, in dollars. */
const ONE = 5,
  EACH = 15,
  /** the longest one is waited for */
  LONGEST = 15 * 60e3,
  KINDS: Record<string, string> = {
    ".png": "image",
    ".jpg": "image",
    ".webp": "image",
    ".mp4": "video",
    ".mp3": "audio",
    ".wav": "audio",
  },
  /** how each kind of file begins */
  MADE: [kind: string, begins: RegExp][] = [
    [".jpg", /^\xff\xd8/],
    [".png", /^\x89/],
    [".wav", /^RIFF[^]{4}WA/],
    [".webp", /^RIFF/],
  ],
  dollars = (n: number) => `$${n.toFixed(2)}`;

const ask = async (path: string, body?: object, method = body ? "POST" : "GET") => {
  const r = await outside(`made/${path}`, {
      method,
      ...(body && {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    }),
    is: any = await r.json().catch(() => ({}));
  if (r.ok) return is;
  // it's raea's account that's empty, which nobody who works here can do anything about
  if (r.status === 402) throw new Refused("nothing can be generated just now: do without, or ask");
  throw new Refused(`${is.error?.message ?? is.error ?? is.message ?? r.status}`);
};
/** A file of the project's own, and nowhere else, whatever a link in it points at. */
export const own = (dir: string, f: string) => {
  const at = resolve(dir, f),
    folder = dirname(at),
    inside = (x: string) => x.startsWith(real(dir) + sep),
    link = lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink();
  // where it is and where it leads, both: a link outside that comes back in isn't the project's, and one that leads to
  // nothing yet would have what's written land there
  if (
    !existsSync(folder) ||
    !inside(join(real(folder), basename(at))) ||
    (existsSync(at) ? !inside(real(at)) : link)
  )
    throw new Refused(`${f} isn't in this project`);
  return at;
};
/** Hands a file over for a model to go by. */
async function hand(at: string) {
  const file = Bun.file(at),
    { media, upload } = await ask("v1/media", { content_type: file.type, filename: basename(at) }),
    r = await fetch(upload.url, { method: "PUT", headers: upload.headers, body: file });
  if (!r.ok) throw new Refused(`${basename(at)} couldn't be handed over: ${r.status}`);
  await ask(`v1/media/${media.id}/confirm`, {});
  return media.id as string;
}
/** Which of the parts a model has for what it goes by this is: said by whoever asks, or the first that's for its kind. */
function role(m: any, f: string): [role: string, file: string] {
  const said = /^(\w+)=(.+)$/.exec(f);
  if (said) return [said[1], said[2]];
  const kind = Bun.file(f).type.split("/")[0],
    has = [...new Set([...(m.requiredMedia ?? []), ...Object.keys(m.mediaRoles ?? {})])],
    is = has.find((r) => r.includes(kind));
  if (!is)
    throw new Refused(`${m.id} doesn't go by ${kind}: it takes ${has.join(", ") || "nothing"}`);
  return [is, f];
}
/** What was made, as the kind of file that was asked for: a model may give another. */
async function put(out: string, bytes: Uint8Array) {
  const head = Buffer.from(bytes.subarray(0, 12)).toString("latin1"),
    is = MADE.find(([, begins]) => begins.test(head))?.[0];
  if (!is || is === extname(out).toLowerCase()) return void writeFileSync(out, bytes);
  await ffmpeg(["-i", "-", out], bytes).catch(() => {
    throw new Refused(`it was made, and couldn't be turned into ${basename(out)}`);
  });
}
/** What there is to make things with, by kind or by a word in its name. */
async function models(like: string) {
  const { models } = await ask("v1/models");
  return models
    .filter((m: any) => `${m.kind} ${m.id} ${m.name}`.toLowerCase().includes(like.toLowerCase()))
    .map((m: any) => ({
      model: m.id,
      makes: m.kind,
      price: m.pricing?.display,
      shapes: m.aspectRatios,
      seconds: m.durations?.length ? `${m.durations[0]} to ${m.durations.at(-1)}` : undefined,
      needs: m.requiredMedia,
      set: m.allowedParams,
    }));
}
/** Makes one, for a project in a workspace, and says what it cost. `asked` is how often somebody has let it go on. */
export async function generate(dir: string, w: Wanted, asked = 0) {
  if (!has("made")) throw new Refused("nothing can be generated here: there's no MADE_API_KEY");
  if (!w.prompt) return models(w.model ?? "");
  if (!w.model || !w.out)
    throw new Refused(
      'raea generate MODEL "what to make" OUT.png: raea generate image has the models',
    );
  const kind = KINDS[extname(w.out).toLowerCase()],
    out = own(dir, w.out);
  if (!kind) throw new Refused(`${w.out} should end in ${Object.keys(KINDS).join(", ")}`);
  if (existsSync(out)) throw new Refused(`there's a ${w.out} already: give it another name`);
  const model = (await ask("v1/models")).models.find((m: any) => m.id === w.model);
  if (!model || model.kind !== kind)
    throw new Refused(
      `there's no ${w.model} that makes ${w.out}: raea generate ${kind} has the models`,
    );
  const files = (w.with ?? []).map((f) => {
    const [as, name] = role(model, f),
      at = own(dir, name);
    if (!existsSync(at)) throw new Refused(`there's no ${name}`);
    return { as, at };
  });
  const space = dirname(dir),
    root = dirname(space),
    whose = `${basename(space)}/${basename(dir)}`,
    money = purse(root, whose),
    may = EACH * (1 + asked);
  money.check();
  const body = {
      model: w.model,
      prompt: w.prompt,
      kind,
      aspect_ratio: w.shape,
      duration: w.seconds,
      resolution: w.size,
      ...(files.length && {
        medias: await Promise.all(
          files.map(async ({ as, at }) => ({ role: as, value: await hand(at) })),
        ),
      }),
      ...(w.set && Object.keys(w.set).length && { params: w.set }),
    },
    cents = +(await ask("v1/cost", body)).cost?.customerCostCents;
  if (!Number.isFinite(cents)) throw new Refused("it has no price, so it isn't made");
  const usd = cents / 100;
  if (w.price) return { price: dollars(usd) };
  if (usd > ONE)
    throw new Refused(
      `that's ${dollars(usd)}, and one may cost ${dollars(ONE)}: make it shorter or smaller`,
    );
  const had = ledger(root)
    .filter((l) => l.whose === whose && l.what.startsWith("generate "))
    .reduce((n, l) => n + l.usd, 0);
  if (had + usd > may)
    throw new Spent(
      `It has generated ${dollars(had)} worth for this, and the next one would go past ${dollars(may)}. Answer to let it go on, and say if it should do less.`,
      true,
    );
  const started = await ask("v1/generations", {
    ...body,
    max_cost_cents: cents,
    // asked again after an answer that got lost, it's the same one
    request_id: crypto.randomUUID(),
  });
  let job = started.job ?? started;
  const cost = +(job.costCents ?? cents) / 100,
    paid = `generate ${w.model}`;
  // written down as soon as it's asked for, so one that nobody waits for to the end is paid for all the same
  money.pay(paid, cost);
  for (const since = Date.now(); !/^(succeeded|failed|cancell?ed)$/.test(job.status); ) {
    if (Date.now() - since > LONGEST) {
      await ask(`v1/generations/${job.id}/cancel`, {});
      money.back(paid, cost);
      throw new Refused("it took too long, and was stopped");
    }
    await new Promise((f) => setTimeout(f, 2000));
    const is = await ask(`v1/generations/${encodeURIComponent(job.id)}`);
    job = is.job ?? is;
  }
  const url = job.result?.assets?.[0]?.url;
  if (job.status !== "succeeded" || !url) {
    // what wasn't made isn't paid for
    money.back(paid, cost);
    throw new Refused(`it couldn't be made: ${job.error?.message ?? job.error ?? job.status}`);
  }
  const r = await fetch(url, { signal: AbortSignal.timeout(180e3) });
  if (!r.ok) throw new Refused(`it was made, and couldn't be fetched: ${r.status}`);
  await put(out, new Uint8Array(await r.arrayBuffer()));
  return { file: w.out, cost: dollars(cost), project: `${dollars(had + cost)} of ${dollars(may)}` };
}
