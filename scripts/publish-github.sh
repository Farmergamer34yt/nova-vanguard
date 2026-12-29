#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-v8.2.1}"
REPO_NAME="${2:-nova-vanguard}"

echo "============================================================"
echo "  NOVA VANGUARD — Build Installer, Notes & Release ($VERSION)"
echo "============================================================"

LOCAL_ASSETS=()
if [ "$(uname -s)" = "Darwin" ]; then
  echo "[1/5] Building macOS .app + Drag-to-Applications .dmg Installer..."
  chmod +x build.sh scripts/*.sh installers/linux/*.sh
  ./scripts/build-macos-dmg.sh "$VERSION"
  for f in "$ROOT"/dist/NovaVanguard-*-macOS-Installer.dmg "$ROOT/dist/NovaVanguard-macOS.zip"; do
    [ -f "$f" ] && LOCAL_ASSETS+=("$f")
  done
elif [ "$(uname -s)" = "Linux" ]; then
  echo "[1/5] Building Linux .deb Installer + Universal Tarball..."
  chmod +x build.sh scripts/*.sh installers/linux/*.sh
  ./scripts/build-linux-deb.sh "$VERSION"
  for f in "$ROOT"/dist/nova-vanguard_*.deb "$ROOT/dist/NovaVanguard-Linux-x64.tar.gz"; do
    [ -f "$f" ] && LOCAL_ASSETS+=("$f")
  done
fi

echo "[2/5] Committing changes..."
if [ ! -d ".git" ]; then git init -b main; fi
git add -A
if ! git diff --cached --quiet; then
  git commit -m "release($VERSION): Nova Vanguard — Release Notes, All-OS Installers & Performance Fixes"
fi

echo "[3/5] Pushing main & tag $VERSION..."
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    gh repo create "$REPO_NAME" --public --source=. --remote=origin --push
  else
    git push -u origin main
  fi
  git tag -f -a "$VERSION" -m "Nova Vanguard $VERSION — Native Cross-Platform Installers & Performance Polish"
  git push -f origin "$VERSION"

  REPO_SLUG="$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || echo "Farmergamer34yt/$REPO_NAME")"
  NOTES_FILE="/tmp/nv_release_notes_${VERSION}.md"
  python3 "$ROOT/scripts/extract-release-notes.py" "$VERSION" "$REPO_SLUG" > "$NOTES_FILE"

  echo "[4/5] Publishing GitHub Release $VERSION with rich changelog notes..."
  if gh release view "$VERSION" >/dev/null 2>&1; then
    [ ${#LOCAL_ASSETS[@]} -gt 0 ] && gh release upload "$VERSION" "${LOCAL_ASSETS[@]}" --clobber
    gh release edit "$VERSION" --title "Nova Vanguard $VERSION" --notes-file "$NOTES_FILE" --latest
  else
    if [ ${#LOCAL_ASSETS[@]} -gt 0 ]; then
      gh release create "$VERSION" "${LOCAL_ASSETS[@]}" --title "Nova Vanguard $VERSION" --notes-file "$NOTES_FILE" --latest
    else
      gh release create "$VERSION" --title "Nova Vanguard $VERSION" --notes-file "$NOTES_FILE" --latest
    fi
  fi

  echo "[5/5] Triggering GitHub Pages docs deploy..."
  gh api -X PUT "repos/{owner}/{repo}/pages" -f build_type=workflow >/dev/null 2>&1 || true
  gh workflow run pages.yml >/dev/null 2>&1 || true

  echo ""
  echo "SUCCESS! Release $VERSION is LIVE on GitHub with full changelog notes!"
  echo "GitHub Actions is now compiling macOS .dmg, Windows Setup.exe, and Linux .deb"
  echo "and attaching them + rich changelog notes to $VERSION and ALL earlier releases!"
  gh release view "$VERSION" --web || true
else
  echo "Committed locally. Push with: git push -u origin main && git tag -f $VERSION && git push -f origin $VERSION"
fi
