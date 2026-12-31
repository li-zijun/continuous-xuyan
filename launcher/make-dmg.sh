#!/usr/bin/env bash
# Build a self-contained, zero-local-path drag-to-Applications macOS DMG for GitHub Releases.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd -P)"
OUT_DIR="${1:-$ROOT/dist-release}"
VERSION="${VERSION:-1.0.0}"

mkdir -p "$OUT_DIR"
APP_PATH="$(OUT_DIR="$OUT_DIR" bash ./build.sh --portable | tail -n 1)"

# Guard: ensure no local home directory path leaked into the portable Info.plist
if grep -q "/Users/" "$APP_PATH/Contents/Info.plist"; then
  echo "ERROR: Local user path detected in portable Info.plist!" >&2
  exit 1
fi

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/yanxu-dmg.XXXXXXXX")"
trap 'rm -rf -- "$STAGE"' EXIT

ditto --norsrc --noextattr "$APP_PATH" "$STAGE/Continuous 研序.app"
ln -s /Applications "$STAGE/Applications"

DMG_PATH="$OUT_DIR/Continuous-Yanxu-${VERSION}-macOS-$(uname -m).dmg"
rm -f "$DMG_PATH"
hdiutil create \
  -volname "Continuous 研序" \
  -srcfolder "$STAGE" \
  -ov -format UDZO \
  "$DMG_PATH"

printf 'DMG ready: %s\n' "$DMG_PATH"
