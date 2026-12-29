#!/usr/bin/env bash
# The last raea 1 for a Mac, to have beside raea 2: under its own name and identity, and with nowhere to look for a newer
# one, or it would put raea 2 in its own place. Nothing else in it changes. APPLE_SIGNING_IDENTITY signs it ("-" to try).
#
#   deploy/app/raea1.sh raea-0.1.16-macos-arm64.app.zip FOLDER
set -euo pipefail
zip=${1:?its zip} to=${2:?a folder} by=${APPLE_SIGNING_IDENTITY:?}
mkdir -p "$to"
ditto -x -k "$zip" "$to"
app="$to/raea 1.app"
mv "$to/raea.app" "$app"
plist=$app/Contents/Info.plist
for name in CFBundleName CFBundleDisplayName; do plutil -replace $name -string "raea 1" "$plist"; done
plutil -replace CFBundleIdentifier -string io.raea.app1 "$plist"
plutil -remove RaeaUpdateURL "$plist"
# a program keeps what it's allowed, and the ones inside are signed as they were
[ "$by" = - ] && time=--timestamp=none || time=--timestamp
codesign --force --options runtime $time --preserve-metadata=entitlements -s "$by" "$app/Contents/MacOS/raea-window"
codesign --force --options runtime $time -s "$by" "$app"
codesign --verify --deep --strict "$app"
