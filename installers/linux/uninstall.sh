#!/bin/bash
set -euo pipefail
PREFIX="${HOME}/.local"
rm -rf "${PREFIX}/share/nova-vanguard-app"
rm -f "${PREFIX}/bin/nova-vanguard"
rm -f "${PREFIX}/share/applications/nova-vanguard.desktop"
rm -f "${PREFIX}/share/icons/hicolor/512x512/apps/nova-vanguard.png"
update-desktop-database "${PREFIX}/share/applications" 2>/dev/null || true
echo "Nova Vanguard uninstalled. (Your save data in ~/.local/share/NovaVanguard/ was preserved.)"
