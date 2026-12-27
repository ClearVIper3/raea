---
name: raea
description: Edit footage and make videos, motion graphics and games in code, with the raea command.
---
Footage is cut by its words, on the command line. What's drawn over it is a scene: a `.tsx` file in Solid and Three.js.

`raea add clips/*.mp4` starts a project, `raea.db`. A transcript goes beside its clip, as `clip.words.json`: `[{ text, from, to }]` in seconds (or `start_ms`, `end_ms`).
`raea words` gives every word a number, and they are what you cut by: `raea keep 212-240`, `raea remove 218`. `raea cut` shows the result. A word in the wrong place: `raea fix 218 --at 4.2-4.6`. `raea seen dog` finds what's in the picture, and when: `raea keep s2:31.5-35`. `raea help` has the rest.

```tsx
import { Captions, Cut, During, film } from "raea";
export default film({ width: 1080, height: 1920, fps: 30, view: () => (
  <>
    <Cut />
    <Captions>{(line) => <div style={{ position: "absolute", bottom: 400, width: 1080, textAlign: "center", fontSize: 64, color: "#fff" }}>{line.text}</div>}</Captions>
    <During of="230-240"><Offer /></During>
  </>
) });
```

- `raea help scene` shows everything a scene can do. `<Cut>` frames the footage on whoever is talking, unless `hold` says otherwise.
- Tie things to words, never to a time: `<During of="230-240">`, or `"230-"` to the end of that shot. They move with the edit, and `raea check` says when their words have been cut.
- Inside `<During>`, `useFrame()()` counts from 0. Draw from that alone, so a frame is the same every time.
- Before you change a cut, see why it is so: `raea why 0:14`. What a person decided stays, unless their note asks for it.
- For each note in `raea notes`: make the edit with `--note N`, then `raea answer N "what you did"`.
- Before you send it: `raea check scene.tsx`, then `raea render scene.tsx out.mp4`. Look at frames (`raea render scene.tsx a.png --at 0:14`), and keep it: `raea version NAME scene.tsx`.
- For a rule you'd apply twice, about words, people, things or writing on screen, write a small automation: `raea help use` shows how.
