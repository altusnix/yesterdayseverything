#!/bin/bash
# Runs a Photoshop script. Usage: design/scripts/run.sh script.jsx [args...]
# Set PHOTOSHOP_APP to use another installed version.
set -euo pipefail
export PHOTOSHOP_APP="${PHOTOSHOP_APP:-/Applications/Adobe Photoshop 2026/Adobe Photoshop 2026.app}"
script="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; shift
code=$(/usr/bin/python3 -c 'import json,sys; print("var SCRIPT_ARGS=%s; $.evalFile(new File(%s));" % (json.dumps(sys.argv[2:]), json.dumps(sys.argv[1])))' "$script" "$@")
result=$(osascript - "$code" <<OSA
on run argv
  tell application "$PHOTOSHOP_APP"
    with timeout of 90 seconds
      do javascript (item 1 of argv)
    end timeout
  end tell
end run
OSA
)
echo "$result"
case "$result" in ok*) ;; *) exit 1 ;; esac
