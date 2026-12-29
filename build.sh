#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OS="$(uname -s)"
if [ "$OS" = "Darwin" ]; then
  exec "$ROOT/scripts/build-macos.sh"
elif [ "$OS" = "Linux" ]; then
  exec "$ROOT/scripts/build-linux.sh"
else
  echo "On Windows, run PowerShell: .\scripts\build-windows.ps1"
  exit 1
fi
