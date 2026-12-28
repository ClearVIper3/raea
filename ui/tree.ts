// Where everything stands on the drawing of a workflow. A product is a column, and a step sits over the middle of the
// products that go through it. Nobody places anything: it all follows from which steps each product lists.
import type { Flow, Product, Step } from "../sdk/edit/steps.ts";

export type Spot = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** the products that come by */
  on: string[];
  product?: Product;
  step?: Step;
};
export type Tree = {
  w: number;
  h: number;
  spots: Spot[];
  /** the way each product goes */
  lines: { product: string; d: string }[];
  /** where a person sends something back to */
  backs: { from: string; to: string; on: string[]; d: string }[];
  groups: { name: string; x: number; y: number; w: number; h: number }[];
};
const W = 208,
  COLUMN = 240,
  APART = 36,
  GAP = 28,
  LANE = 28,
  TALL = 120,
  LOW = 48;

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
/** Who a step sends back to: whoever made it, or for the client, whoever on the team saw it last. */
export function before(flow: Flow, path: string[], step: Step) {
  const way = path
      .slice(0, path.indexOf(step.name))
      .flatMap((n) => flow.steps.find((s) => s.name === n) ?? []),
    team = (s: Step) => !["raea", "client", "send"].includes(s.by);
  return (
    (step.by === "client" ? way.findLast(team) : undefined) ?? way.findLast((s) => s.by === "raea")
  );
}
export const small = (s?: Step) => !!s && s.by !== "raea";

export function tree(flow: Flow): Tree {
  const products = inOrder(flow.products),
    all = products.map((p) => p.name),
    column = new Map<string, number>();
  let x = COLUMN / 2,
    last: string | undefined;
  for (const p of products) {
    if (last !== undefined && last !== p.group) x += APART;
    column.set(p.name, x);
    x += COLUMN;
    last = p.group;
  }
  const w = Math.max(COLUMN, x - COLUMN / 2),
    middle = (on: string[]) => on.reduce((n, p) => n + column.get(p)!, 0) / (on.length || 1),
    spots: (Omit<Spot, "y"> & { row: number })[] = [
      { id: "", row: 0, x: w / 2, w: W, h: LOW, on: all },
      ...products.map((product) => ({
        id: `product/${product.name}`,
        row: 1,
        x: column.get(product.name)!,
        w: W,
        h: TALL,
        on: [product.name],
        product,
      })),
    ],
    low = new Map(all.map((p) => [p, 1]));
  // a step goes on the first row that's free under every column it reaches across
  for (const step of steps(flow)) {
    const on = products.filter((p) => p.path.includes(step.name)).map((p) => p.name),
      over = all.slice(all.indexOf(on[0]), all.indexOf(on.at(-1)!) + 1),
      row = Math.max(...over.map((p) => low.get(p)!)) + 1;
    for (const p of over) low.set(p, row);
    spots.push({ id: step.name, row, x: middle(on), w: W, h: small(step) ? LOW : TALL, on, step });
  }
  const tall: number[] = [],
    top: number[] = [];
  for (const s of spots) tall[s.row] = Math.max(tall[s.row] ?? 0, s.h);
  tall.reduce((y, h, row) => {
    top[row] = y;
    return y + h + (row ? GAP : GAP * 2.4);
  }, 0);
  const placed = spots.map((s) => ({ ...s, y: top[s.row] + (tall[s.row] - s.h) / 2 })),
    // side by side where several go the same way
    port = (s: Spot, p: string) => s.x + (s.on.indexOf(p) - (s.on.length - 1) / 2) * 7,
    bend = (a: number, b: number, c: number, d: number) =>
      a === c ? `L${c} ${d}` : `C${a} ${(b + d) / 2} ${c} ${(b + d) / 2} ${c} ${d}`;
  const lines = products.map((p) => {
    const way = placed.filter((s) => s.on.includes(p.name)).sort((a, b) => a.row - b.row),
      own = column.get(p.name)!;
    return {
      product: p.name,
      d: way
        .slice(1)
        .map((b, i) => {
          const a = way[i],
            [x0, y0, x1, y1] = [port(a, p.name), a.y + a.h, port(b, p.name), b.y],
            leave = top[a.row] + tall[a.row] + GAP,
            come = top[b.row] - GAP;
          // past rows it has nothing on, it keeps to its own column
          return `M${x0} ${y0}${
            b.row - a.row > 1
              ? `${bend(x0, y0, own, leave)}L${own} ${come}${bend(own, come, x1, y1)}`
              : bend(x0, y0, x1, b.product ? y1 - LANE : y1) + (b.product ? `L${x1} ${y1}` : "")
          }`;
        })
        .join(""),
    };
  });
  const backs = placed.flatMap((s) => {
    if (!s.step || !small(s.step) || s.step.by === "send") return [];
    const to = new Map<string, string[]>();
    for (const p of products.filter((p) => s.on.includes(p.name))) {
      const b = before(flow, p.path, s.step);
      if (b) to.set(b.name, [...(to.get(b.name) ?? []), p.name]);
    }
    // to more than two it says nothing until it's picked
    return [...to].map(([name, on]) => {
      const t = placed.find((q) => q.id === name)!,
        side = Math.max(s.x, t.x) + W / 2 + LANE,
        [y0, y1] = [s.y + s.h / 2, t.y + t.h / 2],
        r = 14;
      return {
        from: s.id,
        to: name,
        on,
        d: `M${s.x + W / 2} ${y0}H${side - r}Q${side} ${y0} ${side} ${y0 - r}V${y1 + r}Q${side} ${y1} ${side - r} ${y1}H${t.x + W / 2 + 4}`,
      };
    });
  });
  const groups = [...new Set(products.map((p) => p.group))].filter(Boolean).map((name) => {
    const own = products.filter((p) => p.group === name).map((p) => p.name),
      mine = placed.filter((s) => s.id && s.on.every((p) => own.includes(p))),
      shared = Math.min(
        ...placed.flatMap((s) =>
          s.id && s.on.some((p) => own.includes(p)) && !s.on.every((p) => own.includes(p))
            ? [s.row]
            : [],
        ),
      ),
      end = Math.max(...mine.filter((s) => s.row < shared).map((s) => top[s.row] + tall[s.row])),
      from = column.get(own[0])! - COLUMN / 2;
    return {
      name,
      x: from,
      y: top[1] - 32,
      w: column.get(own.at(-1)!)! + COLUMN / 2 - from,
      h: end - top[1] + 48,
    };
  });
  return { w, h: top.at(-1)! + tall.at(-1)!, spots: placed, lines, backs, groups };
}
