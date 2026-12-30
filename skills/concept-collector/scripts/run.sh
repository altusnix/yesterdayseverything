#!/bin/sh
# Runs concepts.ts with Node 22.18 or newer. Claude's shell often can't find Node when it's installed with nvm, so this looks there too.
# video-producer sets YE_SCRIPT to run its own file the same way.
here=$(cd "$(dirname "$0")" && pwd -P)
fits() { "$1" -e 'const [a, b] = process.versions.node.split("."); process.exit(a > 22 || (a == 22 && b >= 18) ? 0 : 1)' 2>/dev/null; }
for node in "$(command -v node)" "$HOME"/.nvm/versions/node/*/bin/node /opt/homebrew/bin/node /usr/local/bin/node; do
  if [ -x "$node" ] && fits "$node"; then exec "$node" "${YE_SCRIPT:-$here/concepts.ts}" "$@"; fi
done
echo "This needs Node 22.18 or newer, and none was found. Ask Robyn to install it." >&2
exit 1
