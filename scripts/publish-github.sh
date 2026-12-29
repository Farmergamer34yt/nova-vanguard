#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

REPO_NAME="${1:-nova-vanguard}"
VISIBILITY="${2:-public}"

echo "============================================================"
echo "  Publishing NOVA VANGUARD to GitHub ($REPO_NAME)"
echo "============================================================"

if [ ! -d ".git" ]; then
  git init -b main
fi

git add -A
if ! git diff --cached --quiet; then
  git commit -m "feat: Nova Vanguard v6.1 cross-platform release (macOS, Linux, Windows + Docs)"
fi

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! git remote get-url origin >/dev/null 2>&1; then
    echo "Creating GitHub repository '$REPO_NAME' ($VISIBILITY) and pushing..."
    gh repo create "$REPO_NAME" "--$VISIBILITY" --source=. --remote=origin --push
  else
    echo "Pushing to existing origin..."
    git push -u origin main
  fi

  # Tag v6.1.0 to trigger GitHub Actions multi-OS release builds (macOS, Linux, Windows)!
  if ! git rev-parse "v6.1.0" >/dev/null 2>&1; then
    git tag -a "v6.1.0" -m "Nova Vanguard v6.1.0 — Cross-Platform Release"
    git push origin "v6.1.0"
  fi

  echo ""
  echo "SUCCESS! Your GitHub repo is live:"
  gh repo view --web || true
  echo "GitHub Actions is now automatically building macOS, Linux, and Windows binaries + Docs!"
else
  echo "Git initialized & committed locally in $ROOT."
  echo ""
  echo "To push to GitHub:"
  echo "  Option A (GitHub CLI — fastest):"
  echo "    brew install gh && gh auth login"
  echo "    ./scripts/publish-github.sh $REPO_NAME $VISIBILITY"
  echo ""
  echo "  Option B (Manual Remote):"
  echo "    1. Create an empty repo named '$REPO_NAME' on https://github.com/new"
  echo "    2. Run:"
  echo "       git remote add origin https://github.com/YOUR_USERNAME/$REPO_NAME.git"
  echo "       git push -u origin main"
  echo "       git tag v6.1.0 && git push origin v6.1.0"
fi
