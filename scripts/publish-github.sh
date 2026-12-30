#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-v9.2.0}"
VER_NUM="${VERSION#v}"
REPO_NAME="${2:-nova-vanguard}"

echo "============================================================"
echo "  NOVA VANGUARD — Build Native Installer & Release ($VERSION)"
echo "============================================================"

LOCAL_ASSETS=()
if [ "$(uname -s)" = "Darwin" ]; then
  echo "[1/5] Building macOS .app + Drag-to-Applications .dmg Installer (cleaning old DMGs)..."
  chmod +x build.sh scripts/*.sh installers/linux/*.sh
  ./scripts/build-macos-dmg.sh
  # Upload ONLY exact current version DMG + Auto-Update ZIP (never stale older DMGs!)
  EXACT_DMG="$ROOT/dist/NovaVanguard-${VER_NUM}-macOS-Installer.dmg"
  EXACT_ZIP="$ROOT/dist/NovaVanguard-macOS.zip"
  [ -f "$EXACT_DMG" ] && LOCAL_ASSETS+=("$EXACT_DMG")
  [ -f "$EXACT_ZIP" ] && LOCAL_ASSETS+=("$EXACT_ZIP")
elif [ "$(uname -s)" = "Linux" ]; then
  echo "[1/5] Building Linux .deb Installer + Universal Tarball..."
  chmod +x build.sh scripts/*.sh installers/linux/*.sh
  ./scripts/build-linux-deb.sh
  EXACT_DEB="$ROOT/dist/nova-vanguard_${VER_NUM}_amd64.deb"
  EXACT_TGZ="$ROOT/dist/NovaVanguard-Linux-x64.tar.gz"
  [ -f "$EXACT_DEB" ] && LOCAL_ASSETS+=("$EXACT_DEB")
  [ -f "$EXACT_TGZ" ] && LOCAL_ASSETS+=("$EXACT_TGZ")
fi

echo "[2/5] Committing changes..."
if [ ! -d ".git" ]; then git init -b main; fi
git add -A
if ! git diff --cached --quiet; then
  git commit -m "release($VERSION): Nova Vanguard $VERSION — Echoes of the Past Campaign, Squad Interludes, Illustrated Cutscenes, Mode Visual Glow-Ups & Bug Fixes"
fi

echo "[3/5] Pushing main & tag $VERSION..."
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    gh repo create "$REPO_NAME" --public --source=. --remote=origin --push
  else
    git push -u origin main
  fi
  git tag -f -a "$VERSION" -m "Nova Vanguard $VERSION"
  git push -f origin "$VERSION"

  echo "[4/5] Publishing GitHub Release $VERSION with rich RELEASE_NOTES.md..."
  NOTES_FLAG=(--generate-notes)
  if [ -f "$ROOT/RELEASE_NOTES.md" ]; then
    NOTES_FLAG=(--notes-file "$ROOT/RELEASE_NOTES.md")
  fi

  if gh release view "$VERSION" >/dev/null 2>&1; then
    [ ${#LOCAL_ASSETS[@]} -gt 0 ] && gh release upload "$VERSION" "${LOCAL_ASSETS[@]}" --clobber
    gh release edit "$VERSION" --title "Nova Vanguard $VERSION" "${NOTES_FLAG[@]}" --latest
  else
    if [ ${#LOCAL_ASSETS[@]} -gt 0 ]; then
      gh release create "$VERSION" "${LOCAL_ASSETS[@]}" --title "Nova Vanguard $VERSION" "${NOTES_FLAG[@]}" --latest
    else
      gh release create "$VERSION" --title "Nova Vanguard $VERSION" "${NOTES_FLAG[@]}" --latest
    fi
  fi

  echo "[5/5] Triggering GitHub Pages docs deploy..."
  gh api -X PUT "repos/{owner}/{repo}/pages" -f build_type=workflow >/dev/null 2>&1 || true
  gh workflow run pages.yml >/dev/null 2>&1 || true

  echo ""
  echo "SUCCESS! Release $VERSION is LIVE on GitHub with full notes!"
  echo "GitHub Actions is now building & attaching Windows (Setup.exe + .zip), Linux (.deb + .tar.gz), and macOS (.dmg + .zip)!"
  echo "Watch live CI runs: gh run list"
else
  echo "Committed locally. Push manually with: git push -u origin main && git tag -f $VERSION && git push -f origin $VERSION"
fi
