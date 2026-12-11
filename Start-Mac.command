#!/bin/bash
# Thumbnail Studio for Mac: double-click this file to start the studio.
# It runs the studio on this Mac and opens it in your browser. It doesn't install or download anything.
# To stop the studio, close this window.
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"

if [ ! -f src/server.ts ]; then
  echo
  echo "  Unzip the whole studio first (double-click the ZIP file), then double-click Start-Mac in the unzipped folder."
  echo
  exit 1
fi

if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' >/dev/null 2>&1; then
  echo
  echo "  Thumbnail Studio needs Node.js, version 22.18 or newer."
  echo "  Opening nodejs.org now: download the LTS version and install it."
  echo "  Then double-click Start-Mac again."
  echo
  open "https://nodejs.org"
  exit 1
fi

node src/server.ts --open
