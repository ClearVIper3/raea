#!/usr/bin/env bash
# A release, made ready in a folder on the Mac that holds the keys: Windows' and Linux's from a run of release.yml, and
# the Mac's packed, signed and seen by Apple here. It publishes nothing.
#
#   deploy/engine/release.sh VERSION RUN FOLDER
# It wants APPLE_SIGNING_IDENTITY, APPLE_API_ISSUER, APPLE_API_KEY and APPLE_API_KEY_PATH.
set -euo pipefail
version=${1:?version, as 2.0.0} run=${2:?the run of release.yml} to=${3:?a folder}
cd "$(dirname "$0")/../.."
: "${APPLE_SIGNING_IDENTITY:?}" "${APPLE_API_KEY_PATH:?}"
mkdir -p "$to" && to=$(cd "$to" && pwd)
from=$(mktemp -d)
trap 'rm -rf "${from:?}"' EXIT
gh run download "$run" -R "${RAEA_REPO:-shinyobjectz/raea}" -D "$from" -n windows-x86_64 -n linux-x86_64
cp "$(find "$from" -name '*.zip')" "$to/raea-$version-windows-x86_64.zip"
cp "$(find "$from" -name '*.tar.gz')" "$to/raea-$version-linux-x86_64.tar.gz"
[ -x deploy/out/ffmpeg/ffmpeg ] || deploy/engine/ffmpeg.sh deploy/out/ffmpeg
bun deploy/engine/pack.mjs deploy/out/ffmpeg
ditto -c -k --keepParent deploy/out/raea "$from/mac.zip"
xcrun notarytool submit "$from/mac.zip" --wait --key "$APPLE_API_KEY_PATH" --key-id "$APPLE_API_KEY" --issuer "$APPLE_API_ISSUER" | tee "$from/said"
grep -q "status: Accepted" "$from/said"
# without what a Mac adds to a file, which a tar elsewhere would leave beside it
COPYFILE_DISABLE=1 tar -czf "$to/raea-$version-macos-arm64.tar.gz" -C deploy/out raea
cd "$to"
for f in "raea-$version"-*.zip "raea-$version"-*.tar.gz; do shasum -a 256 "$f" >"$f.sha256"; done
ls -l
