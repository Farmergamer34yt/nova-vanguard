#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERSION="${1:-v7.0.0}"
REPO_NAME="${2:-nova-vanguard}"

echo "============================================================"
echo "  STARFORGE: ECLIPSE — Build & Push Release ($VERSION)"
echo "============================================================"

echo "[1/4] Building native binary locally..."
chmod +x build.sh scripts/*.sh
./build.sh

echo "[2/4] Staging & committing all source, audio scores, sprites & docs..."
if [ ! -d ".git" ]; then
  git init -b main
fi
git add -A
if ! git diff --cached --quiet; then
  git commit -m "release($VERSION): Starforge Eclipse — Astral Eclipse Final Boss, Swarm Class, Cutscenes, Full Scores & Docs"
fi

echo "[3/4] Pushing main & tag $VERSION to GitHub..."
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    gh repo create "$REPO_NAME" --public --source=. --remote=origin --push
  else
    git push -u origin main
  fi

  # Move/create version tag to trigger full macOS + Linux + Windows GitHub Release builds!
  git tag -f -a "$VERSION" -m "Starforge: Eclipse $VERSION — Cross-Platform Release"
  git push -f origin "$VERSION"

  # Ensure GitHub Pages is configured & deploy the updated docs site!
  gh api -X PUT "repos/{owner}/{repo}/pages" -f build_type=workflow >/dev/null 2>&1 || true
  gh workflow run pages.yml >/dev/null 2>&1 || true

  echo ""
  echo "[4/4] SUCCESS!"
  echo "  -> Local build ready:    $ROOT/dist/"
  echo "  -> GitHub Actions CI:    Building macOS, Linux x64, and Windows x64 Release zips!"
  echo "  -> GitHub Pages Docs:    Deploying updated interactive Docs & Power-Up Lab!"
  echo ""
  echo "Watch live build status with: gh run list"
else
  echo "Committed locally. Push manually with:"
  echo "  git push -u origin main && git tag -f $VERSION && git push -f origin $VERSION"
fi
