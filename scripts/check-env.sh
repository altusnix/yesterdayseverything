#!/bin/bash
# Shows which settings in .env are filled in. Never prints a value.
# Usage: scripts/check-env.sh [path-to-env-file]
cd "$(dirname "$0")/.." || exit 1
file="${1:-.env}"
[ -f "$file" ] || { echo "No $file found. Copy .env.example to .env first."; exit 1; }
optional=" ANTHROPIC_API_KEY DATA_GOV_API_KEY "
missing=0

while IFS= read -r line; do
  case "$line" in
    "# --- "*) echo; echo "$line" | sed -e 's/^# --- //' -e 's/ ---$//' ;;
    [A-Z]*=*)
      name="${line%%=*}"
      value="$(grep -m1 "^$name=" "$file" | cut -d= -f2- | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/')"
      if [ -n "$value" ]; then echo "  set      $name"
      elif [[ "$optional" == *" $name "* ]]; then echo "  optional $name"
      else echo "  missing  $name"; missing=$((missing + 1)); fi ;;
  esac
done < .env.example

echo; echo "$missing still to fill in."
git check-ignore -q .env || { echo "WARNING: .env is not ignored by git."; exit 1; }
