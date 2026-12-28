import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { choices, due, matcher, ran, read, say } from "../../sdk/ads.ts";
import { goalOf, judge } from "../../sdk/edit/learned.ts";

const space = mkdtempSync(join(tmpdir(), "raea-ads-")),
  put = (ads) => writeFileSync(join(space, "space.md"), `---\nads: [${ads}]\n---\n`);
let wrong = "";
const asked = [],
  buy = (n, type = "purchase") => ({ action_type: type, value: `${n}` }),
  row = (id, name, spend, more = {}) => ({ ad_id: id, ad_name: name, spend, ...more }),
  meta = {
    act_1: [
      row("1", "acorn_lunch_host_v1 | broad", "100", {
        impressions: "1000",
        inline_link_clicks: "20",
        actions: [buy(3), buy(3, "omni_purchase"), buy(2, "lead"), buy(400, "video_view")],
        action_values: [buy(90.5, "omni_purchase")],
      }),
      row("2", "Acorn-Lunch-Host-V1.mp4 - Copy", "50"),
    ],
    more: [row("3", "Spring sale", "70"), row("4", "Autumn", "9")],
  },
  others = Bun.serve({
    port: 0,
    async fetch(req) {
      const at = new URL(req.url).pathname.split("/").at(-1);
      if (at === "connected_accounts")
        return Response.json({
          items: ["metaads", "tiktok_ads"].map((slug) => ({
            id: slug,
            user_id: "mine",
            status: "ACTIVE",
            created_at: "1",
            toolkit: { slug },
          })),
        });
      const { arguments: a } = await req.json();
      asked.push([at, a]);
      if (wrong) return Response.json({ successful: false, error: wrong });
      const data = {
        METAADS_GET_AD_ACCOUNTS: () => ({
          data: [
            { id: "act_1", name: "Acorn", currency: "USD" },
            { id: "act_2", name: "Somebody else", currency: "EUR" },
          ],
        }),
        METAADS_GET_INSIGHTS: () =>
          a.object_id !== "act_1"
            ? { data: [] }
            : a.after
              ? { data: meta.more, paging: { cursors: { after: "z" } } }
              : { data: meta.act_1, paging: { cursors: { after: "n" }, next: "https://x" } },
        TIKTOK_ADS_GET_ADVERTISER_ACCOUNTS: () => ({
          list: [{ advertiser_id: "77", name: "Acorn TikTok", currency: "USD" }],
        }),
        TIKTOK_ADS_GET_REPORT_INTEGRATED: () => ({
          rows: [
            {
              dimensions: { ad_id: "9" },
              metrics: {
                ad_name: "acorn_lunch_host_v1",
                spend: "40.00",
                impressions: "800",
                complete_payment: "2",
                total_purchase: "0",
                video_watched_2s: "300",
              },
            },
          ],
          has_more: false,
        }),
      }[at]();
      return Response.json({ successful: true, data });
    },
  }),
  was = { ...process.env };
beforeAll(() => {
  Object.assign(process.env, {
    RAEA_OUTSIDE: `http://localhost:${others.port}`,
    COMPOSIO_API_KEY: "test",
  });
  mkdirSync(space, { recursive: true });
});
afterAll(() => {
  for (const k of ["RAEA_OUTSIDE", "COMPOSIO_API_KEY"])
    if (was[k] === undefined) delete process.env[k];
    else process.env[k] = was[k];
  others.stop(true);
  rmSync(space, { recursive: true, force: true });
});
const made = new Map([
  ["lunch/1-acorn_lunch_host_v1_9x16.mp4", { opening: "host", size: "9:16" }],
  ["lunch/2-acorn_lunch_host_v1_1x1.mp4", { opening: "host", size: "1:1" }],
  ["lunch/3-acorn_lunch_sign_v1.mp4", { opening: "sign" }],
  ["trail/acorn_trail_sign_v1.mp4", { opening: "sign" }],
  ["trail/Sign.mp4", { opening: "sign", who: "nobody" }],
  ["lunch/Sign.mp4", { opening: "sign", who: "host" }],
]);

test("an ad is the one video its name says, and never a guess", () => {
  const find = matcher(
    [...made].map(([video, { size: _, ...f }]) => ({
      video,
      id: `${video.split("/")[0]}${JSON.stringify(f)}`,
    })),
  );
  expect(find("ACORN-lunch-sign-V1 | broad")).toBe("lunch/3-acorn_lunch_sign_v1.mp4");
  expect(find("acorn_lunch_host_v1_9x16")).toStartWith("lunch/1-");
  expect(find("acorn_lunch_host_v1.mp4 - Copy")).toStartWith("lunch/");
  for (const no of [
    "acorn_lunch_sign_v1 vs acorn_trail_sign_v1",
    "Sign", // two are called that
    "Our Sign ad",
    "acorn_lunch_sign_v12",
    "Spring sale",
    "",
  ])
    expect(find(no)).toBeUndefined();
});

test("only the account somebody picked is read, all of it, and its ads are added up by video", async () => {
  expect(due(space)).toBe(false);
  expect((await choices()).map((a) => a.id)).toEqual([
    "metaads/act_1",
    "metaads/act_2",
    "tiktok_ads/77",
  ]);
  put("metaads/act_1");
  expect(due(space)).toBe(true);
  asked.length = 0;
  await read(space);
  const reads = asked.filter(([t]) => t === "METAADS_GET_INSIGHTS").map(([, a]) => a);
  expect(reads.map((a) => [a.object_id, a.level, a.after])).toEqual([
    ["act_1", "ad", undefined],
    ["act_1", "ad", "n"],
  ]);
  expect(due(space)).toBe(false);
  const { ads, results } = ran(space, made);
  expect(ads).toMatchObject({ accounts: [{ name: "Acorn" }], error: undefined });
  expect(ads.others.map((o) => o.name)).toEqual(["Spring sale", "Autumn"]);
  // one purchase under two names is one, and an ad that sold nothing has 0, where the account counts sales at all
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({ runs: 2, spend: 150, sales: 3, value: 90.5, signups: 2 });
  expect(results[0].installs).toBeUndefined();
  expect(results[0].factors).toEqual({});
});

test("a person's word on which video an ad is stands, and stays when it's read again", async () => {
  say(space, "3", "lunch/3-acorn_lunch_sign_v1.mp4");
  say(space, "4");
  await read(space);
  const { ads, results } = ran(space, made);
  expect(ads.others).toEqual([]);
  expect(results.map((r) => [r.name, r.spend])).toContainEqual(["acorn_lunch_sign_v1", 70]);
  expect(() => say(space, "99", "x")).toThrow("no ad 99");
});

test("two networks are told apart, and two currencies aren't added up", async () => {
  put("metaads/act_1, tiktok_ads/77");
  await read(space);
  const tiktok = ran(space, made).results.find((r) => r.factors.network === "TikTok");
  expect(tiktok).toMatchObject({ spend: 40, sales: 2, held: 300, runs: 1 });
  expect(tiktok.installs).toBeUndefined();
  put("metaads/act_1, metaads/act_2");
  await read(space);
  const { ads, results } = ran(space, made);
  expect(ads.error).toContain("USD and EUR");
  // what's left is never an account's that isn't picked any more
  expect(results).toEqual([]);
});

test("a read that fails keeps the last one, says why, and waits a day", async () => {
  put("metaads/act_1");
  await read(space);
  const before = ran(space, made).results;
  wrong = "Error validating access token: session has expired";
  await read(space);
  wrong = "";
  const now = ran(space, made);
  expect(now.results).toEqual(before);
  expect(now.ads.error).toBe(
    "Meta Ads isn't connected: somebody who runs the workspace connects it in Settings",
  );
  expect(due(space)).toBe(false);
  expect(readFileSync(join(space, "ads.json"), "utf8")).not.toContain("token");
  put("");
  expect(due(space)).toBe(true);
  await read(space);
  expect(ran(space, made)).toMatchObject({ ads: { others: [] }, results: [] });
});

test("a dollar spent proves nothing, and thousands with nothing sold do", () => {
  const goal = goalOf("cost per purchase 30"),
    at = (spend) =>
      judge(
        [1, 2, 3].map((n) => ({ name: `${n}`, factors: { opening: "x" }, spend, sales: 0 })),
        goal,
      )({ opening: "x" });
  expect(at(1).call).toBe("early");
  expect(at(1).at).toBeWithin(28, 32);
  expect(at(3000).call).toBe("not");
  expect(goalOf("cost per purchase 30", "EUR").say(30)).toBe("€30");
});
