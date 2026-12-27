// raea stays small: what's written by hand in sdk/, with long lines counted as the several they are.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const MOST = 4000, sdk = join(import.meta.dirname, "../sdk");
test(`the SDK is at most ${MOST} lines of 100 characters`, () => {
  const files = readdirSync(sdk, { recursive: true }).filter((f) => /\.(ts|tsx|mjs)$/.test(f)), size = (f) => readFileSync(join(sdk, f), "utf8").split("\n").reduce((n, l) => n + Math.ceil(l.trim() ? l.length / 100 : 0), 0);
  const all = files.reduce((n, f) => n + size(f), 0); console.log(`${all} lines`); assert.ok(all <= MOST, `${all}: something has to go before more comes`);
});
