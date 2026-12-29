#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="${1:-8.2.1}"
VERSION="${VERSION#v}"
APP="$ROOT/dist/Nova Vanguard.app"
DMG="$ROOT/dist/NovaVanguard-${VERSION}-macOS-Installer.dmg"
ZIP="$ROOT/dist/NovaVanguard-macOS.zip"
STAGE="$ROOT/dist/_dmg_stage"

echo "============================================================"
echo "  Building NOVA VANGUARD v${VERSION} — macOS .dmg Installer"
echo "============================================================"

"$ROOT/scripts/build-macos.sh"

rm -rf "$STAGE" "$DMG" "$ZIP"
mkdir -p "$STAGE"
cp -R "$APP" "$STAGE/Nova Vanguard.app"
ln -s /Applications "$STAGE/Applications"
cp "$ROOT/installers/macos/READ ME FIRST.txt" "$STAGE/READ ME FIRST.txt"

echo "[DMG] Creating $DMG..."
DMG_OK=0
for ATTEMPT in 1 2 3; do
  rm -f "$DMG"
  if hdiutil create -volname "Nova Vanguard v${VERSION}" -srcfolder "$STAGE" -fs HFS+ -ov -format UDZO "$DMG"; then
    DMG_OK=1
    break
  fi
  echo "[DMG] Attempt $ATTEMPT hit busy resource, retrying in 3s..."
  sleep 3
done
if [ "$DMG_OK" -ne 1 ]; then
  echo "ERROR: hdiutil create failed after 3 attempts."
  exit 1
fi

echo "[ZIP] Creating $ZIP..."
(cd "$ROOT/dist" && ditto -c -k --sequesterRsrc --keepParent "Nova Vanguard.app" "NovaVanguard-macOS.zip")

rm -rf "$STAGE"
echo "[DONE] macOS Installer: $DMG"
echo "[DONE] Auto-Update ZIP: $ZIP"
