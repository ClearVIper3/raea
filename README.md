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

`node sdk/cli.mjs render FILE.tsx OUT.mp4` renders it; `OUT.png --at FRAME` is one frame.

| Part | What it does |
|---|---|
| `sdk/scene.ts` | Solid to one Three.js scene |
| `sdk/footage.ts`, `sdk/sound.ts` | Files in through FFmpeg, as textures and as Web Audio |
| `sdk/gpu.ts`, `sdk/render.ts` | The graphics chip, and a film to a file |
| `host/` | Rust: HTML and CSS to pixels |
| `proofs/` | What it has been shown to do |

Build the host with `cargo build --release` in `host/` and copy the library to `host/raea-host.node`. This branch is an experiment and isn't released.
