#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="9.2.0-campaign.1"
APP="$ROOT/dist/Nova Vanguard.app"
DMG="$ROOT/dist/NovaVanguard-${VERSION}-macOS-Installer.dmg"
ZIP="$ROOT/dist/NovaVanguard-macOS.zip"
STAGE="$ROOT/dist/_dmg_stage"

echo "============================================================"
echo "  Building NOVA VANGUARD v${VERSION} — macOS .dmg Installer"
echo "============================================================"

# Clean ALL stale older version DMGs & zips so old versions NEVER leak into a new release!
mkdir -p "$ROOT/dist"
rm -rf "$STAGE" "$ZIP" "$ROOT"/dist/NovaVanguard-*-macOS-Installer.dmg

# 1. Compile native Swift app bundle first
"$ROOT/scripts/build-macos.sh"

# 2. Build clean drag-to-Applications staging folder
mkdir -p "$STAGE"
cp -R "$APP" "$STAGE/Nova Vanguard.app"
ln -s /Applications "$STAGE/Applications"
cp "$ROOT/installers/macos/READ ME FIRST.txt" "$STAGE/READ ME FIRST.txt"

# 3. Create compressed read-only UDZO .dmg installer
echo "[DMG] Creating $DMG..."
hdiutil create \
  -volname "Nova Vanguard v${VERSION}" \
  -srcfolder "$STAGE" \
  -ov -format UDZO \
  "$DMG"

# 4. Also create macOS ZIP archive for seamless in-app auto-updater
echo "[ZIP] Creating $ZIP..."
(cd "$ROOT/dist" && ditto -c -k --sequesterRsrc --keepParent "Nova Vanguard.app" "NovaVanguard-macOS.zip")

rm -rf "$STAGE"
echo "[DONE] macOS Installer: $DMG"
echo "[DONE] Auto-Update ZIP: $ZIP"
