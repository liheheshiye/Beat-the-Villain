#!/usr/bin/env bash
# Push this repo to GitHub (run on a machine where you are logged in to GitHub).
#
#   chmod +x tools/mirror-to-github.sh
#   ./tools/mirror-to-github.sh
#   ./tools/mirror-to-github.sh git@github.com:liheheshiye/Beat-the-Villain.git
#
set -euo pipefail
GITHUB_URL="${1:-https://github.com/liheheshiye/Beat-the-Villain.git}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if git remote get-url github >/dev/null 2>&1; then
  git remote set-url github "$GITHUB_URL"
else
  git remote add github "$GITHUB_URL"
fi
git push -u github main
if git show-ref --verify --quiet refs/heads/cursor/pi-signin-266b; then
  git push github cursor/pi-signin-266b || true
fi
echo "Pushed main (and cursor/pi-signin-266b if present) to $GITHUB_URL"