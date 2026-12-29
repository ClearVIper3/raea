#!/usr/bin/env bash
# The FFmpeg raea carries, in FOLDER: LGPL, with nothing of anyone else's in it but what's named here. A Mac's is built
# from FFmpeg's own release and writes H.264 with the Mac's own chip. Windows' was built the same way by raea 1's
# tools/release/ffmpeg-win.sh, whose source is published beside it. A Linux has a package for it, so raea carries none there.
#   deploy/engine/ffmpeg.sh FOLDER
set -euo pipefail
to=$(mkdir -p "${1:?FOLDER}" && cd "$1" && pwd)
v=9.0.2
work=$(mktemp -d)
trap 'rm -rf "${work:?}"' EXIT
cd "$work"
has() { echo "$1  $2" | shasum -a 256 -c - >/dev/null || { echo "$2 isn't the file it was" >&2; exit 1; }; }
case "$(uname -s)" in
Darwin)
  curl -fsSL --retry 5 -o src.tar.xz "https://ffmpeg.org/releases/ffmpeg-$v.tar.xz"
  has 8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e src.tar.xz
  tar -xJf src.tar.xz
  cd "ffmpeg-$v"
  ./configure --disable-autodetect --disable-debug --disable-doc --disable-ffplay --disable-network \
    --enable-videotoolbox --enable-audiotoolbox --enable-zlib --extra-cflags=-mmacosx-version-min=14.0 \
    --extra-ldflags=-mmacosx-version-min=14.0 >/dev/null
  make -j"$(sysctl -n hw.ncpu)" >/dev/null 2>&1
  strip ffmpeg ffprobe
  cp ffmpeg ffprobe "$to/"
  ;;
*)
  name=ffmpeg-$v-lgpl-win64
  curl -fsSL --retry 5 -O "https://github.com/shinyobjectz/raea/releases/download/tools-ffmpeg-$v-lgpl/$name.zip"
  curl -fsSL --retry 5 -O "https://github.com/shinyobjectz/raea/releases/download/tools-ffmpeg-$v-lgpl/$name.zip.sha256"
  sha256sum -c "$name.zip.sha256"
  "$SYSTEMROOT/System32/tar.exe" -xf "$name.zip"
  cp "$name"/bin/* "$to/"
  ;;
esac
