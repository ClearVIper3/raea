// The page's looks are one system. What's written here is what app.css says at its top, so a new size, weight, corner or
// gap has to be decided on, and can't creep in.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const ui = new URL("../../ui/", import.meta.url),
  css = readFileSync(new URL("app.css", ui), "utf8"),
  views = readdirSync(ui)
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => [f, readFileSync(new URL(f, ui), "utf8")]),
  // how a property is given, wherever it is, less what the tokens themselves say
  given = (...names) =>
    [...css.slice(css.indexOf("::selection")).matchAll(/^\s+([a-z-]+): ([^;]+);/gm)]
      .filter(([, name]) => names.includes(name))
      .map(([, , value]) => value.replace(" !important", ""));
const strays = (l, ok) => [...new Set(l.filter((v) => !ok(v)))];

test("five kinds of words, and three weights", () => {
  assert.deepEqual(
    strays(given("font"), (v) => /^(inherit|var\(--(title|head|text|note|figure)\))$/.test(v)),
    [],
  );
  assert.deepEqual(
    strays(given("font-size"), (v) => /^calc\(var\(--size\)/.test(v)),
    [],
    "a size comes with its kind of words; only a logo's letter goes by the logo",
  );
  assert.deepEqual(
    strays(given("font-weight"), (v) => ["400", "500", "600"].includes(v)),
    [],
  );
});

test("one scale of space and one set of corners", () => {
  const steps = [0, 1, 2, 4, 6, 8, 12, 16, 24, 32, 48];
  assert.deepEqual(
    strays(
      given("gap").flatMap((v) => v.split(" ")),
      (v) => steps.includes(Number.parseFloat(v)),
    ),
    [],
  );
  const corners = [...new Set(given("border-radius").filter((v) => /^\d/.test(v) && v !== "0"))];
  assert.deepEqual(
    corners.sort(),
    ["3px", "4px", "8px"],
    "a corner within a corner, and no others",
  );
});

test("nothing is built twice", () => {
  for (const [file, text] of views) {
    if (file === "parts.tsx") continue;
    for (const kind of ["main", "ghost", "chip", "say", "search", "thumb", "part", "top"])
      assert.ok(
        !new RegExp(`<(button|form|header|section)[^>]*class="${kind}"`, "s").test(text),
        `${file} makes its own .${kind}: parts.tsx has one`,
      );
  }
});

test("no style is left over from something that's gone", () => {
  const all = views.map(([, t]) => t).join("\n"),
    used = (c) => new RegExp(`\\b${c}\\b`).test(all),
    named = [
      ...css
        .replace(/\/\*.*?\*\/|url\([^)]*\)/gs, "")
        .matchAll(/\.([a-z][a-z0-9]*)(?=[\s:.,){>\[])/g),
    ].map((m) => m[1]);
  assert.deepEqual(
    // a factor's place, where a video stands and how a post did are worked out
    strays(named, (c) => used(c) || /^(t\d|unmade|review|badly)$/.test(c)),
    [],
  );
});
