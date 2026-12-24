#!/bin/bash
# Runs when a Claude Code session starts. Checks that Robyn's voice files exist
# and reminds Claude which writing skills to use. Reads only, no network.
skill="$HOME/.claude/skills/robyn-voice/SKILL.md"
samples="$HOME/.claude/skills/robyn-voice/samples.md"
editor="$HOME/.claude/agents/voice-editor.md"
rule="${CLAUDE_PROJECT_DIR:-.}/.claude/rules/writing-skills.md"

missing=""
for f in "$skill" "$samples" "$editor" "$rule"; do
  [ -s "$f" ] || missing="$missing ${f/#$HOME/~}"
done

if [ -n "$missing" ]; then
  msg="Voice check: missing$missing"
  ctx="Writing skill check FAILED. Missing or empty:$missing. Tell Robyn in your first reply, and don't draft prose in Robyn's voice until it's sorted out."
else
  updated=$(date -r "$samples" "+%b %-d, %Y")
  msg="Voice check: robyn-voice and voice-editor are ready. Samples last updated $updated."
  ctx="Writing skill check passed. Load the robyn-voice skill before drafting any prose. Compare this session's available skills with .claude/rules/writing-skills.md. If a listed skill is missing or a new one looks better for writing, voice, titles or scripts, tell Robyn in one line in your first reply. If not, don't mention it. Never install or swap a skill without Robyn's yes."
fi

jq -n --arg m "$msg" --arg c "$ctx" \
  '{systemMessage: $m, hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $c}}'
