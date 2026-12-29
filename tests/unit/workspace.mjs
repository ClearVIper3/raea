// What many tests begin with: a folder of their own to write in, others' addresses and keys lent for a while, and a way to
// wait for what comes by itself. clear.mjs has it gone again.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function folder(name) {
  const root = mkdtempSync(join(tmpdir(), `raea-${name}-`));
  return {
    root,
    put(file, text) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    },
  };
}
/** Sets these, and gives back what puts them as they were. */
export function lent(env) {
  const was = Object.keys(env).map((k) => [k, process.env[k]]);
  Object.assign(process.env, env);
  return () => {
    for (const [k, v] of was)
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  };
}
export async function until(what) {
  for (let i = 0; i < 200; i++) {
    const is = await what();
    if (is) return is;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`it never came: ${what}`);
}
