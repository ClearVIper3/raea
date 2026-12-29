// The app that was just built, put on this computer as anyone would and used: it opens, its page answers, a film is made
// with nothing but what it holds, and closing it ends all of it. A photograph of the screen is left with what was built.
//
//   bun deploy/app/try.mjs [--over OLD_INSTALLER.exe] [--app FILE]     --over: raea 1 is here first, on Windows
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { over, app: given } = parseArgs({
    options: { over: { type: "string" }, app: { type: "string" } },
  }).values,
  target = process.env.CARGO_TARGET_DIR ?? join(import.meta.dir, "target"),
  bundle = join(target, "release/bundle"),
  home = join(homedir(), ".raea"),
  system = process.platform;
const run = (cmd, args, more = {}) => {
  const did = spawnSync(cmd, args, { encoding: "utf8", timeout: 600_000, ...more });
  assert.equal(did.status, 0, `${cmd} ${args.join(" ")}: ${did.error ?? did.stderr}${did.stdout}`);
  return did.stdout;
};
const made = (folder, end) => {
  const at = join(bundle, folder);
  return join(
    at,
    readdirSync(at).find((f) => f.endsWith(end)),
  );
};
/** What it says once it says something, or a failure after as long as it may take. */
async function within(what, seconds, is) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await Bun.sleep(250)) {
    const got = await is();
    if (got) return got;
  }
  throw new Error(`${what}: not in ${seconds} seconds`);
}

/** Puts it on this computer, and says what starts it. */
function installed() {
  if (given) return given;
  if (system === "darwin") return join(bundle, "macos/raea.app/Contents/MacOS/raea-app");
  if (system === "linux") {
    // its package says what it needs, so nothing else is put here first
    run("sudo", ["apt-get", "install", "-yq", made("deb", ".deb")]);
    return "/usr/bin/raea-app";
  }
  const local = process.env.LOCALAPPDATA,
    was = join(local, "Programs/raea");
  if (over) {
    run(over, ["/S"]);
    assert(existsSync(join(was, "raea/bin/raea.exe")), "raea 1 isn't where it was");
    mkdirSync(join(home, "local-cloud"), { recursive: true });
    writeFileSync(join(home, "local-cloud/kept"), "a project of theirs");
  }
  run(made("nsis", ".exe"), ["/S"]);
  if (over) {
    assert(!existsSync(join(was, "raea/bin/raea.exe")), "raea 1 is still there");
    assert.equal(readFileSync(join(home, "local-cloud/kept"), "utf8"), "a project of theirs");
    console.log("it took raea 1's place, and left what was made in it");
  }
  // over raea 1 it goes in the folder that had, and alone in one of its own
  const key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\raea";
  const [, at] = /REG_SZ\s+"?([^"\r\n]+)/.exec(run("reg", ["query", key, "/v", "InstallLocation"]));
  return join(at, "raea-app.exe");
}

function photograph() {
  if (process.env.RAEA_APP_HIDDEN) return;
  const to = join(bundle, "try.png");
  if (system === "darwin") spawnSync("screencapture", ["-x", to]);
  else if (system === "linux") spawnSync("import", ["-window", "root", to]);
  else
    spawnSync("powershell", [
      "-Command",
      `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $p = New-Object System.Drawing.Bitmap $b.Width, $b.Height; [System.Drawing.Graphics]::FromImage($p).CopyFromScreen(0, 0, 0, 0, $p.Size); $p.Save('${to}')`,
    ]);
}

async function used(program) {
  const app = spawn(program, [], { stdio: ["ignore", "pipe", "pipe"] }),
    said = { stdout: "", stderr: "" },
    ended = new Promise((r) => app.once("exit", r)),
    open = join(home, "open.json");
  for (const to of Object.keys(said)) app[to].on("data", (d) => (said[to] += d));
  try {
    const { url } = await within("it opens", 120, () => {
      if (app.exitCode !== null) throw new Error(`it ended, with ${app.exitCode}`);
      return existsSync(open) && JSON.parse(readFileSync(open, "utf8"));
    });
    await within("its window shows its page", 60, () => /^open/m.test(said.stdout));
    const at = mkdtempSync(join(tmpdir(), "raea-try-")),
      raea = join(home, "raea-2", system === "win32" ? "raea.cmd" : "raea");
    writeFileSync(
      join(at, "hello.tsx"),
      `import { film } from "raea";
export default film({ width: 640, height: 360, frames: 60, view: () => <div style={{ "font-size": "60px", color: "white" }}>Hello</div> });
`,
    );
    const t = performance.now();
    run(raea, ["render", "hello.tsx", "hello.mp4"], { cwd: at, shell: system === "win32" });
    assert(existsSync(join(at, "hello.mp4")), "it made no film");
    console.log(
      `it opened its window, and made a film in ${((performance.now() - t) / 1000).toFixed(1)} s`,
    );
    await Bun.sleep(5000); // its page is drawn by then
    photograph();
    app.kill();
    await ended;
    await within("all of it ends", 15, () =>
      fetch(url).then(
        () => false,
        () => true,
      ),
    );
    console.log("it closed, and left nothing running");
  } catch (e) {
    photograph();
    const logs = {
      darwin: "Library/Logs/io.raea.app",
      linux: ".local/share/io.raea.app/logs",
      win32: "AppData/Local/io.raea.app/logs",
    }[system];
    const log = join(homedir(), logs, "raea.log");
    const its = existsSync(log) ? readFileSync(log, "utf8") : "it has no log";
    throw new Error(`${e.message}\n${said.stderr}\n${its}`);
  } finally {
    app.kill("SIGKILL");
  }
}
await used(installed());
