<p align="center">
  <a href="https://renderanything.ai"><img src=".github/readme/banner.webp" width="100%" alt="Make more. Learn faster. Videos, graphics and games, with your AI agent."></a>
</p>

<p align="center">
  <a href="https://renderanything.ai">renderanything.ai</a> ·
  <a href="#get-it">Download</a> ·
  <a href="#why-raea-2">Why raea 2</a> ·
  <a href="skills/raea/SKILL.md">What an agent reads</a> ·
  <a href="https://github.com/shinyobjectz/raea/releases">Releases</a>
</p>

**raea** is the Render Anything Engine: an app where your AI agent makes videos, ads, motion graphics and games, and you say what to change. It runs on your own computer, with the Claude, ChatGPT or Gemini you already pay for, or a free model.

The picture above is a film raea drew, 180 frames in 0.8 seconds. [This is all of its code](.github/readme/banner.tsx).

## Get it

| | Download | |
|---|---|---|
| **Mac**, Apple silicon | [raea for Mac](https://raea.io/download/mac) | 88 MB |
| **Windows** 10 and 11 | [raea for Windows](https://raea.io/download/windows) | 78 MB |
| **Linux**, x86_64 | [raea for Linux](https://raea.io/download/linux) | 155 MB, or 84 MB as a `.deb` |

Open it, choose an AI, and say what you want to make. The app is free and needs no account.

Coming from raea 0.1? The app moves you to this one, and [your projects stay as they are](#raea-1).

## What you do with it

<p align="center"><img src=".github/readme/app.webp" width="100%" alt="A project in raea: its videos side by side, each ready to play, comment on and approve"></p>

- **Give it footage, and cut by the words.** raea hears who says what, and your agent cuts by picking lines, not timecodes. No word is cut in half, and captions and pictures follow the words when the cut changes.
- **Make every version at once.** An opening, an offer or a size is a factor. Ten versions share one cut, so a change to it reaches all ten.
- **Comment on the picture.** Pause, point, and write. The agent answers each note with what it was and what it is now.
- **See what works.** Watch what others in your field post, find what their best ones have in common, and use that in the next brief.
- **Set up a workflow.** Do the research, make the draft and stop for your approval, every Monday if you like.

## A film is code

One file has the words, the footage, the 3D and the sound, all in the same scene:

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

It's [Solid](https://www.solidjs.com) and [Three.js](https://threejs.org), which agents already write well. A game is the same thing with no length.

## With your own agent

raea's window has Claude Code, Codex, OpenCode, Gemini, Kimi and Qwen in it. To work from one of them outside it instead, open **Settings**, then **Work on it from elsewhere**. That adds raea to Claude Code or Codex, or gives you the lines for anything else that speaks MCP. The agent makes and changes things while you watch in the window. Approving, sharing and sending stay with you.

## Why raea 2

raea 1 drew with React and [Bevy](https://bevyengine.org), a game engine in Rust. It could do a great deal, and most of it was in the way: two scenes to keep in step, a very large download, and a long manual that an agent had to read before it could start.

raea 2 starts again with one scene. Solid runs a component once and then changes only what moved, so a frame costs very little. React runs components again on every frame. Three.js draws it all, through your graphics chip, with no browser.

| | raea 1 | raea 2 |
|---|---|---|
| The same 10-second ad, start to finish | 5.3 s | **2.1 s** |
| Mac download | 600 MB | **88 MB** |
| Windows download | 512 MB | **78 MB** |

<sub>The ad is 1080 × 1920 at 30 frames a second: footage with a slow zoom, a caption for each word and a card. Each is the middle of three runs of the whole command on an M5 Pro, raea 0.2.0 against 2.0.0. Downloads are the app, 0.1.16 against 2.0.0.</sub>

## raea 1

Everything raea 1 was is on the [`raea-1`](https://github.com/shinyobjectz/raea/tree/raea-1) branch, and its releases can still be downloaded. raea 2 can't open a raea 1 project, because those are written in React. It lists them in Settings and plays the videos you made, and never changes them.

Some things are only in raea 1: moving parts of a 3D scene by hand, the drag-and-drop timeline, Bevy plugins and Blender, playable ad exports, and searching your own folders and Apple Photos by picture.

## Plans

The app is free, with everything it makes on your own computer. [Pro and Studio](https://raea.io/pricing/) add review links for clients, backup, publishing and research, at the same prices as before. Teams who want to work in one place in the cloud can [ask for access](https://renderanything.ai).

## Work on raea

```sh
bun install
bun run check          # the format, the types and every test
bun sdk/cli.mjs help   # the raea command
bun sdk/cli.mjs serve ~/Movies/raea
```

It needs [Bun](https://bun.sh) and FFmpeg. [How raea is made](sdk/README.md) says what's in each folder. Found something wrong? [Tell us](https://github.com/shinyobjectz/raea/issues).

raea is under [FSL-1.1-ALv2](LICENSE): use it for anything but a competing product, and each version becomes Apache 2.0 after two years.
