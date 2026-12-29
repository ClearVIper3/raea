#!/usr/bin/env bash
# The app for a Linux: a .deb, and an AppImage for every other. What makes the AppImage asks each program inside which
# libraries it needs, and stops at one that needs none, so those are put in once it has asked.
set -euo pipefail
cd "$(dirname "$0")"
export NO_STRIP=true APPIMAGE_EXTRACT_AND_RUN=1 ARCH=x86_64
tauri() { bunx @tauri-apps/cli@2.13.1 build --bundles "$1"; }
tauri deb
aside=$(mktemp -d)
while read -r f; do
  if [ "$(head -c 4 "$f" | tail -c 3)" = ELF ] && ! ldd "$f" >/dev/null 2>&1; then
    echo "put in after: $f"
    mkdir -p "$aside/$(dirname "$f")" && mv "$f" "$aside/$f"
  fi
done < <(find raea -type f -size +8k)
tauri appimage
cd target/release/bundle/appimage
cp -a "$aside/raea/." "$(dirname "$(find raea.AppDir -type d -name node_modules -prune | head -1)")/"
cp -a "$aside/raea/." ../../../../raea/
made=$(ls ./*.AppImage)
rm -f "${made:?}"
pack=$(find .. "$HOME/.cache/tauri" -name 'linuxdeploy-plugin-appimage*.AppImage' 2>/dev/null | head -1)
chmod +x "$pack"
LDAI_OUTPUT=$made "$pack" --appdir raea.AppDir
ls -l
