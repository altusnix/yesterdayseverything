@AGENTS.md

## Claude Code

`skills/README.md` explains every skill and agent for Robyn. Update it when one changes.

Agents in `.claude/agents/`:

- `fact-checker`: checks every claim in a script against its source. `concept-collector` runs it, and it must never be the one that wrote the script.
- `video-qa`: looks over a finished video's captions, labels, pictures, audio and pacing before Robyn watches it. `video-producer` runs it.
- `auditor`: read-only check of approvals, rights logs, sources and the business plan. Run it at the end of each setup step and before an upload.
- `episode-research`, `episode-script`, `fact-checker`, `episode-assets`: run one episode step by hand, in that order. Pass the episode slug.

Skills in `skills/`, linked from `.claude/skills/` so Claude Code finds them:

- `concept-collector`: helps Robyn pick a topic, collects sourced facts and writes the script. Robyn approves the pitch, the concept and the script. It saves to `concept-data/`, and it's the step before any asset work.
- `asset-collector`: takes the link to a concept chosen with `concept-collector`, searches free archives for its asset list and saves picks to Playlists Assets on Robyn's Desktop. It doesn't touch `episodes/`.
- `storyboard-producer`: takes a finished concept's link, checks its saved pictures against the script, says what's missing, settles the titles and makes the storyboard. It saves the changes Robyn asks for as rules for later ones, and ends when Robyn approves the storyboard.
- `video-producer`: starts from an approved storyboard. It narrates and builds the video and Shorts, then makes thumbnails, the YouTube description and a publishing list. It never uploads.
- `finance`: keeps the channel's ledger and receipts in the Finance folder on Robyn's Desktop, never in git. Its script does the math.

All but `storyboard-producer` and `video-producer` are separate from the TypeScript pipeline in `agents/`, which the plan's prompts build. Those two run that pipeline and share its `videos` commands. All of them follow the same rules and write the same episode files.
