#!/usr/bin/env bash
# A release, made ready in a folder on the Mac that holds the keys: Windows' and Linux's apps from a run of release.yml,
# the Mac's built, signed and notarized here, all of them signed for the app's own updates, and the two files that
# installed copies read (raea 1's raea-app.json and this one's latest.json). It publishes nothing.
#
#   deploy/app/release.sh VERSION RUN FOLDER [TAG]     TAG: where it'll be put, vVERSION unless it's a candidate
# It wants APPLE_SIGNING_IDENTITY, APPLE_API_ISSUER, APPLE_API_KEY and APPLE_API_KEY_PATH, and for the updates
# TAURI_SIGNING_PRIVATE_KEY_PATH and TAURI_SIGNING_PRIVATE_KEY_PASSWORD.
set -euo pipefail
version=${1:?version, as 2.0.0} run=${2:?the run of release.yml} to=${3:?a folder} tag=${4:-v$1}
cd "$(dirname "$0")"
: "${APPLE_SIGNING_IDENTITY:?}" "${APPLE_API_KEY_PATH:?}" "${TAURI_SIGNING_PRIVATE_KEY_PATH:?}"
repo=${RAEA_REPO:-shinyobjectz/raea} target=${CARGO_TARGET_DIR:-$PWD/target}
mkdir -p "$to" && to=$(cd "$to" && pwd)
from=$(mktemp -d)
gh run download "$run" -R "$repo" -D "$from"
[ -x ffmpeg/ffmpeg ] || ./ffmpeg.sh ffmpeg
bun pack.mjs ffmpeg
bunx @tauri-apps/cli@2.13.1 build --bundles app --config "{\"version\":\"$version\"}"
app=$target/release/bundle/macos/raea.app
codesign --verify --deep --strict -R='anchor apple generic and identifier "io.raea.app"' "$app"
xcrun stapler validate "$app"
name=$to/raea-$version
ditto -c -k --keepParent "$app" "$name-macos-arm64.app.zip"
# without what a Mac adds to a file, which a tar elsewhere would leave beside it
COPYFILE_DISABLE=1 tar -czf "$name-macos-arm64.app.tar.gz" -C "$(dirname "$app")" raea.app
cp "$from"/app-Windows/nsis/*.exe "$name-windows-x86_64.app.exe"
cp "$from"/app-Linux/appimage/*.AppImage "$name-linux-x86_64.app.AppImage"
cp "$from"/app-Linux/deb/*.deb "$name-linux-x86_64.deb"
cd "$to"
for f in "raea-$version"-*; do
  case $f in *.sha256 | *.sig) continue ;; esac
  shasum -a 256 "$f" >"$f.sha256"
  case $f in *.zip) ;; *) bunx @tauri-apps/cli@2.13.1 signer sign "$f" >/dev/null ;; esac
done
bun -e '
const [version, repo, tag] = process.argv.slice(1), { statSync, readFileSync, writeFileSync } = require("node:fs");
const at = (f) => `https://github.com/${repo}/releases/download/${tag}/${f}`, name = (f) => `raea-${version}-${f}`;
const one = (f) => ({ url: at(name(f)), signature: readFileSync(name(f) + ".sig", "utf8") });
const zip = name("macos-arm64.app.zip"), save = (f, is) => writeFileSync(f, JSON.stringify(is, null, 2) + "\n");
save("raea-app.json", { version, url: at(zip), sha256: readFileSync(zip + ".sha256", "utf8").split(" ")[0], size: statSync(zip).size });
save("latest.json", { version, pub_date: new Date().toISOString(), platforms: {
  "darwin-aarch64": one("macos-arm64.app.tar.gz"),
  "windows-x86_64": one("windows-x86_64.app.exe"),
  "linux-x86_64": one("linux-x86_64.app.AppImage"),
  "linux-x86_64-deb": one("linux-x86_64.deb"),
} });' "$version" "$repo" "$tag"
ls -l
