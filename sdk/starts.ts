// How work comes in when nobody here asks for it: workflow/starts/NAME.md. It says what to start, `product` and `space`, and
// one thing that starts it: `every: Monday 09:00`, `from: [clickup LINK, Ready]`, `from: [slack, #briefs]`, or `link`, the
// end of an address where somebody fills in the product's form, or another app sends it. What's written under it goes in
// every brief. The apps are asked every few minutes, since that works on any computer, with nothing to set up in them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isLink, reaches } from "./apps.ts";
import { ANYTHING, brief, type Filled, folder, lacks } from "./edit/form.ts";
import { page, projectsIn, Refused, written } from "./edit/project.ts";
import { flow } from "./edit/steps.ts";
import { app } from "./outside.ts";

export type Start = {
  name: string;
  title: string;
  text: string;
  product?: string;
  space: string;
  /** whoever hears of it when raea has a question */
  by?: string;
  every?: string;
  /** whose clock that's by */
  zone?: string;
  from?: string[];
  link?: string;
  /** it's not in use */
  archived?: boolean;
};
export const starts = (root: string): Start[] =>
  written(join(root, "workflow"), "starts").map(
    ({ name, title, text, factors, lists, by, archived }) => ({
      name,
      title,
      text,
      product: factors.product,
      space: factors.space ?? "",
      by,
      every: factors.every,
      zone: factors.zone,
      from: lists.from,
      link: factors.link,
      archived,
    }),
  );

/** Makes a project of what was asked for, and says what it's called. */
export function begin(
  root: string,
  space: string,
  f: Filled,
  more: Record<string, string | undefined>,
  strict = true,
): string {
  const product = flow(root).products.find((x) => x.name === f.product);
  if (f.product && !product) throw new Refused(`there's no product ${f.product}`);
  const form = product?.form.length ? product.form : ANYTHING,
    missing = strict && lacks(form, f);
  if (missing) throw new Refused(`It needs an answer first: ${missing.name}`);
  const { title, text } = brief(form, f, more),
    had = projectsIn(join(root, space)).projects.map((p) => p.name),
    first = folder(title) || "project";
  let name = first;
  for (let i = 2; had.includes(name) || existsSync(join(root, space, name)); i++)
    name = `${first}-${i}`;
  // the space watches them from now on, so what's found about them is there for the next one too
  const watch = form
    .filter((q) => q.kind === "accounts")
    .flatMap((q) => (f.said[q.name] ?? "").split(/[\s,]+/))
    .filter((s) => /^[^\s[\]]+\.[^\s[\]]+$/.test(s))
    .map((s) => (/^https?:/.test(s) ? s : `https://${s}`));
  if (watch.length) {
    const at = join(root, space, "space.md"),
      was = existsSync(at) ? readFileSync(at, "utf8") : "---\n---\n",
      all = [...new Set([...(page(at).lists.watch ?? []), ...watch])];
    writeFileSync(
      at,
      was.replace(/^---\n([^]*?)---\n/, (_, head) => {
        const rest = head.replace(/^watch:.*\n/m, "");
        return `---\n${rest}watch: [${all.join(", ")}]\n---\n`;
      }),
    );
  }
  mkdirSync(join(root, space, name), { recursive: true });
  writeFileSync(join(root, space, name, "brief.md"), text);
  return name;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
/** The last time it should have started, by its own clock: 2027-01-04 09:00. Every Monday, day, weekday, or month's first. */
export function last(every: string, zone?: string, at = Date.now()): string {
  const m = /^(\w+) (\d\d?):(\d\d)$/.exec(every.trim().toLowerCase()),
    on = m?.[1] ?? "";
  if (!m || +m[2] > 23 || +m[3] > 59 || ![...DAYS, "day", "weekday", "month"].includes(on))
    throw new Refused(`"${every}" isn't a time: every: Monday 09:00, or day, weekday, month`);
  let clock: Intl.DateTimeFormat;
  try {
    clock = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    throw new Refused(`there's no time zone ${zone}: America/New_York`);
  }
  const [today, now] = clock.format(at).split(" "),
    time = `${m[2].padStart(2, "0")}:${m[3]}`,
    day = new Date(`${today}T00:00Z`);
  for (let back = 0; ; back++) {
    const d = new Date(day.getTime() - back * 86400e3),
      week = d.getUTCDay(),
      fits =
        on === "day" ||
        (on === "weekday"
          ? week % 6 !== 0
          : on === "month"
            ? d.getUTCDate() === 1
            : DAYS[week] === on);
    if (fits && (back || time <= now)) return `${d.toISOString().slice(0, 10)} ${time}`;
  }
}

/** Something another app has that work could start from. */
type Found = { key: string; name: string; text: string; url?: string; task?: string; due?: string };
/** Everything there is now, where it's said to look. */
export async function found(from: string[]): Promise<Found[]> {
  const [which = "", what = ""] = from,
    [name, ...rest] = which.split(" "),
    link = rest.join(" ");
  if (name === "clickup") {
    const list = /\/li\/(\d+)/.exec(link)?.[1];
    if (!list || !what)
      throw new Refused("it needs a ClickUp list's link and a status: from: [clickup LINK, Ready]");
    const { tasks = [] } = await app<{ tasks: any[] }>("run/CLICKUP_GET_TASKS", {
      app: "clickup",
      args: {
        list_id: list,
        order_by: "updated",
        subtasks: true,
        include_markdown_description: true,
      },
    });
    return tasks
      .filter((t) => t.status?.status?.toLowerCase() === what.toLowerCase())
      .map((t) => ({
        key: t.id,
        task: t.id,
        name: t.name,
        text: t.markdown_description || t.text_content || t.description || t.name,
        url: t.url,
        due: t.due_date ? new Date(+t.due_date).toISOString().slice(0, 10) : undefined,
      }));
  }
  if (name === "slack") {
    const query = what.replace(/^#/, ""),
      { channels = [] } = await app<{ channels: any[] }>("run/SLACK_FIND_CHANNELS", {
        app: "slack",
        args: { query, exact_match: true },
      });
    if (!query || !channels[0]) throw new Refused(`Slack has no channel ${what}`);
    const { messages = [] } = await app<{ messages: any[] }>(
      "run/SLACK_FETCH_CONVERSATION_HISTORY",
      {
        app: "slack",
        args: { channel: channels[0].id, limit: 50 },
      },
    );
    return messages
      .filter((m) => m.text?.trim() && !m.bot_id && (!m.subtype || m.subtype === "file_share"))
      .map((m) => ({
        key: m.ts,
        name: "",
        // Slack writes a link as <https://…|its words>
        text: m.text.replace(/<(https?:[^|>]+)(?:\|[^>]*)?>/g, "$1"),
      }))
      .reverse();
  }
  throw new Refused(
    `raea can't start from ${name || "that"}: ClickUp or Slack, or a link other apps send to`,
  );
}
/** What was found, as the answers to a product's form: the first question has the words, and what's linked is footage. */
export function filled(root: string, s: Start, f: Omit<Found, "key">): Filled {
  const product = flow(root).products.find((x) => x.name === s.product),
    form = product?.form.length ? product.form : ANYTHING,
    due = form.find((q) => q.kind === "date" && /^due/i.test(q.name));
  return {
    product: s.product,
    name: f.name,
    said: {
      [form[0].name]: [f.text.trim(), s.text, f.url && `It came from ${f.url}.`]
        .filter(Boolean)
        .join("\n\n"),
      ...(due && f.due && { [due.name]: f.due }),
    },
    links: form.some((q) => q.kind === "files")
      ? [...new Set(f.text.match(/https:\/\/[^\s<>)\]"]+/g) ?? [])].filter(reaches)
      : [],
  };
}
/** What another app sent to a start's own address: a form's answers by their questions' names, or whatever it has. */
export function sent(root: string, s: Start, body: Record<string, unknown>): Filled {
  const product = flow(root).products.find((x) => x.name === s.product),
    form = product?.form.length ? product.form : ANYTHING,
    all = Object.entries(body).flatMap(([k, v]) =>
      ["string", "number"].includes(typeof v) && `${v}`.trim() ? [[k, `${v}`.trim()] as const] : [],
    ),
    get = (...names: string[]) =>
      all.find(([k]) => names.some((n) => n.toLowerCase() === k.toLowerCase()))?.[1],
    known = form.map((q) => q.name.toLowerCase()),
    main = get(form[0].name, "text", "brief", "description"),
    others = all.filter(
      ([k]) =>
        ![...known, "text", "brief", "description", "name", "title"].includes(k.toLowerCase()),
    ),
    f = filled(root, s, {
      name: get("name", "title") ?? "",
      text: [main ?? get("name", "title"), ...others.map(([k, v]) => `${k}: ${v}`)]
        .filter(Boolean)
        .join("\n\n"),
    });
  for (const q of form.slice(1)) {
    const a = get(q.name);
    if (!a) continue;
    if (q.kind === "files")
      f.links = [...new Set([...(f.links ?? []), ...a.split(/[\s,]+/).filter(isLink)])];
    else f.said[q.name] = a;
  }
  return f;
}
/** The question whoever filled a form in still has to answer. */
export const missing = (root: string, f: Filled) =>
  lacks(flow(root).products.find((x) => x.name === f.product)?.form ?? ANYTHING, f)?.name;
/** What's wrong with one, before it's waited for. */
export function wrong(root: string, s: Start): string | undefined {
  if (!s.space || !existsSync(join(root, s.space, "space.md")))
    return "It isn’t said which space it’s for.";
  if (s.product && !flow(root).products.some((p) => p.name === s.product && !p.archived))
    return "What it starts isn’t offered any more.";
  if (!s.every && !s.from && !s.link) return "It isn’t said what starts it.";
  try {
    if (s.every) last(s.every, s.zone);
  } catch (e: any) {
    return e.message;
  }
}
