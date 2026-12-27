# raea 2

Films, ads and games written in Solid and Three.js, drawn without a browser. One file describes a whole film: page, footage, 3D and sound are all in one scene.

```tsx
import { film, ramp, useFrame } from "raea";
import clip from "./clip.mp4";

function Ad() {
  const frame = useFrame();
  return (
    <>
      <video src={clip} zoom={1.1} />
      <div style={{ position: "absolute", top: 200, left: 80, fontSize: 90, color: "white", opacity: ramp(frame(), 0, 10) }}>Hello</div>
    </>
  );
}
export default film({ width: 1080, height: 1920, frames: 90, view: Ad });
```

A game is the same thing with no length: `game({ width, height, view })`. `onFrame` moves it, `useKey`, `usePointer`, `onKey` and `onClick` hear the player, and `<model>` shows a `.glb`. Music and effects are files or Tone.js code: `music(8, (Tone) => …)`. `proofs/crates/game.tsx` has all of it.

```
raea render FILE.tsx OUT.mp4               a film to a video
raea render FILE.tsx OUT.png --at FRAME    one frame of it
raea play FILE.tsx --record KEYS           a film or a game in a window, keeping what the player did
raea render GAME.tsx OUT.mp4 --input KEYS  the game as it was played
```

| Part | What it does |
|---|---|
| `sdk/scene.ts` | Solid to one Three.js scene |
| `sdk/paint.ts` | Boxes, text and pictures to pixels, by Takumi |
| `sdk/footage.ts`, `sdk/model.ts` | Video and models in |
| `sdk/sound.ts`, `sdk/music.ts` | The mixer and its loudness, and Tone.js without a browser |
| `sdk/stage.ts`, `sdk/input.ts` | One frame at a time, with what the player did in it |
| `sdk/render.ts`, `sdk/play.ts` | The same stage to a file, or to a window and a speaker |
| `sdk/gpu.ts` | The graphics chip |
| `proofs/` | What it has been shown to do |

`bun install` is the whole setup, with FFmpeg on the path; `bun run check` checks it. A server needs no screen or speaker; `RAEA_VIDEO_DEVICE=/dev/dri/renderD128` reads and writes video on an Intel chip, with `intel-media-va-driver-non-free` and `libmfx-gen1.2` installed. This branch is an experiment and isn't released.
