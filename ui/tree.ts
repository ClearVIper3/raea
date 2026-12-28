// Where everything stands on the drawing of a workflow. The ways in are along the top, a product is a column, and a step sits
// over the middle of the products that go through it. What a step can come to is a row on its card, and the way it goes then
// leaves from that row. Nobody places anything: it all follows from what the pages say.
import type { Flow, Product, Step } from "../sdk/edit/steps.ts";
import { aim } from "../sdk/edit/ways.ts";
import type { Start } from "../sdk/starts.ts";

/** One thing a step can come to. */
export type Row = {
  id: string;
  says: string;
  /** back to an earlier step, past this one or to another, on, or held until somebody answers */
  kind: "back" | "past" | "on" | "hold";
  /** where on its card, from the top */
  y: number;
  h: number;
  /** the products that go each way */
  to: { step: string; on: string[] }[];
  /** what it is in full, where that's more than it says */
  more?: string[];
};
export type Spot = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  /** the products that come by */
  on: string[];
  rows: Row[];
  product?: Product;
  step?: Step;
  start?: Start;
};
export type Tree = {
  w: number;
  h: number;
  spots: Spot[];
  /** the way each product goes, from each part to the next */
  lines: { id: string; from: string; to: string; product: string; d: string }[];
  /** every other way a step can go */
  ways: { id: string; from: string; to: string; on: string[]; d: string }[];
  groups: { name: string; x: number; y: number; w: number; h: number }[];
};
const W = 224,
  /** a step that products share has more to say, and the room for it */
  WIDE = 304,
  COLUMN = 266,
  APART = 36,
  GAP = 44,
  LANE = 16,
  HEAD = 64,
  LOW = 48,
  PAD = 12,
  /** the ways in, in the box they're in */
  WAYS = { y: 32, w: 200, end: 92 };

/** The products by their groups, the biggest first, and those that go the same way side by side. */
export function inOrder(products: Product[]) {
  const many = (g: string) => products.filter((p) => p.group === g).length;
  return [...products].sort(
    (a, b) =>
      many(b.group) - many(a.group) ||
      a.group.localeCompare(b.group) ||
      a.path.join().localeCompare(b.path.join()),
  );
}
/** Every step after all that come before it, on whichever way. One that two products have the other way round goes by the first. */
function steps({ products, steps }: Flow) {
  const left = new Map(
      products.map((p) => [p.name, p.path.filter((n) => steps.some((s) => s.name === n))]),
    ),
    out: string[] = [];
  for (;;) {
    const ways = [...left.values()].filter((w) => w.length);
    if (!ways.length) return out.map((n) => steps.find((s) => s.name === n)!);
    const next = (ways.find((w) => ways.every((o) => o.indexOf(w[0]) < 1)) ?? ways[0])[0];
    out.push(next);
    for (const [k, w] of left)
      left.set(
        k,
        w.filter((n) => n !== next),
      );
  }
}
/** What a step can come to: what its page says, that somebody can send it back, and what holds it. */
function rowsOf({ steps }: Flow, on: Product[], step: Step, w: number): Row[] {
  if (step.by === "send") return [];
  const at = (p: Product) => p.path.indexOf(step.name),
    towards = (to: string) => {
      const l = new Map<string, string[]>();
      for (const p of on) {
        const name = aim(steps, p.path, step, to);
        if (name !== undefined) l.set(name, [...(l.get(name) ?? []), p.name]);
      }
      return [...l].map(([step, on]) => ({ step, on }));
    },
    earlier = (to: Row["to"]) =>
      to.some((t) => on.some((p) => t.on.includes(p.name) && p.path.indexOf(t.step) < at(p))) &&
      to.every((t) => t.step),
    said = step.ways.flatMap((way, i): Omit<Row, "y" | "h">[] => {
      const to = towards(way.to);
      return to.length
        ? [{ id: `way/${step.name}/${i}`, says: way.when, kind: earlier(to) ? "back" : "past", to }]
        : [];
    }),
    asks = [
      ...(step.text.match(/^## Ask first when\n([^]*?)(?=^## |$(?![^]))/m)?.[1] ?? "").matchAll(
        /^- (.+)$/gm,
      ),
    ].map((m) => m[1]),
    rows: Omit<Row, "y" | "h">[] = [
      ...(asks.length
        ? [
            {
              id: `ask/${step.name}`,
              says: "Asks when it isn’t sure",
              kind: "hold" as const,
              to: [],
              more: asks,
            },
          ]
        : []),
      ...said,
    ];
  if (step.by !== "raea") {
    const to = towards("back");
    if (to.length && !step.ways.some((w) => w.to === "back"))
      rows.push({
        id: `back/${step.name}`,
        says: said.length ? "Something else has to change" : "Something has to change",
        kind: "back",
        to,
      });
    if (rows.length)
      rows.push({
        id: `on/${step.name}`,
        says: step.by === "client" ? "They approve" : "Approved",
        kind: "on",
        to: [],
      });
  }
  let y = HEAD;
  return rows.map((r) => {
    const h = Math.ceil((r.says.length * 6.8) / (w - 58)) * 18 + 10;
    y += h;
    return { ...r, y: y - h, h };
  });
}
export const NEW = "in/new",
  IDEATE = "in/ideate",
  MORE = "in/more";
const ALL = "in";

/** A line through these points, with its corners rounded. */
const through = (l: [number, number][]) =>
  l
    .map(([x, y], i) => {
      if (!i) return `M${x} ${y}`;
      if (i === l.length - 1) return `L${x} ${y}`;
      const [a, b] = [l[i - 1], l[i + 1]],
        to = (q: [number, number]) => {
          const far = Math.hypot(q[0] - x, q[1] - y) || 1,
            r = Math.min(12, far / 2);
          return `${x + ((q[0] - x) * r) / far} ${y + ((q[1] - y) * r) / far}`;
        };
      return `L${to(a)}Q${x} ${y} ${to(b)}`;
    })
    .join("");

export function tree(flow: Flow, starts: Start[] = []): Tree {
  const products = inOrder(flow.products),
    all = products.map((p) => p.name),
    column = new Map<string, number>(),
    ins = { ask: PAD * 3 + WAYS.w * 2, self: PAD * 2 + (WAYS.w + PAD) * starts.length + LOW },
    top0 = ins.ask + APART + ins.self;
  let x = COLUMN / 2,
    last: string | undefined;
  for (const p of products) {
    if (last !== undefined && last !== p.group) x += APART;
    column.set(p.name, x);
    x += COLUMN;
    last = p.group;
  }
  const own = Math.max(COLUMN, x - COLUMN / 2),
    w = Math.max(own, top0),
    [left, first] = [(w - own) / 2, (w - top0) / 2];
  for (const [k, v] of column) column.set(k, v + left);
  const middle = (on: string[]) => on.reduce((n, p) => n + column.get(p)!, 0) / (on.length || 1),
    way = (id: string, x: number, on: string[], start?: Start) => ({
      id,
      row: 0,
      x,
      w: id === MORE ? LOW : WAYS.w,
      h: LOW,
      on,
      rows: [],
      start,
    }),
    second = first + ins.ask + APART,
    spots: Omit<Spot, "y">[] = [
      way(NEW, first + PAD + WAYS.w / 2, all),
      way(IDEATE, first + PAD * 2 + WAYS.w * 1.5, all),
      ...starts.map((s, i) =>
        way(
          `start/${s.name}`,
          second + PAD + WAYS.w / 2 + i * (WAYS.w + PAD),
          all.filter((p) => p === s.product),
          s,
        ),
      ),
      way(MORE, second + PAD + starts.length * (WAYS.w + PAD) + LOW / 2, []),
      ...products.map((product) => ({
        id: `product/${product.name}`,
        row: 1,
        x: column.get(product.name)!,
        w: W,
        h: HEAD,
        on: [product.name],
        rows: [],
        product,
      })),
    ],
    low = new Map(all.map((p) => [p, 1]));
  // a step goes on the first row that's free under every column it reaches across
  for (const step of steps(flow)) {
    const its = products.filter((p) => p.path.includes(step.name)),
      on = its.map((p) => p.name),
      over = all.slice(all.indexOf(on[0]), all.indexOf(on.at(-1)!) + 1),
      row = Math.max(...over.map((p) => low.get(p)!)) + 1,
      w = on.length > 1 ? WIDE : W,
      rows = rowsOf(flow, its, step, w),
      end = rows.at(-1);
    for (const p of over) low.set(p, row);
    spots.push({
      id: step.name,
      row,
      x: middle(on),
      w,
      h: end ? end.y + end.h + 6 : HEAD,
      on,
      rows,
      step,
    });
  }
  const tall: number[] = [],
    top: number[] = [WAYS.y];
  for (const s of spots) tall[s.row] = Math.max(tall[s.row] ?? 0, s.h);
  for (let row = 1; row < tall.length; row++)
    top[row] = row > 1 ? top[row - 1] + tall[row - 1] + GAP : WAYS.end + GAP * 1.8;
  const placed: Spot[] = spots.map((s) => ({ ...s, y: top[s.row] })),
    spot = (id: string) => placed.find((s) => s.id === id)!,
    end = (row: number) => (row ? top[row] + tall[row] : WAYS.end),
    // everything anybody here can ask for leaves from one place
    asked: Spot = {
      ...placed[0],
      id: ALL,
      x: first + ins.ask / 2,
      y: 0,
      h: WAYS.end,
    },
    // side by side where several go the same way
    port = (s: Spot, p: string) => s.x + (s.on.indexOf(p) - (s.on.length - 1) / 2) * 7,
    bend = (a: number, b: number, c: number, d: number) =>
      a === c ? `L${c} ${d}` : `C${a} ${(b + d) / 2} ${c} ${(b + d) / 2} ${c} ${d}`;
  const lines = products.flatMap((p) => {
    const way = [
        asked,
        ...placed.filter((s) => s.row && s.on.includes(p.name)).sort((a, b) => a.row - b.row),
      ],
      own = column.get(p.name)!,
      line = (a: Spot, b: Spot, x0: number, x1: number) => {
        const from = end(a.row),
          come = top[b.row] - GAP,
          // over the name of the group it's in
          into = b.product ? b.y - 32 : b.y;
        // past rows it has nothing on, it keeps to its own column
        return {
          id: `line/${a.id}/${b.id}`,
          from: a.id,
          to: b.id,
          product: p.name,
          d: `M${x0} ${a.y + a.h}L${x0} ${from}${
            b.row - a.row > 1
              ? `${bend(x0, from, own, from + GAP)}L${own} ${come}${bend(own, come, x1, b.y)}`
              : `${bend(x0, from, x1, into)}L${x1} ${b.y}`
          }`,
        };
      },
      its = placed.filter((s) => s.start && s.on.includes(p.name));
    return [
      ...way.slice(1).map((b, i) => line(way[i], b, port(way[i], p.name), port(b, p.name))),
      ...its.map((s, i) => line(s, way[1], s.x, own + (i + 1) * 10)),
    ];
  });
  /** The nearest place to `x`, on that side, where a line can go up or down past everything. */
  const free = (x: number, a: number, b: number, side: 1 | -1) => {
    const [y0, y1] = [Math.min(a, b), Math.max(a, b)];
    for (;;) {
      const s = placed.find(
        (s) => Math.abs(s.x - x) < s.w / 2 + 6 && s.y < y1 + 4 && s.y + s.h > y0 - 4,
      );
      if (!s) return x;
      x = s.x + side * (s.w / 2 + LANE);
    }
  };
  // each in a lane of its own, so two that go the same way can be told apart
  let nth = 0;
  const ways = placed.flatMap((s) =>
    s.rows.flatMap((r) => {
      if (!r.to.some((t) => t.step)) return [];
      const k = nth++ % 3;
      return r.to.flatMap(({ step: name, on }) => {
        const t = name && spot(name);
        if (!t) return [];
        const back = r.kind === "back",
          side = back ? 1 : -1,
          out = LANE + k * 7,
          y0 = s.y + r.y + r.h / 2,
          y1 = t.y + HEAD / 2 + (back ? k * 5 : 0),
          edge = s.x + side * (s.w / 2),
          into = t.x + side * (t.w / 2 + 5),
          near = side * Math.max(side * s.x + s.w / 2, side * t.x + t.w / 2) + side * out,
          straight = free(near, y0, y1, side),
          // the gap beside the row it goes to, on the side it comes from
          across = back ? end(t.row) + 14 + k * 5 : top[t.row] - 14 - k * 5,
          up = free(edge + side * out, y0, across, side),
          far = into + side * (LANE - 5);
        const points: [number, number][] =
          Math.abs(straight - edge) < 100
            ? [
                [edge, y0],
                [straight, y0],
                [straight, y1],
                [into, y1],
              ]
            : [
                [edge, y0],
                [up, y0],
                [up, across],
                [far, across],
                [far, y1],
                [into, y1],
              ];
        return [{ id: r.id, from: s.id, to: name, on, d: through(points) }];
      });
    }),
  );
  const groups = [...new Set(products.map((p) => p.group))].filter(Boolean).map((name) => {
    const own = products.filter((p) => p.group === name).map((p) => p.name),
      mine = placed.filter((s) => s.row && s.on.every((p) => own.includes(p))),
      shared = Math.min(
        ...placed.flatMap((s) =>
          s.row && s.on.some((p) => own.includes(p)) && !s.on.every((p) => own.includes(p))
            ? [s.row]
            : [],
        ),
      ),
      from = column.get(own[0])! - COLUMN / 2,
      last = Math.max(...mine.filter((s) => s.row < shared).map((s) => end(s.row)));
    return {
      name,
      x: from,
      y: top[1] - 32,
      w: column.get(own.at(-1)!)! + COLUMN / 2 - from,
      h: last - top[1] + 48,
    };
  });
  return {
    w,
    h: end(tall.length - 1),
    spots: placed,
    lines,
    ways,
    groups: [
      { name: "Somebody asks", x: first, y: 0, w: ins.ask, h: WAYS.end },
      { name: "By itself", x: second, y: 0, w: ins.self, h: WAYS.end },
      ...groups,
    ],
  };
}
/** What a part of the drawing is called, and what it is among the workflow's pages. */
export function named({ spots, lines }: Tree, id: string): { says: string; is: string } {
  const title = (id: string): string => {
      const s = spots.find((s) => s.id === id);
      if (id === ALL) return "Somebody asks";
      if (id === NEW) return "New project";
      if (id === IDEATE) return "Ideate";
      return (s?.step ?? s?.product ?? s?.start)?.title ?? id;
    },
    row = spots.flatMap((s) => s.rows.map((r) => ({ s, r }))).find(({ r }) => r.id === id),
    line = lines.find((l) => l.id === id),
    of = spots.find((s) => s.id === id);
  if (row)
    return { says: `${title(row.s.id)}: ${row.r.says}`, is: `steps/${row.s.id}.md: ${row.r.says}` };
  if (line) {
    const says = `${title(line.from)} to ${title(line.to)}`;
    return { says, is: says };
  }
  return {
    says: title(id),
    is: of?.step
      ? `steps/${id}.md`
      : of?.product
        ? `products/${of.product.name}.md`
        : of?.start
          ? `starts/${of.start.name}.md`
          : title(id),
  };
}
