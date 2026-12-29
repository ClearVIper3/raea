<p align="center">
  <a href="https://renderanything.ai"><img src=".github/readme/banner.webp" width="100%" alt="Make more. Learn faster. Videos, graphics and games, with your AI agent."></a>
</p>

<p align="center">
  <a href="https://renderanything.ai">renderanything.ai</a> ·
  <a href="#get-it">Install</a> ·
  <a href="#why-raea-2">Why raea 2</a> ·
  <a href="skills/raea/SKILL.md">What an agent reads</a> ·
  <a href="https://github.com/shinyobjectz/raea/releases">Releases</a>
</p>

**raea** is the Render Anything Engine: it makes videos, ads, motion graphics and games from code, on your own computer. Your AI agent writes the code and edits the footage, and you say what to change. It works with Claude Code, Codex, and anything else that can run a command.

The picture above is a film raea drew, 180 frames in 0.8 seconds. [This is all of its code](.github/readme/banner.tsx).

## Get it

Mac (Apple silicon) and Linux (x86_64):

```sh
curl -fsSL https://raea.io/install | sh
```

Windows 10 and 11, in PowerShell:

```powershell
irm https://raea.io/install.ps1 | iex
```

That adds the `raea` command, and a skill that tells your agent how to use it. Then ask your agent for something: *“Cut these clips into a 15-second ad with captions.”* It's free and needs no account. On Linux it uses the system's FFmpeg, and for music its sound: `sudo apt install ffmpeg libasound2t64 libpipewire-0.3-0`.

Coming from raea 0? [Read this first](#raea-1).

## What you do with it

<p align="center"><img src=".github/readme/app.webp" width="100%" alt="A project in raea: its videos side by side, each ready to play, comment on and approve"></p>

- **Give it footage, and cut by the words.** raea hears who says what, and your agent cuts by picking lines, not timecodes. No word is cut in half, and captions and pictures follow the words when the cut changes.
- **Make every version at once.** An opening, an offer or a size is a factor. Ten versions share one cut, so a change to it reaches all ten.
- **Comment on the picture.** `raea serve` opens your projects in a browser. Pause, point, and write. The agent answers each note with what it was and what it is now.
- **Watch it being made.** Open a project while your agent works on it, and it plays as it is now. A change shows a second or two later, while it plays, and only the parts it's in are made again.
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

## With your agent, or in what you're building

An agent that can run commands needs nothing more than the skill. For one that speaks MCP:

```sh
claude mcp add raea -- raea mcp     # Claude Code
codex mcp add raea -- raea mcp      # Codex
```

In your own product, call `raea render scene.tsx out.mp4`. Or render nothing: `raea page scene.tsx site` writes the film as a small website with the engine in it, which plays in Chrome, Edge and Safari from anywhere that serves files, and `raea page scene.tsx` opens it here and shows each change as you save it. A scene reads what differs from a table, so one file can make every size, offer and language. Approving, sharing and sending stay with a person.

## Why raea 2

raea 1 drew with React and [Bevy](https://bevyengine.org), a game engine in Rust. It could do a great deal, and most of it was in the way: two scenes to keep in step, a very large download, and a long manual that an agent had to read before it could start.

raea 2 starts again with one scene. Solid runs a component once and then changes only what moved, so a frame costs very little. React runs components again on every frame. Three.js draws it all, through your graphics chip, with no browser.

| | raea 1 | raea 2 |
|---|---|---|
| The same 10-second ad, start to finish | 5.3 s | **2.1 s** |
| The same ad again, with a line on its card changed | 5.5 s | **1.4 s** |
| Mac download | 328 MB | **53 MB** |

<sub>The ad is 1080 × 1920 at 30 frames a second: footage with a slow zoom, a caption for each word and a card. Each is the middle of three runs of the whole command on an M5 Pro, raea 0.2.0 against 2.0.0.</sub>

**There's no desktop app for raea 2.** raea turned out to be most useful with an agent, or inside something else, so that's what we work on. The work we'd done on an app is on the [`desktop-app`](https://github.com/shinyobjectz/raea/tree/desktop-app) branch, and the raea 1 app still runs.

## raea 1

Everything raea 1 was is on the [`raea-1`](https://github.com/shinyobjectz/raea/tree/raea-1) branch, and its releases can still be downloaded. raea 2 can't run a raea 1 project, because those are written in React. The installer puts raea 2 in raea 1's place and leaves your projects alone. To go back:

```sh
curl -fsSL https://raea.io/install | RAEA_VERSION=0.2.0 sh
```

Some things are only in raea 1: the desktop app, moving parts of a 3D scene by hand, the drag-and-drop timeline, Bevy plugins and Blender, playable ad exports, and searching your own folders and Apple Photos by picture.

## For teams

raea is free on your own computer. Teams who want to make, compare and approve in one place in the cloud can [ask for access](https://renderanything.ai).

## Work on raea

```sh
bun install
bun run check          # the format, the types and every test
bun sdk/cli.mjs help   # the raea command
bun sdk/cli.mjs serve ~/Movies/raea
```

It needs [Bun](https://bun.sh) and FFmpeg. [How raea is made](sdk/README.md) says what's in each folder. Found something wrong? [Tell us](https://github.com/shinyobjectz/raea/issues).

raea is under [FSL-1.1-ALv2](LICENSE): use it for anything but a competing product, and each version becomes Apache 2.0 after two years.
