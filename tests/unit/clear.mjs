// A test's own folder, gone when it's done. Windows won't move or clear away what's open, and a database that was closed
// stays open there until what read it is forgotten.
import { rmSync } from "node:fs";

export const forget = () => Bun.gc(true);
export function clear(...dirs) {
  forget();
  for (const d of dirs)
    try {
      rmSync(d, { recursive: true, force: true });
    } catch (e) {
      if (process.platform !== "win32") throw e; // it's in the system's own temporary folder
    }
}
