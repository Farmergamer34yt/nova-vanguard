#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/NovaVanguard-Linux-x64"

echo "============================================================"
echo "  Building NOVA VANGUARD (Linux Native GTK3 + WebKit2GTK)"
echo "============================================================"

# Auto-detect webkit2gtk-4.1 (Ubuntu 24.04+) or fallback to webkit2gtk-4.0
if pkg-config --exists webkit2gtk-4.1; then
  WK_PKG="webkit2gtk-4.1"
elif pkg-config --exists webkit2gtk-4.0; then
  WK_PKG="webkit2gtk-4.0"
else
  echo "ERROR: libwebkit2gtk-4.1-dev (or 4.0) not found."
  echo "Install on Ubuntu/Debian: sudo apt-get install -y g++ pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev"
  echo "Install on Fedora:        sudo dnf install -y gcc-c++ pkgconfig gtk3-devel webkit2gtk4.1-devel"
  echo "Install on Arch:          sudo pacman -S gcc pkgconf gtk3 webkit2gtk-4.1"
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT/web" "$OUT/assets"

echo "[1/3] Compiling host/linux/main.cpp with $WK_PKG..."
g++ -O2 -std=c++17 "$ROOT/host/linux/main.cpp" \
  -o "$OUT/NovaVanguard" \
  $(pkg-config --cflags --libs gtk+-3.0 "$WK_PKG") -lpthread

echo "[2/3] Bundling web engine & 112 game assets..."
cp -R "$ROOT/src/"* "$OUT/web/"
cp -R "$ROOT/assets/"* "$OUT/assets/"

cat << 'EOF' > "$OUT/nova-vanguard.desktop"
[Desktop Entry]
Type=Application
Name=Nova Vanguard
Comment=Galactic Roguelike Odyssey
Exec=./NovaVanguard
Icon=./assets/icon/AppIcon.png
Categories=Game;ArcadeGame;
Terminal=false
EOF
chmod +x "$OUT/NovaVanguard"

echo "[3/3] Built: $OUT/NovaVanguard"
