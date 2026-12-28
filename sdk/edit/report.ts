// A report, as it's written and as it's shown: Markdown, and a few pieces raea draws itself, each a tag on a line of its own.
// They're read here and never run, since whoever wrote them has just read what strangers post. What a piece says of a post
// comes from what was looked up, so a number in it can't be made up.
import type { Factors } from "./cut.ts";
import type { Learned, Research } from "./learned.ts";

export type Line = { text: string; items: Line[]; numbered?: boolean };
export type Block =
  | { is: "head"; level: number; text: string }
  | { is: "text"; text: string }
  | { is: "quote"; text: string }
  | { is: "list"; items: Line[]; numbered: boolean }
  | { is: "table"; rows: string[][] }
  /** posts side by side: the ones it names, or the best of one kind */
  | { is: "posts"; title: string; of: string[]; where: Factors; most: number }
  /** how each value of a factor does, against each account's own usual */
  | { is: "compare"; by: string }
  /** something to make: what it is by the space's factors, and the posts behind it */
  | { is: "idea"; title: string; of: string[]; where: Factors; text: string }
  | { is: "wrong"; text: string };

const TAGS = ["Posts", "Compare", "Idea"],
  list = (s = "") => s.split(/[\s,]+/).filter(Boolean),
  said = (s: string) =>
    Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
function piece(name: string, given: string, text: string): Block {
  const { of, by = "", most, title = "", ...where } = said(given);
  if (name === "Compare") return { is: "compare", by };
  if (name === "Idea") return { is: "idea", title, of: list(of), where, text };
  if (name === "Posts")
    return { is: "posts", title, of: list(of), where, most: +(most ?? 0) || 12 };
  return { is: "wrong", text: `<${name}>` };
}
/** The lines of a list, those further in under the one above. */
function items(lines: string[]): Line[] {
  const out: Line[] = [],
    up: { in: number; items: Line[] }[] = [{ in: -1, items: out }];
  for (const l of lines) {
    const [, space, mark, text] = /^(\s*)([-*]|\d+[.)]) (.*)$/.exec(l) ?? [];
    if (mark === undefined) {
      const last = up.at(-1)!.items.at(-1);
      if (last) last.text += ` ${l.trim()}`;
      continue;
    }
    while (up.length > 1 && space.length < up.at(-1)!.in) up.pop();
    if (up.length === 1 || space.length > up.at(-1)!.in) {
      const under = up.length === 1 ? out : up.at(-1)!.items.at(-1)!.items;
      up.push({ in: space.length, items: under });
    }
    up.at(-1)!.items.push({ text, items: [], numbered: /\d/.test(mark) });
  }
  return out;
}
const START = /^(#{1,6} |> |\s*([-*]|\d+[.)]) |\||<\/?[A-Z])/;
export function report(text: string): Block[] {
  const lines = text.replace(/\r/g, "").split("\n"),
    out: Block[] = [];
  for (let i = 0; i < lines.length; ) {
    const l = lines[i],
      take = (on: (l: string) => boolean) => {
        const from = i;
        while (i < lines.length && on(lines[i])) i++;
        return lines.slice(from, i);
      },
      [, name, given, end] = /^<([A-Z]\w*)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>\s*$/.exec(l) ?? [];
    if (!l.trim()) i++;
    else if (name) {
      i++;
      let inside = "";
      if (!end) {
        const close = lines.indexOf(`</${name}>`, i);
        if (close < 0) {
          out.push({ is: "wrong", text: `<${name}> that never ends` });
          continue;
        }
        inside = lines.slice(i, close).join("\n").trim();
        i = close + 1;
      }
      out.push(piece(name, given, inside));
    } else if (/^<\/?[A-Z]/.test(l)) {
      out.push({ is: "wrong", text: l.trim() });
      i++;
    } else if (/^#{1,6} /.test(l)) {
      out.push({ is: "head", level: l.indexOf(" "), text: l.replace(/^#+ /, "") });
      i++;
    } else if (l.startsWith("> "))
      out.push({
        is: "quote",
        text: take((x) => x.startsWith(">"))
          .map((x) => x.replace(/^> ?/, ""))
          .join(" "),
      });
    else if (l.startsWith("|"))
      out.push({
        is: "table",
        rows: take((x) => x.startsWith("|"))
          .filter((x) => !/^\|[\s:|-]+$/.test(x))
          .map((x) =>
            x
              .replace(/^\||\|\s*$/g, "")
              .split("|")
              .map((c) => c.trim()),
          ),
      });
    else if (/^\s*([-*]|\d+[.)]) /.test(l)) {
      const all = items(take((x) => /^\s*([-*]|\d+[.)]) |^\s+\S/.test(x)));
      out.push({ is: "list", items: all, numbered: !!all[0]?.numbered });
    } else {
      i++;
      out.push({ is: "text", text: [l, ...take((x) => !!x.trim() && !START.test(x))].join(" ") });
    }
  }
  return out;
}

/** A post's address as it's told apart: however it was copied, it's the same post. */
const plain = (url: string) => {
  const to = url.replace(/^https?:\/\/(www\.|m\.)?/, "");
  return (/[?&](id|v)=/.test(to) ? to : to.replace(/[?#].*$/, "")).replace(/\/+$/, "");
};
/** Finds a post by its address or its id. */
export function finder<T extends Pick<Research, "id" | "url">>(posts: T[]) {
  const by = new Map(posts.flatMap((p) => [[p.id, p] as const, [plain(p.url), p] as const]));
  return (of: string) => by.get(of) ?? by.get(plain(of));
}
/** The most an idea says: enough to picture it. How it's shot is for whoever makes it. */
const SHORT = 240;
/** What a report couldn't be shown with, to whoever wrote it. */
export function amiss(text: string, { research, proposed, loose, meanings }: Learned): string[] {
  const find = finder([...loose, ...research, ...proposed.research]),
    values = new Map<string, Set<string>>();
  for (const { factors } of [...research, ...proposed.research])
    for (const [k, v] of Object.entries(factors))
      values.set(k, (values.get(k) ?? new Set()).add(v));
  for (const [k, l] of [...Object.entries(meanings), ...Object.entries(proposed.meanings)])
    for (const v of Object.keys(l)) values.set(k, (values.get(k) ?? new Set()).add(v));
  return report(text).flatMap((b) => {
    if (b.is === "wrong") return `${b.text}: there's ${TAGS.map((t) => `<${t}>`).join(", ")}`;
    if (b.is === "compare")
      return values.has(b.by) ? [] : `<Compare by="${b.by}">: no such factor here`;
    if (b.is !== "posts" && b.is !== "idea") return [];
    return [
      ...b.of.filter((x) => !find(x)).map((x) => `${x} isn't a post that was looked up here`),
      ...Object.entries(b.where)
        .filter(([k, v]) => !values.get(k)?.has(v))
        .map(([k, v]) => `${k}="${v}": no such factor and value here`),
      ...(b.is === "idea" && !b.title ? ["<Idea> needs a title"] : []),
      ...(b.is === "idea" && b.text.length > SHORT
        ? [`<Idea title="${b.title}"> says too much: one or two plain sentences, ${SHORT} letters`]
        : []),
      ...(b.is === "posts" && !b.of.length && !Object.keys(b.where).length
        ? ['<Posts> needs of="URL URL", or a factor']
        : []),
    ];
  });
}
