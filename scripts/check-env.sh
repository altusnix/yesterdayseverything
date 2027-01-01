#!/bin/bash
# Checks the settings in .env: what's filled in, and whether it looks right.
# Never prints a value. Makes no network calls.
# Usage: scripts/check-env.sh [path-to-env-file]
cd "$(dirname "$0")/.." || exit 1
file="${1:-.env}"
[ -f "$file" ] || { echo "No $file found. Copy .env.example to .env first."; exit 1; }
optional=" ANTHROPIC_API_KEY DATA_GOV_API_KEY DPLA_API_KEY DVIDS_API_KEY PIXABAY_API_KEY NARA_API_KEY OPENVERSE_CLIENT_ID OPENVERSE_CLIENT_SECRET EUROPEANA_API_KEY "
missing=0; wrong=0

get() { grep -m1 "^$1=" "$file" | cut -d= -f2- | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"; }

# Prints what's wrong with a value, or nothing if it looks fine.
problem() {
  local v="$2"
  case "$1" in
    PIPELINE_ENABLED|TEST_MODE) [[ "$v" == true || "$v" == false ]] || echo "should be true or false" ;;
    ANTHROPIC_API_KEY)     [[ "$v" == sk-ant-* ]] || echo "should start with sk-ant-" ;;
    GOOGLE_CLOUD_PROJECT)  [[ "$v" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || echo "should be the project ID (lowercase, no spaces), not its name" ;;
    GOOGLE_CLOUD_LOCATION) [[ "$v" =~ ^[a-z0-9-]+$ ]] || echo "should look like us-central1 or global" ;;
    YOUTUBE_CLIENT_ID)     [[ "$v" == *.apps.googleusercontent.com ]] || echo "should end with .apps.googleusercontent.com" ;;
    YOUTUBE_CLIENT_SECRET) [[ "$v" == GOCSPX-* ]] || echo "usually starts with GOCSPX-, so check you copied the secret" ;;
    YOUTUBE_REFRESH_TOKEN) [[ "$v" == 1//* ]] || echo "usually starts with 1//, so check it's the refresh token" ;;
    YOUTUBE_CHANNEL_ID)    [[ "$v" =~ ^UC[A-Za-z0-9_-]{22}$ ]] || echo "should start with UC and be 24 characters, not your handle" ;;
    CHATTERBOX_HOME|VIDEO_OUTPUT_DIR) [ -d "$v" ] || echo "that folder doesn't exist" ;;
    VOICE_SAMPLE_PATH)     [ -f "$v" ] || echo "that file doesn't exist" ;;
  esac
}

while IFS= read -r line; do
  case "$line" in
    "# --- "*) echo; echo "$line" | sed -e 's/^# --- //' -e 's/ ---$//' ;;
    [A-Z]*=*)
      name="${line%%=*}"; value="$(get "$name")"
      if [ -z "$value" ]; then
        if [[ "$optional" == *" $name "* ]]; then echo "  optional $name"
        else echo "  missing  $name"; missing=$((missing + 1)); fi
      else
        why="$(problem "$name" "$value")"
        if [ -n "$why" ]; then echo "  CHECK    $name: $why"; wrong=$((wrong + 1))
        else echo "  ok       $name"; fi
      fi ;;
  esac
done < .env.example

echo
n=0
while IFS= read -r line || [ -n "$line" ]; do
  n=$((n + 1)); line="${line%$'\r'}"
  [[ -z "${line//[[:space:]]/}" || "$line" == \#* ]] && continue
  if [[ ! "$line" =~ ^[A-Z][A-Z0-9_]*= ]]; then
    echo "CHECK line $n: should look like NAME=value, with no space before the ="; wrong=$((wrong + 1))
  else
    name="${line%%=*}"
    grep -q "^$name=" .env.example || { echo "CHECK line $n: a name the project doesn't use"; wrong=$((wrong + 1)); }
    [ "$(grep -c "^$name=" "$file")" -gt 1 ] && { echo "CHECK line $n: $name is in the file more than once"; wrong=$((wrong + 1)); }
  fi
done < "$file"

if grep -qE '(sk-ant-|GOCSPX-|apps\.googleusercontent\.com|=[[:space:]"]*1//)' .env.example; then
  echo "WARNING: there's a real key in .env.example. Move it to .env."; wrong=$((wrong + 1)); fi
git check-ignore -q .env || { echo "WARNING: .env is not ignored by git."; wrong=$((wrong + 1)); }
echo "$missing missing, $wrong to check."
