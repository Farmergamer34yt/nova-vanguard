#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/dist/Nova Vanguard.app"
CONTENTS="$APP/Contents"
MACOS="$CONTENTS/MacOS"
RES="$CONTENTS/Resources"

echo "============================================================"
echo "  Building NOVA VANGUARD (macOS Native Swift App)"
echo "============================================================"

rm -rf "$APP"
mkdir -p "$MACOS" "$RES/web" "$RES/assets"

cp "$ROOT/host/macos/Info.plist" "$CONTENTS/Info.plist"
cp "$ROOT/assets/icon/AppIcon.icns" "$RES/AppIcon.icns"
cp "$ROOT/assets/icon/AppIcon.png" "$RES/AppIcon.png"
cp -R "$ROOT/src/"* "$RES/web/"
cp -R "$ROOT/assets/"* "$RES/assets/"

if command -v swiftc >/dev/null 2>&1 && xcode-select -p >/dev/null 2>&1; then
  echo "[1/3] Compiling native Swift host (AVAudioEngine + Dual-Deck Crossfader)..."
  swiftc -swift-version 5 -O \
    -framework Cocoa -framework WebKit -framework AVFoundation \
    "$ROOT/host/macos/AppHost.swift" \
    -o "$MACOS/NovaVanguard"
else
  echo "[1/3] Swift toolchain not detected — installing native JXA NSSound host..."
  cp "$ROOT/host/macos/fallback_launcher.js" "$RES/fallback_launcher.js"
  cat << 'EOF' > "$MACOS/NovaVanguard"
#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"
RES_DIR="$(cd "$DIR/../Resources" && pwd)"
exec /usr/bin/osascript -l JavaScript "$RES_DIR/fallback_launcher.js" "$RES_DIR/web/index.html" "$RES_DIR" "$RES_DIR/AppIcon.png"
EOF
  chmod +x "$MACOS/NovaVanguard"
fi

echo "[2/3] Applying local ad-hoc code signature..."
xattr -cr "$APP" 2>/dev/null || true
codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || true

echo "[3/3] Built: $APP"
