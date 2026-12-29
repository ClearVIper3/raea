// raea as somebody installs it: raea itself, the packages it runs on without what nobody runs, Bun, and FFmpeg from the
// folder that's given. It goes in deploy/out/raea, as the installers at raea.io unpack it: bin/raea and share/raea.
//
//   bun deploy/engine/pack.mjs FFMPEG_FOLDER
import {
  chmodSync,
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const [ffmpeg] = process.argv.slice(2),
  here = import.meta.dir,
  repo = resolve(here, "../.."),
  out = join(repo, "deploy/out/raea"),
  to = join(out, "share/raea"),
  exe = process.platform === "win32" ? ".exe" : "";
if (!ffmpeg) throw new Error("bun deploy/engine/pack.mjs FFMPEG_FOLDER");
rmSync(out, { recursive: true, force: true });
mkdirSync(join(to, "bin"), { recursive: true });
mkdirSync(join(out, "bin"));
for (const f of [
  "sdk",
  "ui",
  "skills",
  "zoo",
  "package.json",
  "bun.lock",
  "tsconfig.json",
  "LICENSE",
])
  cpSync(join(repo, f), join(to, f), { recursive: true });
const got = Bun.spawnSync([process.execPath, "install", "--production", "--frozen-lockfile"], {
  cwd: to,
  stdio: ["ignore", "inherit", "inherit"],
});
if (!got.success) throw new Error("its packages couldn't be installed");

// what a shell would find them by, and what a Linux of another kind would run
for (const f of ["node_modules/.bin", "node_modules/@takumi-rs/core-linux-x64-musl"])
  rmSync(join(to, f), { recursive: true, force: true });
const packages = join(to, "node_modules"),
  system = `${process.platform}-${process.arch}`;
/** What of a package is never run here. */
const spare = {
  // one way of running a model is used, the one for a computer's own processor
  "onnxruntime-web": (f) =>
    /^(docs|lib|types)\//.test(f) ||
    (f.startsWith("dist/") &&
      !/^dist\/(ort\.node\.min\.m?js|ort-wasm-simd-threaded\.(wasm|mjs))$/.test(f)),
  "node-web-audio-api": (f) => f.endsWith(".node") && !f.includes(`.${system}`),
  three: (f) => /^(src|examples\/(?!jsm))/.test(f),
};
for (const [name, is] of Object.entries(spare))
  for (const f of readdirSync(join(packages, name), { recursive: true }))
    if (is(f.replaceAll("\\", "/")))
      rmSync(join(packages, name, f), { recursive: true, force: true });
for (const f of readdirSync(packages, { recursive: true }))
  if (/\.(map|md|markdown|flow)$|\.d\.[cm]?ts$/i.test(f))
    rmSync(join(packages, f), { force: true });

if (process.platform === "win32") {
  const raea = join(out, "bin/raea.exe"),
    line = ["rustc", "-O", "-C", "target-feature=+crt-static", join(here, "raea.rs"), "-o", raea];
  if (!Bun.spawnSync(line, { stderr: "inherit" }).success)
    throw new Error("raea.exe couldn't be made");
  cpSync(raea, join(to, "sdk/bin/raea.exe"));
} else cpSync(join(here, "raea.sh"), join(out, "bin/raea"));
writeFileSync(
  join(out, "README.txt"),
  "raea, the Render Anything Engine. Start with: raea help\nhttps://github.com/shinyobjectz/raea\n",
);
for (const [from, name] of [
  [process.execPath, "bun"],
  // a Linux has a package for it
  ...(process.platform === "linux"
    ? []
    : ["ffmpeg", "ffprobe"].map((name) => [join(ffmpeg, name + exe), name])),
]) {
  const at = join(to, "bin", `${name}${exe}`);
  cpSync(from, at, { dereference: true });
  chmodSync(at, 0o755);
}
/** A program or library of a Mac's, which Apple wants signed one by one. */
const runs = (f) =>
  statSync(f).isFile() && readFileSync(f).subarray(0, 4).toString("hex") === "cffaedfe";
if (process.env.APPLE_SIGNING_IDENTITY)
  for (const f of readdirSync(to, { recursive: true }).map((f) => join(to, f)))
    if (runs(f)) {
      const how = ["--force", "--options", "runtime", "--timestamp"],
        by = ["--entitlements", join(here, "entitlements.plist"), "-s"];
      const line = ["codesign", ...how, ...by, process.env.APPLE_SIGNING_IDENTITY, f];
      if (!Bun.spawnSync(line, { stderr: "inherit" }).success) throw new Error(`${f} isn't signed`);
    }
const size = readdirSync(to, { recursive: true })
  .map((f) => statSync(join(to, f)))
  .reduce((n, s) => n + (s.isFile() ? s.size : 0), 0);
console.log(`${Math.round(size / 1e6)} MB in ${out}`);
