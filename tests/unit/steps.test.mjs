// A workflow: what can be asked for, the steps it goes through, whose turn it is, and what holds it up.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { command } from "../../sdk/edit/commands.ts";
import { open } from "../../sdk/edit/project.ts";
import { SAY } from "../../sdk/edit/say.ts";
import { carry, flow } from "../../sdk/edit/steps.ts";

const root = mkdtempSync(join(tmpdir(), "raea-steps-")),
  at = join(root, "garden/spring"),
  put = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
after(() => rmSync(root, { recursive: true, force: true }));
put(
  "workflow/products/talk.md",
  `---
name: Talking video
group: Video
makes: Somebody talking to camera
path: [film, look, client, sizes]
differs: [opening, body]
---
Sound like a person.

## Form
- What should they say? (long, needed): In your words
- Footage (files, needed)
- First size (9:16 | 1:1, usually 9:16)
- Due (date)

## What it never does
Shout.
`,
);
put("workflow/products/still.md", "---\nname: Picture\npath: [draw, look]\n---\n");
put(
  "workflow/steps/film.md",
  "---\nname: Edit it\nsays: Editing\nskills: [cutting]\n---\nMake one size first.\n",
);
put("workflow/steps/draw.md", "---\nname: Draw it\n---\n");
put("workflow/steps/look.md", "---\nname: Look at it\nby: ann\nsays: Ready to look at\n---\n");
put("workflow/steps/client.md", "---\nname: Client\nby: client\nsays: With the client\n---\n");
put("workflow/steps/sizes.md", "---\nname: Make the sizes\n---\nEvery other size.\n");
put("skills/cutting.md", "---\nname: Cutting\n---\nCut in the pauses.\n");
put("skills/manners.md", "---\nname: Manners\n---\nBe kind.\n");
put("garden/space.md", "---\nname: Garden\n---\n");
put("garden/spring/brief.md", "---\nname: Spring\nproduct: talk\n---\nTell them it's spring.\n");
open(join(root, "garden/raea.db"), at).close();
const ask = (name, args = [], person) => command(name, args, person ? { person } : {}, at),
  carried = async () => {
    const p = open(join(root, "garden/raea.db"), at);
    try {
      return await carry(p);
    } finally {
      p.close();
    }
  };

test("a product's form is a list in its page, and the rest of the page is what raea is told", () => {
  const [, talk] = flow(root).products;
  assert.deepEqual(
    talk.form.map(({ name, kind, of, needed, usual }) => [name, kind, of.length, needed, usual]),
    [
      ["What should they say?", "long", 0, true, undefined],
      ["Footage", "files", 0, true, undefined],
      ["First size", "one", 2, false, "9:16"],
      ["Due", "date", 0, false, undefined],
    ],
  );
  assert.equal(talk.text, "Sound like a person.\n\n## What it never does\nShout.");
});

test("raea is told its own part, and only the skills that part names or nobody does", async () => {
  const says = SAY.brief(await ask("brief"));
  assert.match(says, /## What it is\nSound like a person/);
  assert.match(
    says,
    /## Your part of it now: Edit it\nMake one size first\.\n\nAfter this: Look at it\./,
  );
  assert.match(says, /Cut in the pauses/);
  assert.match(says, /Be kind/);
});

test("a question holds the work until a person answers it", async () => {
  const { edits } = await ask("ask", ["Which", "shop?"]);
  assert.equal(await carried(), false);
  assert.equal((await ask("stage")).at, "film");
  await assert.rejects(ask("step", [], "ann"), /a question isn't answered/);
  await ask("answer", [`${edits[0].id}`, "The one by the river"], "ann");
  assert.match(
    SAY.brief(await ask("brief")),
    /asked: "Which shop\?"\n +ann: "The one by the river"/,
  );
});

test("it goes on to whoever is next, who alone hands it on", async () => {
  assert.equal(await carried(), false, "the next is a person's");
  assert.equal((await ask("stage")).at, "look");
  await assert.rejects(ask("step"), /goes on by itself/);
  await assert.rejects(ask("step", [], "bob"), /waiting for ann/);
  await ask("step", [], "ann");
  assert.equal((await ask("stage")).at, "client");
  assert.doesNotMatch(SAY.brief(await ask("brief")), /Cut in the pauses/);
  // anyone here can say what the client said
  await ask("step", [], "bob");
  assert.equal((await ask("stage")).at, "sizes");
  assert.equal(await carried(), false);
  assert.equal((await ask("stage")).at, undefined);
});

test("a person sends it back to any step, and an undo takes that back", async () => {
  await ask("step", ["film"], "ann");
  assert.equal((await ask("stage")).at, "film");
  await assert.rejects(ask("step", ["draw"], "ann"), /no step draw: film, look, client, sizes/);
  const last = (await ask("log")).at(-1).id;
  await ask("undo", [`${last}`], "ann");
  assert.equal((await ask("stage")).at, undefined);
});

test("one that was only described has no steps, and can still ask", async () => {
  put("garden/other/brief.md", "Anything.");
  const other = join(root, "garden/other");
  await command("ask", ["What for?"], {}, other);
  const s = await command("stage", [], {}, other);
  assert.deepEqual([s.product, s.path, s.asks.length], [undefined, [], 1]);
  await assert.rejects(
    command("step", [], { person: "ann" }, other),
    /isn't one of the workspace's products/,
  );
});

test("the drawing puts a shared step under the products that share it, and nothing on top of anything", async () => {
  const { tree } = await import("../../ui/tree.ts"),
    product = (name, path) => ({
      name,
      title: name,
      text: "",
      group: "g",
      makes: "",
      path,
      form: [],
      differs: [],
    }),
    step = (name, by = "raea") => ({
      name,
      title: name,
      text: "",
      by,
      says: "",
      skills: [],
      ready: [],
      to: [],
    }),
    { spots, lines, backs } = tree({
      products: [
        product("a", ["film", "cut", "look"]),
        product("b", ["cut", "look"]),
        product("c", ["find"]),
      ],
      steps: [step("film"), step("cut"), step("look", "sam"), step("find")],
    }),
    at = (id) => spots.find((s) => s.id === id);
  assert.equal(at("cut").x, (at("product/a").x + at("product/b").x) / 2);
  assert.ok(at("cut").y > at("film").y);
  for (const s of spots)
    for (const o of spots)
      if (s !== o)
        assert.ok(
          Math.abs(s.x - o.x) >= (s.w + o.w) / 2 || s.y >= o.y + o.h || o.y >= s.y + s.h,
          `${s.id} on ${o.id}`,
        );
  assert.equal(lines.length, 3);
  assert.deepEqual(
    backs.map((b) => [b.from, b.to]),
    [["look", "cut"]],
  );
});

test("a report is handed in, commented on and approved like a video", async () => {
  const { videosOf } = await import("../../sdk/edit/review.ts"),
    dir = join(root, "hand", "in"),
    sam = { person: "sam" };
  put("hand/space.md", "---\nname: Hand\n---\n");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "brief.md"), "---\nname: In\n---\nFind out.\n");
  writeFileSync(join(dir, "report.md"), "# It works\n");
  const { id } = await command("made", ["report.md"], {}, dir),
    stands = () => {
      const p = open(join(root, "hand", "raea.db"), dir),
        [v] = videosOf(p);
      p.close();
      return v.standing;
    };
  assert.equal(stands(), "review");
  await command("approve", [`r${id}`], sam, dir);
  assert.equal(stands(), "approved");
  await command("note", ["0", "Say which posts"], { ...sam, on: `r${id}` }, dir);
  assert.equal(stands(), "changes");
  await assert.rejects(command("made", ["cut.mp4"], {}, dir), /rendered/);
});
