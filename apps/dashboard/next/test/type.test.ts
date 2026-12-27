import { expect, test } from "bun:test"
import { Glob } from "bun"

const src = `${import.meta.dir}/../src`
test("words come in the sizes next.css names: a page sets none of its own, nor the space between their lines", async () => {
  const own: string[] = []
  for (const f of new Glob("*.tsx").scanSync(src)) for (const m of (await Bun.file(`${src}/${f}`).text()).matchAll(/text-\[[\d.]+(?:px|rem|em)\]|text-(?:xs|sm|base|lg|xl|2xl)(?: [^"\s]+)* leading-(?:4|4\.5|5|5\.5|6)(?=[ "])/g)) own.push(`${f}: ${m[0]}`)
  // the page a skill is drawn on is a picture of a page
  expect(own).toEqual(["library.tsx: text-[10.5px]"])
})
