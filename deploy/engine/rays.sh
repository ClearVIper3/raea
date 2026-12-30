#!/usr/bin/env bash
# What sdk/rays/rays.slang is for each chip, and a Mac's library that runs it on its own ray tracing.
#   deploy/engine/rays.sh code            writes sdk/rays/rays.metal and rays.wgsl, after a change to the Slang
#   deploy/engine/rays.sh same            whether they're what the Slang makes
#   deploy/engine/rays.sh library FOLDER  a Mac's rays.dylib, into FOLDER
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
at=$here/../../sdk/rays
if [ "${1:?code, same or library}" = library ]; then
  MACOSX_DEPLOYMENT_TARGET=14.0 clang++ -std=c++20 -O2 -fobjc-arc -shared -fvisibility=hidden "$here/rays.mm" -o "${2:?FOLDER}/rays.dylib" \
    -framework Metal -framework Foundation -install_name @loader_path/rays.dylib
  strip -x "$2/rays.dylib"
  exit
fi
work=$(mktemp -d)
trap 'rm -rf "${work:?}"' EXIT
v=2026.24.2
if [ -z "${SLANGC:-}" ]; then
  case "$(uname -s)" in
    Darwin) of=macos-aarch64 sum=e32ec16326f23a1fe707d8006c185497f74e85075645ecf87c628d7d7b1f362f ;;
    *) of=linux-x86_64 sum=3f44ec49175057f46ec4391d632c0ee32088e44c84b621694f744684cf39bafc ;;
  esac
  curl -fsSL --retry 5 "https://github.com/shader-slang/slang/releases/download/v$v/slang-$v-$of.tar.gz" -o "$work/slang.tar.gz"
  echo "$sum  $work/slang.tar.gz" | shasum -a 256 -c - >/dev/null
  tar -xzf "$work/slang.tar.gz" -C "$work"
  SLANGC=$work/bin/slangc
fi
make() { "$SLANGC" "$at/rays.slang" "${@:3}" -target "$1" -stage compute -line-directive-mode none -o "$work/$2"; }
make metal rays.metal -DCHIP -entry trace
for e in trace keep share show; do
  make wgsl "$e.wgsl" -entry "$e"
  { echo "//// $e" && cat "$work/$e.wgsl"; } >>"$work/rays.wgsl"
done
for f in rays.metal rays.wgsl; do
  if [ "$1" = same ]; then cmp "$work/$f" "$at/$f"; else cp "$work/$f" "$at/$f"; fi
done
