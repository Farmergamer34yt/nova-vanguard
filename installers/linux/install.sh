#!/bin/bash
set -euo pipefail

# Universal Linux Installer (Works on Ubuntu, Debian, Fedora, Arch, Pop!_OS, SteamOS)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PREFIX="${HOME}/.local"
INSTALL_DIR="${PREFIX}/share/nova-vanguard-app"
BIN_DIR="${PREFIX}/bin"
APP_DIR="${PREFIX}/share/applications"
ICON_DIR="${PREFIX}/share/icons/hicolor/512x512/apps"

echo "Installing Nova Vanguard v9.1.0 to ${INSTALL_DIR}..."
rm -rf "$INSTALL_DIR"
mkdir -p "$INSTALL_DIR" "$BIN_DIR" "$APP_DIR" "$ICON_DIR"

cp "$SCRIPT_DIR/NovaVanguard" "$INSTALL_DIR/NovaVanguard"
cp -R "$SCRIPT_DIR/web" "$INSTALL_DIR/web"
cp -R "$SCRIPT_DIR/assets" "$INSTALL_DIR/assets"
chmod +x "$INSTALL_DIR/NovaVanguard"

ln -sf "$INSTALL_DIR/NovaVanguard" "$BIN_DIR/nova-vanguard"
cp "$INSTALL_DIR/assets/icon/AppIcon.png" "$ICON_DIR/nova-vanguard.png"

cat << EOF > "$APP_DIR/nova-vanguard.desktop"
[Desktop Entry]
Type=Application
Name=Nova Vanguard
GenericName=Galactic Roguelike & Rover Shooter
Comment=Orbital Galaga Roguelike + Contra 2D Rover Assault
Exec=${INSTALL_DIR}/NovaVanguard
Icon=nova-vanguard
Categories=Game;ArcadeGame;ActionGame;
Terminal=false
EOF

update-desktop-database "$APP_DIR" 2>/dev/null || true
echo ""
echo "Installed cleanly! Launch 'Nova Vanguard' from your Applications menu or run:"
echo "  ${BIN_DIR}/nova-vanguard"
