// Paths are written with "/" on every system: in what's kept, in what a page is told, and where two are compared. Windows
// reads them so, and only writes them its own way.
import { existsSync, realpathSync } from "node:fs";
import * as path from "node:path";

const same = <A extends unknown[]>(f: (...a: A) => string) =>
  process.platform === "win32" ? (...a: A) => f(...a).replaceAll("\\", "/") : f;
export const { basename, delimiter, extname } = path,
  sep = "/",
  join = same(path.join),
  resolve = same(path.resolve),
  relative = same(path.relative),
  dirname = same(path.dirname),
  /** Where a path really is, by what's there of it: a link leads to what it's a link to. */
  real = same((p: string): string =>
    existsSync(p) || path.dirname(p) === p
      ? realpathSync(p)
      : path.join(real(path.dirname(p)), path.basename(p)),
  );
