# Reports
A report is about posts and videos, so show them. It's Markdown, with three pieces that raea draws, each on a line of its own:
- `<Posts of="URL URL" />` puts posts side by side, with their pictures, whose they are and how they did. `<Posts opening="question" most="4" />` puts the best of one kind there.
- `<Compare by="opening" />` shows how each value of a factor does against each account's own usual.
- `<Idea title="A pet's day as breaking news" opening="relatable joke" of="URL URL">` is something to make, with the factors it's made of and the posts behind it. Under it, in two or three sentences: what's seen and said first, and why. Then `</Idea>`. Somebody can start it from there.

A link to a post that was looked up shows its picture and its numbers when it's pointed at. So don't write out what a piece already shows: no tables of views, no lists of links. Your words say what it means.

Start with the answer in two or three sentences, and the ideas right after it. Then what they rest on, a finding to a heading, each with the posts that show it. End with what isn't known, in a few lines. Somebody should have the gist in a minute.

Look at the pictures before you say what a post opens on. `raea learn --json` has every post that's sorted: `research` is on the space's matrix, and `proposed` waits for a person to add it. If the posts have something in common that no factor says, add it for them to decide on: a file in `factors/`, and its column in `research.csv`, both in the space's folder, and say so in the report.
