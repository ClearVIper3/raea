// What agents use, at their makers' own prices, and where that ends: `agents: 200` a month in workspace.md, and `budget: 20`
// for each project, in its product or its own brief. It's counted as it's used, in the workspace's agents.csv, so work is
// stopped in the middle rather than found out about at the end.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { type Edit, standing } from "./edit/cut.ts";
import { job, page, type Project } from "./edit/project.ts";
import { flow, stage } from "./edit/steps.ts";

const BOOK = "agents.csv";
/** The workspace a folder is in. */
const rootOf = (dir: string): string | undefined =>
  existsSync(join(dir, "workspace.md"))
    ? dir
    : dirname(dir) === dir
      ? undefined
      : rootOf(dirname(dir));

/** What's been used this month, in all, and by each project since it began. */
export function used(root: string) {
  const month = new Date().toISOString().slice(0, 7),
    by: Record<string, number> = {};
  let all = 0;
  if (existsSync(join(root, BOOK)))
    for (const line of readFileSync(join(root, BOOK), "utf8").split("\n")) {
      const [when, whose, usd] = line.split(",");
      if (!usd) continue;
      by[whose] = (by[whose] ?? 0) + +usd;
      if (when.startsWith(month)) all += +usd;
    }
  return { month: all, by };
}
/** The most agents may use in a month. */
export const monthly = (root: string) =>
  +page(join(root, "workspace.md")).factors.agents || Number.POSITIVE_INFINITY;

/** How often somebody has answered that it may go on, having asked in these words. */
const letOn = (log: Edit[], asks: RegExp) => {
  const on = standing(log);
  return log.filter(
    (e) =>
      e.op === "ask" &&
      asks.test(e.text) &&
      on.has(e.id) &&
      log.some((a) => a.op === "answer" && a.note === e.id),
  ).length;
};
/** The same for what's generated, which is money and not tokens. */
export const letMake = (p: Project) => letOn(p.log(), /^It has generated \$/);
/** What a project may use before raea asks whether to go on. Every answer to that is as much again. */
export function budget(p: Project): number | undefined {
  const log = p.log(),
    own = job(p).factors.budget,
    { product } = stage(p, log),
    each = +(own ?? flow(dirname(p.space)).products.find((x) => x.name === product)?.budget ?? 0),
    more = letOn(log, /^It has used the \$/);
  return each > 0 ? each * (1 + more) : undefined;
}
/** Work that was stopped for having used what there was. */
export class Spent extends Error {
  /** a person can say to go on */
  readonly ask: boolean;
  constructor(message: string, ask = false) {
    super(message);
    this.ask = ask;
    this.name = "Spent";
  }
}
const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** Counts what an agent uses in a folder. It throws once that's all there is. */
export function meter(dir: string, most?: number) {
  const root = rootOf(dir);
  let held = 0;
  const put = () => {
    if (root && held)
      appendFileSync(
        join(root, BOOK),
        `${new Date().toISOString()},${relative(root, dir).replaceAll(",", " ")},${held.toFixed(6)}\n`,
      );
    held = 0;
  };
  const had = root ? used(root) : { month: 0, by: {} },
    whole = root ? monthly(root) : Number.POSITIVE_INFINITY;
  let month = had.month,
    here = root ? (had.by[relative(root, dir).replaceAll(",", " ")] ?? 0) : 0;
  const check = () => {
    if (most !== undefined && here >= most)
      throw new Spent(
        `It has used the ${dollars(most)} it may, at the price of its tokens. Answer to let it go on with more, and say if it should do less.`,
        true,
      );
    if (month >= whole)
      throw new Spent(
        `agents have used this month's ${dollars(whole)}: raise it in Settings, or wait for the next month`,
      );
  };
  return {
    check,
    add(usd: number) {
      held += usd;
      month += usd;
      here += usd;
      // a line for every call would be a long file for nothing
      if (held >= 0.1) put();
      check();
    },
    end: put,
  };
}
