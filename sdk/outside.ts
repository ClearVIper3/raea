// What raea asks of others: what's said in footage, lookups, mail, and the apps a workspace is connected to. The keys are
// the door's. A workspace asks it by a socket of its own, so nothing that runs in there can read a key, or use an
// account that's another workspace's. With no door, on a computer of your own, it's the same with the keys that are there.
const TO = {
  /** hears what's said */
  groq: ["GROQ_API_KEY", "https://api.groq.com/openai/v1"],
  /** looks brands, posts and ads up */
  monid: ["MONID_API_KEY", "https://api.monid.ai/v1"],
  mail: ["RESEND_API_KEY", "https://api.resend.com"],
  /** Composio, which holds the sign-ins of every connected account */
  apps: ["COMPOSIO_API_KEY", "https://backend.composio.dev/api/v3.1"],
} as const;
export type Kind = keyof typeof TO;
export const KINDS = Object.keys(TO) as Kind[],
  /** what the keys are called */
  SECRET = Object.values(TO).map(([key]) => key);

/** Which of them there are here. */
export const has = (kind: Kind) =>
  process.env.RAEA_DOOR
    ? (process.env.RAEA_HAS ?? "").split(",").includes(kind)
    : !!process.env[TO[kind][0]];
let own: ReturnType<typeof gate>;
/** Asks one of them something: `outside("groq/models")`. */
export const outside = (path: string, init: RequestInit = {}): Promise<Response> =>
  process.env.RAEA_DOOR
    ? fetch(`http://door/${path}`, { ...init, unix: process.env.RAEA_DOOR } as RequestInit)
    : (own ??= gate(process.env.RAEA_WORKSPACE ?? "mine"))(
        new Request(`http://door/${path}`, init),
      );

/** The most mail a workspace sends in a day. One that has more to say than that has something wrong with it. */
const MAIL = 300;
const no = (error: string, status = 400) => Response.json({ error }, { status });
/** What answers one workspace. */
export function gate(workspace: string) {
  const user = `${process.env.COMPOSIO_PREFIX ?? ""}${workspace}`,
    at = (kind: Kind) =>
      process.env.RAEA_OUTSIDE ? `${process.env.RAEA_OUTSIDE}/${kind}` : TO[kind][1];
  let day = "",
    sent = 0;
  const apps = async (path: string, method = "GET", body?: object) => {
    const r = await fetch(`${at("apps")}/${path}`, {
      method,
      headers: { "x-api-key": process.env.COMPOSIO_API_KEY!, "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(180e3),
    });
    const is: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(is.error?.message ?? is.message ?? `${r.status}`);
    return is;
  };
  const accounts = async (): Promise<{ id: string; app: string; since: string }[]> =>
    (
      await apps(
        `connected_accounts?limit=100&statuses=ACTIVE&user_ids=${encodeURIComponent(user)}`,
      )
    ).items
      // it's asked for only this workspace's, and held to it here
      .filter((a: any) => a.user_id === user && a.status === "ACTIVE")
      .map((a: any) => ({ id: a.id, app: a.toolkit.slug, since: a.created_at }))
      .sort((a: any, b: any) => (a.since < b.since ? 1 : -1));
  const account = async (app: string) => {
    const is = (await accounts()).find((a) => a.app === app);
    if (!is) throw new Error(`${app} isn't connected`);
    return is.id;
  };
  const asked: Record<string, (body: any, rest: string[]) => Promise<unknown>> = {
    accounts,
    /** Where somebody signs in to an app, to connect it. */
    connect: async ({ app, back }) => {
      const { session_id } = await apps("tool_router/session", "POST", {
        user_id: user,
        toolkits: { enable: [app] },
        manage_connections: { enable: false },
        workbench: { enable: false },
      });
      return {
        link: (
          await apps(`tool_router/session/${session_id}/link`, "POST", {
            toolkit: app,
            callback_url: back,
          })
        ).redirect_url,
      };
    },
    forget: async ({ app }) =>
      apps(`connected_accounts/${encodeURIComponent(await account(app))}`, "DELETE"),
    /** Does one of an app's own things: GOOGLEDRIVE_FIND_FILE. */
    run: async ({ app, args }, [tool]) => {
      const is = await apps(`tools/execute/${encodeURIComponent(tool)}`, "POST", {
        user_id: user,
        connected_account_id: await account(app),
        arguments: args,
      });
      if (is.successful === false) throw new Error(is.error ?? "it didn't work");
      return is.data ?? {};
    },
    /** Part of a file, as the account that's connected may read it: where that part can be had for a while. */
    part: async ({ app, url, from, to }) => {
      const is = await apps("tools/execute/proxy", "POST", {
        connected_account_id: await account(app),
        method: "GET",
        endpoint: url,
        parameters: [{ name: "Range", value: `bytes=${from}-${to - 1}`, type: "header" }],
      });
      if (!is.binary_data?.url)
        throw new Error(is.data?.error?.message ?? `it answered ${is.status}`);
      return { url: is.binary_data.url };
    },
  };
  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url),
      [, kind, ...rest] = url.pathname.split("/") as [string, Kind, ...string[]];
    if (!Object.hasOwn(TO, kind)) return no("there's nothing like that", 404);
    const key = process.env[TO[kind][0]];
    if (!key) return no(`${kind} isn't set up here`, 503);
    if (kind === "apps") {
      const does = Object.hasOwn(asked, rest[0]) && asked[rest[0]];
      if (!does) return no("there's nothing like that", 404);
      try {
        const body = req.method === "POST" ? await req.json() : {};
        return Response.json((await does(body, rest.slice(1))) ?? {});
      } catch (e: any) {
        return no(e.message, 502);
      }
    }
    if (kind === "mail") {
      const { to, subject, html, text, name, reply } = (await req.json()) as any,
        today = new Date().toISOString().slice(0, 10);
      if (today !== day) [day, sent] = [today, 0];
      if ((sent += [to].flat().length) > MAIL)
        return no(`more than ${MAIL} emails in a day: no more until tomorrow`, 429);
      return fetch(`${at("mail")}/emails`, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: `${`${name}`.replace(/[^\p{L}\p{N} .&'-]/gu, "")} <${process.env.RAEA_MAIL ?? "hello@raea.io"}>`,
          to,
          subject,
          html,
          text,
          ...(reply && { reply_to: reply }),
        }),
        signal: AbortSignal.timeout(30e3),
      });
    }
    const headers = new Headers({ authorization: `Bearer ${key}` }),
      type = req.headers.get("content-type");
    if (type) headers.set("content-type", type);
    const r = await fetch(`${at(kind)}/${rest.join("/")}${url.search}`, {
      method: req.method,
      headers,
      body: req.method === "GET" ? undefined : await req.arrayBuffer(),
      signal: AbortSignal.timeout(180e3),
    });
    return new Response(r.body, {
      status: r.status,
      headers: Object.fromEntries(
        ["content-type", "retry-after"].flatMap((h) =>
          r.headers.has(h) ? [[h, r.headers.get(h)!]] : [],
        ),
      ),
    });
  };
}

/** Asks something of a connected app, and says plainly when it can't be. */
export async function app<T = any>(path: string, body?: object): Promise<T> {
  const r = await outside(`apps/${path}`, body && { method: "POST", body: JSON.stringify(body) }),
    is: any = await r.json();
  if (!r.ok) throw new Error(is.error);
  return is;
}
