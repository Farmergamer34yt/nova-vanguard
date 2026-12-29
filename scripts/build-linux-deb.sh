#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="9.2.0"
ARCH="$(dpkg --print-architecture 2>/dev/null || echo amd64)"
SRC_DIST="$ROOT/dist/NovaVanguard-Linux-x64"
DEB_STAGE="$ROOT/dist/_deb_stage"
DEB_OUT="$ROOT/dist/nova-vanguard_${VERSION}_${ARCH}.deb"

echo "============================================================"
echo "  Building NOVA VANGUARD v${VERSION} — Linux .deb Installer"
echo "============================================================"

# Clean ALL stale older .deb / .tar.gz files first!
mkdir -p "$ROOT/dist"
rm -rf "$DEB_STAGE" "$ROOT"/dist/nova-vanguard_*.deb "$ROOT/dist/NovaVanguard-Linux-x64.tar.gz"

# 1. Build Linux native binary
"$ROOT/scripts/build-linux.sh"

cp "$ROOT/installers/linux/install.sh" "$SRC_DIST/install.sh"
cp "$ROOT/installers/linux/uninstall.sh" "$SRC_DIST/uninstall.sh"
chmod +x "$SRC_DIST/install.sh" "$SRC_DIST/uninstall.sh"

# 2. Assemble Debian package tree
mkdir -p "$DEB_STAGE/DEBIAN" \
         "$DEB_STAGE/usr/lib/nova-vanguard" \
         "$DEB_STAGE/usr/bin" \
         "$DEB_STAGE/usr/share/applications" \
         "$DEB_STAGE/usr/share/icons/hicolor/512x512/apps"

cp "$SRC_DIST/NovaVanguard" "$DEB_STAGE/usr/lib/nova-vanguard/NovaVanguard"
cp -R "$SRC_DIST/web" "$DEB_STAGE/usr/lib/nova-vanguard/web"
cp -R "$SRC_DIST/assets" "$DEB_STAGE/usr/lib/nova-vanguard/assets"
chmod 755 "$DEB_STAGE/usr/lib/nova-vanguard/NovaVanguard"

ln -s /usr/lib/nova-vanguard/NovaVanguard "$DEB_STAGE/usr/bin/nova-vanguard"
cp "$SRC_DIST/assets/icon/AppIcon.png" "$DEB_STAGE/usr/share/icons/hicolor/512x512/apps/nova-vanguard.png"

cat << 'EOF' > "$DEB_STAGE/usr/share/applications/nova-vanguard.desktop"
[Desktop Entry]
Type=Application
Name=Nova Vanguard
GenericName=Retro Roguelike Arcade Multiverse
Comment=Orbital Assault, Contra Rover Worlds & Project Labyrinth
Exec=/usr/bin/nova-vanguard
Icon=nova-vanguard
Categories=Game;ArcadeGame;ActionGame;
Terminal=false
EOF

INSTALLED_KB="$(du -sk "$DEB_STAGE/usr" | awk '{print $1}')"
cat << EOF > "$DEB_STAGE/DEBIAN/control"
Package: nova-vanguard
Version: ${VERSION}
Section: games
Priority: optional
Architecture: ${ARCH}
Installed-Size: ${INSTALLED_KB}
Depends: libgtk-3-0t64 | libgtk-3-0, libwebkit2gtk-4.1-0 | libwebkit2gtk-4.0-37, xdg-utils
Maintainer: Nova Vanguard Team <noreply@github.com>
Homepage: https://farmergamer34yt.github.io/nova-vanguard/
Description: Nova Vanguard — Retro Roguelike Arcade Multiverse
 Three full retro roguelike game modes in one native desktop app:
 Orbital Assault, Planetary Descent (Contra 2D Rover), and Project Labyrinth.
EOF

cat << 'EOF' > "$DEB_STAGE/DEBIAN/postinst"
#!/bin/sh
set -e
update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
EOF

cat << 'EOF' > "$DEB_STAGE/DEBIAN/postrm"
#!/bin/sh
set -e
update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
EOF
chmod 755 "$DEB_STAGE/DEBIAN/postinst" "$DEB_STAGE/DEBIAN/postrm"

dpkg-deb --build --root-owner-group "$DEB_STAGE" "$DEB_OUT"
rm -rf "$DEB_STAGE"
(cd "$ROOT/dist" && tar -czf NovaVanguard-Linux-x64.tar.gz NovaVanguard-Linux-x64)

echo "[DONE] Linux Debian Installer: $DEB_OUT"
echo "[DONE] Universal Tarball:      $ROOT/dist/NovaVanguard-Linux-x64.tar.gz"
