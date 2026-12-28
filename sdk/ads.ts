// How a space's videos did as ads: read once a day from the ad accounts somebody picked for it, `ads: [metaads/act_1]` in
// its space.md, into its ads.json. An agency's sign-in sees every client's accounts, so whose is whose is never guessed.
// An ad is the video its name says, as the file was named, or the one a person said. One that fits two, or none, counts for
// nothing.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Factors } from "./edit/cut.ts";
import { COUNTS, type Counts, type Result } from "./edit/learned.ts";
import { page, Refused } from "./edit/project.ts";
import { app as ask } from "./outside.ts";

export type Ad = { id: string; on: string; name: string; counts: Counts };
/** An ad account, by its network and what it's called there. */
export type Account = { id: string; name: string; currency: string };
type Kept = {
  /** the ones it was last asked to read */
  asked: string[];
  accounts: Account[];
  ads: Ad[];
  /** which video an ad is, where a person said so: "" is none of them */
  said: Record<string, string>;
  read?: number;
  tried?: number;
  error?: string;
};

const DAY = 864e5,
  PAGES = 200,
  num = (v: unknown) =>
    v === undefined || v === null || v === "" || !Number.isFinite(+v) ? 0 : +v,
  counted = (all: Counts) =>
    Object.fromEntries(Object.entries(all).filter(([, n]) => n !== undefined)) as Counts,
  run = (app: string, tool: string, args: object) => ask(`run/${tool}`, { app, args }),
  /** a list, however far in the answer has it */
  list = (x: any, key: string): any[] =>
    Array.isArray(x?.[key]) ? x[key] : x?.data ? list(x.data, key) : [];

type Said = { action_type: string; value: string }[] | undefined;
const of = (l: Said, type?: string) => l?.find((a) => a.action_type === type)?.value;
/** Meta says one purchase under several names, the widest first: one name goes for a whole account, never a sum of them. */
const NAMES = {
  sales: ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"],
  signups: [
    "omni_complete_registration",
    "complete_registration",
    "offsite_conversion.fb_pixel_complete_registration",
    "lead",
    "offsite_conversion.fb_pixel_lead",
  ],
  installs: ["omni_app_install", "mobile_app_install", "app_install"],
};
function metas(rows: any[]): Ad[] {
  const name = (l: string[]) => l.find((t) => rows.some((r) => of(r.actions, t) !== undefined)),
    [sales, signups, installs] = [NAMES.sales, NAMES.signups, NAMES.installs].map(name),
    // it leaves out what there was none of. Where the account counts a thing at all, none is an answer
    none = (type: string | undefined, l: Said) => (type ? num(of(l, type)) : undefined);
  return rows.map((r) => ({
    id: `${r.ad_id}`,
    on: "Meta",
    name: `${r.ad_name ?? ""}`,
    counts: counted({
      spend: num(r.spend),
      seen: num(r.impressions),
      clicks: num(r.inline_link_clicks),
      held: num(of(r.actions, "video_view")),
      ended: num(of(r.video_p100_watched_actions, "video_view")),
      sales: none(sales, r.actions),
      value: none(sales, r.action_values),
      signups: none(signups, r.actions),
      installs: none(installs, r.actions),
    }),
  }));
}
/** What each count is called at TikTok, on a website and then in an app. */
const TIKTOK = {
  spend: ["spend"],
  seen: ["impressions"],
  clicks: ["clicks"],
  held: ["video_watched_2s"],
  ended: ["video_views_p100"],
  sales: ["complete_payment", "total_purchase"],
  // called a rate, and it's the money
  value: ["total_complete_payment_rate", "total_purchase_value"],
  signups: ["user_registration", "total_registration"],
  installs: ["real_time_app_install"],
};
function tiktoks(rows: any[]): Ad[] {
  const all = Object.entries(TIKTOK).map(([k, l]) => [
      k,
      rows.map(({ metrics: m }) => l.reduce((n, f) => n + num(m[f]), 0)),
    ]) as [keyof typeof TIKTOK, number[]][],
    // it says 0 for what isn't counted, so what nobody ever did isn't
    has = all.filter(
      ([k, l]) => !["sales", "value", "signups", "installs"].includes(k) || l.some(Boolean),
    );
  return rows.map((r, i) => ({
    id: `${r.dimensions.ad_id}`,
    on: "TikTok",
    name: `${r.metrics.ad_name ?? ""}`,
    counts: Object.fromEntries(has.map(([k, l]) => [k, l[i]])),
  }));
}

export const NETWORKS: Record<
  string,
  { name: string; accounts: () => Promise<Account[]>; ads: (account: string) => Promise<Ad[]> }
> = {
  metaads: {
    name: "Meta Ads",
    accounts: async () =>
      list(
        await run("metaads", "METAADS_GET_AD_ACCOUNTS", { limit: 200, fields: "id,name,currency" }),
        "data",
      ).map((a) => ({
        id: `metaads/${a.id}`,
        name: a.name || a.id,
        currency: a.currency || "USD",
      })),
    async ads(account) {
      const day = (t: number) => new Date(t).toISOString().slice(0, 10),
        rows: any[] = [];
      for (let after: string | undefined, n = 0; n < PAGES; n++) {
        const is = await run("metaads", "METAADS_GET_INSIGHTS", {
            object_id: account,
            level: "ad",
            fields:
              "ad_id,ad_name,spend,impressions,inline_link_clicks,actions,action_values,video_p100_watched_actions",
            // it keeps 37 months
            time_range: { since: day(Date.now() - 1095 * DAY), until: day(Date.now()) },
            limit: 100,
            ...(after && { after }),
          }),
          paging = is.paging ?? is.data?.paging,
          next = paging?.next && paging.cursors?.after;
        rows.push(...list(is, "data"));
        if (!next || next === after) return metas(rows);
        after = next;
      }
      throw new Error("there are more ads in it than raea can read");
    },
  },
  tiktok_ads: {
    name: "TikTok Ads",
    async accounts() {
      const is = await run("tiktok_ads", "TIKTOK_ADS_GET_ADVERTISER_ACCOUNTS", {});
      return list(is, "list").map((a) => ({
        id: `tiktok_ads/${a.advertiser_id}`,
        name: a.name || a.advertiser_name || a.advertiser_id,
        currency: a.currency || "USD",
      }));
    },
    async ads(account) {
      const rows: any[] = [];
      for (let at = 1; at <= PAGES; at++) {
        const is = await run("tiktok_ads", "TIKTOK_ADS_GET_REPORT_INTEGRATED", {
          advertiser_id: account,
          report_type: "BASIC",
          data_level: "AUCTION_AD",
          dimensions: ["ad_id"],
          metrics: ["ad_name", ...Object.values(TIKTOK).flat()],
          query_lifetime: true,
          page: at,
          page_size: 1000,
        });
        rows.push(...list(is, "rows"));
        if (!(is.has_more ?? is.data?.has_more)) return tiktoks(rows);
      }
      throw new Error("there are more ads in it than raea can read");
    },
  },
};
const plainly = (app: string, e: any) =>
  /isn't connected|expired|revoked|access token/i.test(e.message)
    ? `${NETWORKS[app].name} isn't connected: somebody who runs the workspace connects it in Settings`
    : `${NETWORKS[app].name} said no: ${e.message}`.slice(0, 300);

const kept = (space: string): Kept => {
    const file = join(space, "ads.json");
    return {
      asked: [],
      accounts: [],
      ads: [],
      said: {},
      ...(existsSync(file) && JSON.parse(readFileSync(file, "utf8"))),
    };
  },
  /** Keeps what changed. It's read again first, since a person may say which video an ad is while an account is read. */
  keep = (space: string, now: (k: Kept) => Partial<Kept>) => {
    const was = kept(space),
      to = join(space, "ads.json");
    writeFileSync(`${to}.new`, JSON.stringify({ ...was, ...now(was) }, null, 1));
    renameSync(`${to}.new`, to);
  },
  picked = (space: string) => page(join(space, "space.md")).lists.ads ?? [];

/** Whether it's time to read a space's ad accounts: a day after the last time, or once others are picked. */
export function due(space: string) {
  const ids = picked(space),
    { asked, tried = 0 } = kept(space);
  return ids.join() !== asked.join() || (!!ids.length && tried < Date.now() - DAY);
}
/** Reads them. When that fails, what was read last stays, with what went wrong. */
export async function read(space: string) {
  const ids = picked(space);
  let error: string | undefined;
  const accounts: Account[] = [],
    ads: Ad[] = [];
  for (const id of ids) {
    const [app, account] = id.split("/");
    if (!Object.hasOwn(NETWORKS, app) || !account) {
      error = `there's no ad account ${id}`;
      break;
    }
    try {
      const is = (await NETWORKS[app].accounts()).find((a) => a.id === id);
      if (!is) throw new Error(`the account that's connected can't see ${account}`);
      accounts.push(is);
      ads.push(...(await NETWORKS[app].ads(account)));
    } catch (e: any) {
      error = plainly(app, e);
      break;
    }
  }
  const money = new Set(accounts.map((a) => a.currency));
  if (!error && money.size > 1)
    error = `they count in ${[...money].join(" and ")}, which can't be added up: pick accounts with one currency`;
  // picked again while this was reading
  if (picked(space).join() !== ids.join()) return;
  const now = Date.now();
  keep(space, (k) =>
    error
      ? {
          asked: ids,
          tried: now,
          error,
          // what was read stays, but never another account's
          ads: k.accounts.some((a) => !ids.includes(a.id)) ? [] : k.ads,
          accounts: k.accounts.filter((a) => ids.includes(a.id)),
        }
      : { asked: ids, accounts, ads, read: now, tried: now, error: undefined },
  );
}
/** A person says which video an ad is, as PROJECT/FILE, or that it's none of them. */
export function say(space: string, ad: string, video: string | undefined) {
  if (!kept(space).ads.some((a) => a.id === ad)) throw new Refused(`there's no ad ${ad}`);
  keep(space, (k) => ({ said: { ...k.said, [ad]: video ?? "" } }));
}
/** The ad accounts that can be picked: what each sign-in sees. */
export async function choices() {
  const on = new Set((await ask<{ app: string }[]>("accounts")).map((a) => a.app));
  return (
    await Promise.all(
      Object.entries(NETWORKS)
        .filter(([app]) => on.has(app))
        .map(([app, n]) =>
          n.accounts().catch((e) => {
            throw new Refused(plainly(app, e));
          }),
        ),
    )
  ).flat();
}

const plain = (s: string) =>
    s
      .toLowerCase()
      .replace(/\.(mp4|mov|webm|m4v|jpe?g|png)\b/g, " ")
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(" ") ?? "",
  SIZE = / (\d{1,2}x\d{1,2}|\d{3,4}x\d{3,4})$/;
/** Which video an ad is, by its name: the longest name of a video's in it. A name under three words is only that video's
 *  when it's all the ad is called. */
export function matcher(videos: { video: string; id: string }[]) {
  const known = new Map<string, { video: string; id: string }[]>();
  for (const v of videos) {
    // a number in front of a file only keeps it in order, and an ad may not say which size it ran
    const whole = plain(basename(v.video).replace(/^\d+-/, ""));
    for (const n of new Set([whole, whole.replace(SIZE, "")]))
      if (n) known.set(n, [...(known.get(n) ?? []), v]);
  }
  const names = [...known.keys()].sort((a, b) => b.length - a.length);
  return (ad: string) => {
    const a = plain(ad),
      hits = names.filter(
        (n) => a === n || (n.split(" ").length > 2 && ` ${a} `.includes(` ${n} `)),
      );
    // two named in one ad: neither is meant for sure, unless one name is just the longer way to say the other
    if (!hits.length || hits.some((n) => !` ${hits[0]} `.includes(` ${n} `))) return;
    const l = known.get(hits[0])!;
    // several files may be one video made again, or its sizes
    return new Set(l.map((v) => v.id)).size === 1 ? l.at(-1)!.video : undefined;
  };
}
export type Ads = {
  accounts: Account[];
  read?: number;
  error?: string;
  /** the ones that aren't a video made here, as far as anybody knows, the most spent first */
  others: { id: string; on: string; name: string; spend: number }[];
};
/** What a space's ads say of its videos. One video in five ads is one thing that was tried, so they're added up. */
export function ran(space: string, made: Map<string, Factors>): { ads: Ads; results: Result[] } {
  const { accounts, read, error, ads, said } = kept(space),
    videos = [...made].map(([video, { size: _, ...f }]) => ({
      video,
      id: `${video.split("/")[0]} ${JSON.stringify(Object.entries(f).sort())}`,
    })),
    find = matcher(videos),
    two = new Set(ads.map((a) => a.on)).size > 1,
    all = new Map<string, Result>(),
    others: Ads["others"] = [];
  for (const { id, on, name, counts } of ads) {
    const video = said[id] ?? find(name);
    if (!video || !made.has(video)) {
      if (said[id] !== "") others.push({ id, on, name, spend: counts.spend ?? 0 });
      continue;
    }
    const key = `${on} ${videos.find((v) => v.video === video)!.id}`,
      r = all.get(key) ?? {
        name: basename(video).replace(/^\d+-|\.\w+$/g, ""),
        video,
        factors: two ? { network: on } : {},
        runs: 0,
      };
    r.runs = (r.runs ?? 0) + 1;
    for (const c of COUNTS) if (counts[c] !== undefined) r[c] = (r[c] ?? 0) + counts[c];
    all.set(key, r);
  }
  return {
    ads: { accounts, read, error, others: others.sort((a, b) => b.spend - a.spend) },
    results: [...all.values()],
  };
}
