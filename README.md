<p align="center">
  <a href="https://renderanything.ai"><img src=".github/readme/banner.webp" width="100%" alt="Render Anything. Make more. Learn faster. Videos, graphics and games, with your AI agent."></a>
</p>

<p align="center">
  <a href="#get-it"><b>Install</b></a> ·
  <a href="https://renderanything.ai">Website</a> ·
  <a href="https://renderanything.ai/docs">Guide</a> ·
  <a href="https://renderanything.ai/4k-render-benchmark">Benchmark</a> ·
  <a href="https://github.com/shinyobjectz/raea/releases">Releases</a>
</p>

**Render Anything makes videos, ads, motion graphics and games on your own computer.** Your AI agent does the editing, and you say what to change. The engine and its command are called `raea`.

The picture above is a film it drew: 180 frames in 0.8 seconds, from [one file of code](.github/readme/banner.tsx).

## Get it

Mac (Apple silicon) and Linux (x86_64):

```sh
curl -fsSL https://raea.io/install | sh
```

Windows 10 and 11, in PowerShell:

```powershell
irm https://raea.io/install.ps1 | iex
```

It's free and needs no account. Claude Code, Codex and other agents that can run a command learn how to use it from the skill that comes with it. Then ask for something:

> Cut these clips into a 15-second ad with captions. Try three openings, in 9:16 and 1:1.

Linux uses the system's FFmpeg, and its sound for music: `sudo apt install ffmpeg libasound2t64 libpipewire-0.3-0`. Used raea before? [See what changed](#coming-from-raea-1).

## Every version, in one place

<p align="center"><img src=".github/readme/app.webp" width="100%" alt="24 versions of an ad for a made-up drink in one grid: four openings, two lengths and three shapes, with one playing and a comment beside it"></p>

`raea serve` opens your work in the browser.

- **Cut by the words.** raea hears who says what. Your agent picks lines, not timecodes, and captions follow when the cut changes.
- **One cut, every version.** Openings, offers, lengths and sizes share it, so one change reaches them all.
- **Comment on the picture.** Pause, point and write. Your agent answers with what it was and what it is now.
- **See what works.** Find what the best posts in your field have in common, and put it in the next brief.

## Fast where campaigns are slow

<p align="center"><img src=".github/readme/speed.png" width="100%" alt="Making all 12 ads: Render Anything 36.5 seconds, the next fastest tool 2 minutes 55. Changing the price in all 12: 7.9 seconds, and 2 minutes 55."></p>

Campaigns repeat themselves: the same footage under a different opening or price. Render Anything makes each part once and uses it in every ad that has it, so it draws 2,062 of the campaign's 12,084 frames. For one ad on its own there's nothing to share, and it ties with the next fastest at about 15.5 seconds.

These are from an M5 Pro. Ours are the middle of three runs, and the other tool's are from one. [The full benchmark](https://renderanything.ai/4k-render-benchmark) has all four tools and how they were measured.

## A film is code

Words, footage, 3D and sound go in one scene, written in [Solid](https://www.solidjs.com) and [Three.js](https://threejs.org), which agents already know. A game is the same thing with no length.

<p align="center"><img src=".github/readme/oranges.webp" width="420" alt="An orange grows into the middle of the picture under the words Fresh on Monday"></p>

<details>
<summary><b>All of its code</b></summary>

```tsx
import { film, spring, useFrame } from "raea";

function Oranges() {
  const frame = useFrame();
  const up = () => spring(frame() / 30);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, background: "#ffe3c2" }} />
      <perspectiveCamera position={[0, 0.4, 6]} lookAt={[0, 0, 0]} args={[40]} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[3, 5, 4]} intensity={3} />
      <mesh scale={up()}>
        <sphereGeometry args={[1.2, 64, 64]} />
        <meshStandardMaterial color="#ff7a1a" roughness={0.45} />
      </mesh>
      <div style={{ position: "absolute", top: 90, width: 1080, textAlign: "center", fontSize: 100, opacity: up() }}>
        Fresh on Monday
      </div>
    </>
  );
}

export default film({ width: 1080, height: 1080, fps: 30, frames: 90, view: Oranges });
```

</details>

```sh
raea render scene.tsx ad.mp4          # a video
raea render scene.tsx ad.mp4 --all    # every version of it
raea page scene.tsx                   # in your browser, following each change as you save
raea page scene.tsx site              # a small website that plays it, with nothing rendered
raea play game.tsx                    # a game, in a window
```

It draws with your graphics chip and needs no browser. On a Mac, and on Linux with Intel graphics, video stays on the chip from the footage to the finished file. Elsewhere it goes by way of FFmpeg, which is slower.

## Use it with an agent, or in your product

For an agent that speaks MCP:

```sh
claude mcp add raea -- raea mcp     # Claude Code
codex mcp add raea -- raea mcp      # Codex
```

In your own product, call `raea render`. A scene can read its text, prices and sizes from a table, so one file makes them all. Approving, sharing and sending stay with a person.

Teams who want to make, compare and approve together in the cloud can [ask for access](https://renderanything.ai).

## Coming from raea 1

raea 2 is written again from the start, and it's smaller and faster: the Mac download is 55 MB instead of 328, and the same 10-second ad takes 2.1 seconds instead of 5.3.

It can't run raea 1 projects, which are written in React. The installer puts raea 2 in raea 1's place and leaves your projects alone. To go back:

```sh
curl -fsSL https://raea.io/install | RAEA_VERSION=0.2.0 sh
```

Some things are only in raea 1: the desktop app, moving parts of a 3D scene by hand, the drag-and-drop timeline, Bevy plugins and Blender, playable ad exports, and searching your own folders and Apple Photos by picture. Its code is on the [`raea-1`](https://github.com/shinyobjectz/raea/tree/raea-1) branch.

## Work on it

```sh
bun install
bun run check          # the format, the types and every test
bun sdk/cli.mjs help   # the raea command
```

It needs [Bun](https://bun.sh) and FFmpeg. [How raea is made](sdk/README.md) says what's in each folder. Found something wrong? [Tell us](https://github.com/shinyobjectz/raea/issues).

The licence is [FSL-1.1-ALv2](LICENSE): use it for anything but a competing product, and each version becomes Apache 2.0 after two years.
