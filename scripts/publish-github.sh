#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-v8.2.0}"
REPO_NAME="${2:-nova-vanguard}"

echo "============================================================"
echo "  NOVA VANGUARD — Build Native Installer & Release ($VERSION)"
echo "============================================================"

LOCAL_ASSETS=()
if [ "$(uname -s)" = "Darwin" ]; then
  echo "[1/5] Building macOS .app + Drag-to-Applications .dmg Installer..."
  chmod +x build.sh scripts/*.sh
  ./scripts/build-macos-dmg.sh
  for f in "$ROOT"/dist/NovaVanguard-*-macOS-Installer.dmg "$ROOT/dist/NovaVanguard-macOS.zip"; do
    [ -f "$f" ] && LOCAL_ASSETS+=("$f")
  done
elif [ "$(uname -s)" = "Linux" ]; then
  echo "[1/5] Building Linux .deb Installer + Universal Tarball..."
  chmod +x build.sh scripts/*.sh
  ./scripts/build-linux-deb.sh
  for f in "$ROOT"/dist/nova-vanguard_*.deb "$ROOT/dist/NovaVanguard-Linux-x64.tar.gz"; do
    [ -f "$f" ] && LOCAL_ASSETS+=("$f")
  done
fi

echo "[2/5] Committing changes..."
if [ ! -d ".git" ]; then git init -b main; fi
git add -A
if ! git diff --cached --quiet; then
  git commit -m "release($VERSION): Nova Vanguard v8.2 — Native Installers (DMG, Setup.exe, DEB) & Bug Fixes"
fi

echo "[3/5] Pushing main & tag $VERSION..."
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    gh repo create "$REPO_NAME" --public --source=. --remote=origin --push
  else
    git push -u origin main
  fi
  git tag -f -a "$VERSION" -m "Nova Vanguard $VERSION — Native Cross-Platform Installers & Bug Fixes"
  git push -f origin "$VERSION"

  echo "[4/5] Publishing GitHub Release $VERSION with local installers..."
  if gh release view "$VERSION" >/dev/null 2>&1; then
    [ ${#LOCAL_ASSETS[@]} -gt 0 ] && gh release upload "$VERSION" "${LOCAL_ASSETS[@]}" --clobber
    gh release edit "$VERSION" --title "Nova Vanguard $VERSION" --latest
  else
    if [ ${#LOCAL_ASSETS[@]} -gt 0 ]; then
      gh release create "$VERSION" "${LOCAL_ASSETS[@]}" --title "Nova Vanguard $VERSION" --generate-notes --latest
    else
      gh release create "$VERSION" --title "Nova Vanguard $VERSION" --generate-notes --latest
    fi
  fi

  echo "[5/5] Triggering GitHub Pages docs deploy..."
  gh api -X PUT "repos/{owner}/{repo}/pages" -f build_type=workflow >/dev/null 2>&1 || true
  gh workflow run pages.yml >/dev/null 2>&1 || true

  echo ""
  echo "SUCCESS! Release $VERSION is LIVE on GitHub!"
  echo "GitHub Actions is compiling & attaching Windows Setup.exe, Linux .deb/.tar.gz, and macOS .dmg/.zip!"
  gh release view "$VERSION" --web || true
else
  echo "Committed locally. Push with: git push -u origin main && git tag -f $VERSION && git push -f origin $VERSION"
fi
