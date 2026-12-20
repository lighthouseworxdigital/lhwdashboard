#!/bin/bash
# Build, test, push backend/Code.gs to the Apps Script project "LWX Data Link",
# and point the existing web app deployment at a new version (same /exec URL).
#
# One-time setup (see CLAUDE.md > Deploying the backend):
#   npm install -g @google/clasp
#   clasp login
#   ./deploy.sh --link <scriptId>     # clones the project into backend/gas/
#
# Then every time:  ./deploy.sh "what changed"
set -euo pipefail
cd "$(dirname "$0")"
GAS=gas

if [ "${1:-}" = "--link" ]; then
  [ -n "${2:-}" ] || { echo "usage: ./deploy.sh --link <scriptId>"; exit 1; }
  rm -rf "$GAS" && mkdir "$GAS"
  (cd "$GAS" && clasp clone "$2")
  echo "Linked. backend/gas/ holds the project's manifest (appsscript.json); it is gitignored."
  exit 0
fi

[ -f "$GAS/.clasp.json" ] || { echo "Not linked yet: run ./deploy.sh --link <scriptId> first."; exit 1; }

# The deployment ID is the part of the /exec URL in config.js between /s/ and /exec.
DEPLOY_ID=$(sed -n "s#.*macros/s/\([^/]*\)/exec.*#\1#p" ../config.js)
[ -n "$DEPLOY_ID" ] || { echo "Could not read the deployment ID from config.js"; exit 1; }

python3 build_gs.py
node test/run.js | tail -1

# The project holds exactly appsscript.json + Code.gs; remove any other script files clasp pulled.
find "$GAS" -maxdepth 1 \( -name '*.js' -o -name '*.gs' \) ! -name 'Code.gs' -delete
cp Code.gs "$GAS/Code.gs"
(cd "$GAS" && clasp push --force)
(cd "$GAS" && clasp deploy -i "$DEPLOY_ID" -d "${1:-update $(date +%Y-%m-%d)}")
echo "Deployed to the same /exec URL."
