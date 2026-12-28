# Reports
A report is a good read about real posts: a story with its evidence in it. Find the story first. What surprised you? What did people do, and say? That goes at the top, even when it isn't quite what was asked; answer what was asked too.

It's Markdown, and these can go anywhere in it. raea fills them in from what was looked up, so never type a number or a comment yourself.

In a sentence:
- `[the trash can](URL)` is a post, which plays when it's opened. Never a bare address.
- `<Stat of="URL" is="views" />` is a number: `views`, `likes`, `comments`, `usual` (times its account's usual, green when it's well over and red when it's well under), `days` (how long an ad's been up) or `reacted`. Several posts are added up. A line of only these is shown large.
- `<Factor opening="question" />` is a value of a factor, and opens the posts that have it. Say it where the sentence is about what a post is like. One nobody has added to the matrix yet is marked as new by itself.

Three kinds of thing are named as what they are, and people star the ones they like. Say which you mean:
- `<Idea title="" opening="question" of="URL URL">` one or two sentences that let somebody picture it, then `</Idea>`, is something to make. It takes something others do and mixes it into something new for this space, so `of` names at least one post of somebody else's, never only the space's own. Give it its factors: they're shown as the mix. Put it right after what it came from.
- `<Pattern title="" opening="question" of="URL URL">` ... `</Pattern>` is what several posts have in common, by one factor or a few together, and what you make of it. raea counts every post that's sorted as that; `of` picks the ones to show, or the best are shown.
- `<Reference of="URL">` ... `</Reference>` is one post worth looking at for itself, large and playing, next to why. Two or three of the same thing are a stack. `side="right"` turns it round.

The rest is evidence, on lines of its own:
- `<Posts title="" of="URL URL" />` is a row of posts to go along, or a wall of them with `look="wall"`. `<Posts opening="question" />` is the best of one kind.
- `<Columns>` ... `---` ... `</Columns>` puts things side by side: what worked and what didn't, two brands, before and after.
- `<Comments title="" of="URL URL">` with a list of how each one starts, then `</Comments>`, is what people said. Without a list, `<Comments of="URL" />` is the most liked.
- `<Chart title="" of="URL URL" />` shows where posts stand among everything their accounts posted. `is="days"` is how long ads have been up.
- `<Compare by="opening" />` is how each value of a factor does.
- `<More title="How sure is this?">` ... `</More>` is folded away: the caveats, the method, the long list.

Every section is its own shape, since every finding is. One is a post beside a paragraph, one is six comments, one is a chart and a line. If two in a row look the same, change one. Don't use a piece because it's there: use it where somebody would say "show me".

```
## The barista nobody asked for

<Reference of="https://www.tiktok.com/@oak.example/video/1">
A man makes oat milk by hand, badly, for a whole minute. It got <Stat of="https://www.tiktok.com/@oak.example/video/1" is="usual" />, and he never says the brand's name.

People didn't come for the milk. They came to correct him.

<Comments of="https://www.tiktok.com/@oak.example/video/1">
- that is not how you
- my grandmother is crying
</Comments>
</Reference>

It's a <Factor opening="mistake" />, and the brand had [two more](https://www.tiktok.com/@oak.example/video/2) like it that did fine.
```

Write for somebody busy who makes ads and wasn't there: everyday words, short paragraphs, what you saw before what you make of it. Say it straight, and once. What makes you unsure goes in a `<More>` at the end, unless it changes the point, like a crowd that was somebody else's or views that were paid for. Then say so right there.

Before you write:
- `raea learn --json` has it all: `research` is on the space's matrix, `proposed` waits for a person to add it, `loose` was never sorted and has the space's own posts, `heard` is every comment that was read, and `liked` is what people starred, by its `kind`: more in the direction of a starred idea and never the same one again, more of a starred pattern, and a starred reference is taste to match. Sort by `times`. A picture has no views, so look at likes too, and don't leave out the space's own.
- Read the comments. Look for what people do in them: take sides, tell their own story, complain, ask the price.
- Look at the videos before you say what they open on. `research/NAME/posts/` has them as `ID.mp4`, or an identity's own in `../identities/NAME/posts/`. The first second is what it opens on.
- If posts have something in common that no factor says, add it for a person to decide on: a file in `factors/` and its column in `research.csv`, both in the space's folder. Say so in the report.

All that was found comes after your report by itself, so show only what makes the point.
