// A report: what it's written in, and that nothing in it is shown that isn't so.
import { expect, test } from "bun:test";
import { amiss, finder, report } from "../../sdk/edit/report.ts";

test("a report is words, and pieces on lines of their own", () => {
  expect(
    report(`# What works

Two lines
of one thing.

1. First
   goes on
2. Second
   - under it

| Post | Views |
|---|---|
| a | 1 |

<Posts title="Dogs" of="https://a.example/1, https://a.example/2" />
<Compare by="opening" />

<Idea title="The news" opening="joke" of="tiktok-1">
Open on a dog.
</Idea>`),
  ).toEqual([
    { is: "head", level: 1, text: "What works" },
    { is: "text", text: "Two lines of one thing." },
    {
      is: "list",
      numbered: true,
      items: [
        { text: "First goes on", numbered: true, items: [] },
        {
          text: "Second",
          numbered: true,
          items: [{ text: "under it", numbered: false, items: [] }],
        },
      ],
    },
    {
      is: "table",
      rows: [
        ["Post", "Views"],
        ["a", "1"],
      ],
    },
    {
      is: "posts",
      title: "Dogs",
      of: ["https://a.example/1", "https://a.example/2"],
      where: {},
      most: 12,
    },
    { is: "compare", by: "opening" },
    {
      is: "idea",
      title: "The news",
      of: ["tiktok-1"],
      where: { opening: "joke" },
      text: "Open on a dog.",
    },
  ]);
  // what raea doesn't draw is never run, and is said to be wrong
  for (const x of ['<Script src="x" />', '<Idea title="a">\nno end', "<Posts of={evil()} />"])
    expect(report(x)[0].is).toBe("wrong");
  expect(report("<script>alert(1)</script>")[0]).toEqual({
    is: "text",
    text: "<script>alert(1)</script>",
  });
});

test("a post is found however its address was copied, and what isn't there is said", () => {
  const posts = [
      { id: "instagram-1", url: "https://www.instagram.com/p/Ab1/", factors: { opening: "joke" } },
      { id: "ads-7", url: "https://www.facebook.com/ads/library/?id=7", factors: {} },
    ],
    find = finder(posts);
  expect(find("https://instagram.com/p/Ab1?igsh=x")?.id).toBe("instagram-1");
  expect(find("https://www.facebook.com/ads/library/?id=7")?.id).toBe("ads-7");
  expect(find("https://www.facebook.com/ads/library/?id=8")).toBeUndefined();
  const known = {
    research: [posts[0]],
    proposed: { research: [posts[1]], meanings: {} },
    loose: [],
    meanings: {},
  };
  expect(
    amiss(
      '<Posts of="ads-7 instagram-1" />\n<Compare by="opening" />\n<Posts opening="joke" />',
      known,
    ),
  ).toEqual([]);
  expect(amiss(`<Idea title="Long" of="ads-7">\n${"word ".repeat(60)}\n</Idea>`, known)).toEqual([
    '<Idea title="Long"> says too much: one or two plain sentences, 240 letters',
  ]);
  expect(
    amiss(
      '<Posts of="https://a.example/x" />\n<Compare by="mood" />\n<Idea opening="sad">\n</Idea>\n<Chart />',
      known,
    ),
  ).toHaveLength(5);
});
