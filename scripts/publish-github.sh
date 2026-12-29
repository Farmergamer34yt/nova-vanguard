#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-v8.1.0}"
REPO_NAME="${2:-nova-vanguard}"

echo "============================================================"
echo "  NOVA VANGUARD — Build, Tag & Publish GitHub Release ($VERSION)"
echo "============================================================"

echo "[1/5] Building native binary locally..."
chmod +x build.sh scripts/*.sh
./build.sh

LOCAL_ASSET=""
if [ "$(uname -s)" = "Darwin" ] && [ -d "$ROOT/dist/Nova Vanguard.app" ]; then
  echo "[2/5] Packaging local macOS release archive (dist/NovaVanguard-macOS.zip)..."
  (cd "$ROOT/dist" && rm -f NovaVanguard-macOS.zip && ditto -c -k --sequesterRsrc --keepParent "Nova Vanguard.app" NovaVanguard-macOS.zip)
  LOCAL_ASSET="$ROOT/dist/NovaVanguard-macOS.zip"
elif [ "$(uname -s)" = "Linux" ] && [ -d "$ROOT/dist/NovaVanguard-Linux-x64" ]; then
  echo "[2/5] Packaging local Linux release archive (dist/NovaVanguard-Linux-x64.tar.gz)..."
  (cd "$ROOT/dist" && tar -czf NovaVanguard-Linux-x64.tar.gz NovaVanguard-Linux-x64)
  LOCAL_ASSET="$ROOT/dist/NovaVanguard-Linux-x64.tar.gz"
fi

echo "[3/5] Committing & pushing main + tag $VERSION..."
if [ ! -d ".git" ]; then
  git init -b main
fi
git add -A
if ! git diff --cached --quiet; then
  git commit -m "release($VERSION): Nova Vanguard — Planetary Descent & The Arcade Nexus"
fi

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    gh repo create "$REPO_NAME" --public --source=. --remote=origin --push
  else
    git push -u origin main
  fi

  git tag -f -a "$VERSION" -m "Nova Vanguard $VERSION — Cross-Platform Release"
  git push -f origin "$VERSION"

  echo "[4/5] Publishing GitHub Release $VERSION immediately..."
  if gh release view "$VERSION" >/dev/null 2>&1; then
    if [ -n "$LOCAL_ASSET" ]; then
      gh release upload "$VERSION" "$LOCAL_ASSET" --clobber
    fi
    gh release edit "$VERSION" --title "Nova Vanguard $VERSION" --latest
  else
    if [ -n "$LOCAL_ASSET" ]; then
      gh release create "$VERSION" "$LOCAL_ASSET" \
        --title "Nova Vanguard $VERSION" \
        --generate-notes \
        --latest
    else
      gh release create "$VERSION" \
        --title "Nova Vanguard $VERSION" \
        --generate-notes \
        --latest
    fi
  fi

  echo "[5/5] Triggering GitHub Pages docs deploy..."
  gh api -X PUT "repos/{owner}/{repo}/pages" -f build_type=workflow >/dev/null 2>&1 || true
  gh workflow run pages.yml >/dev/null 2>&1 || true

  echo ""
  echo "SUCCESS! Release $VERSION is LIVE on GitHub!"
  gh release view "$VERSION" --web || true
  echo "GitHub Actions is also compiling Linux x64, Windows x64, and macOS binaries and attaching them automatically."
  echo "Watch live CI runs with: gh run list"
else
  echo "Committed locally. Install/login to GitHub CLI (gh auth login) or push manually:"
  echo "  git push -u origin main && git tag -f $VERSION && git push -f origin $VERSION"
fi
