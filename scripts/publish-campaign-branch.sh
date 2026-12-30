#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

BRANCH="${1:-campaign-beta}"

echo "============================================================"
echo "  NOVA VANGUARD — Build & Push Secondary Test Branch ($BRANCH)"
echo "  (Does NOT overwrite main or publish a public release!)"
echo "============================================================"

if [ ! -d ".git" ]; then
  git init -b main
fi

echo "[1/4] Switching to secondary branch '$BRANCH'..."
git checkout -B "$BRANCH"

echo "[2/4] Building local test app..."
chmod +x build.sh scripts/*.sh installers/linux/*.sh
./build.sh

echo "[3/4] Committing Echoes of the Past Campaign Beta test build..."
git add -A
if ! git diff --cached --quiet; then
  git commit -m "feat(campaign-beta): v9.2.0-campaign.2: Fix double cutscenes, restore updater.js, add X2 Fighter & Vanguard Waves, Boss Overrides & Next-Beat Handoff"
fi

echo "[4/4] Pushing ONLY to origin/$BRANCH (main stays untouched)..."
if git remote get-url origin >/dev/null 2>&1; then
  git push -u origin "$BRANCH"
  echo ""
  echo "SUCCESS! Secondary branch '$BRANCH' is live on GitHub!"
  echo "  -> GitHub Actions is building macOS, Windows & Linux TEST ARTIFACTS on branch '$BRANCH' (no public Release)."
  echo "  -> Return to stable main anytime with: git checkout main"
else
  echo "Committed locally on branch '$BRANCH' (no git remote configured yet)."
fi
