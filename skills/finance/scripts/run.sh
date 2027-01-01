#!/bin/sh
# Runs money.ts. concept-collector's run.sh finds the right Node.
here=$(cd "$(dirname "$0")" && pwd -P)
YE_SCRIPT="$here/money.ts" exec sh "$here/../../concept-collector/scripts/run.sh" "$@"
