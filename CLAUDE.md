@AGENTS.md

## Claude Code

Agents in `.claude/agents/`:

- `plan-check`: compares work with the business plan. Run it at the end of each setup step.
- `episode-research`, `episode-script`, `episode-factcheck`, `episode-assets`: run one episode step by hand, in that order. Pass the episode slug.

Skills in `skills/`, linked from `.claude/skills/` so Claude Code finds them:

- `asset-collector`: takes the link to a concept chosen with `concept-collector`, searches free archives for its asset list and saves picks to Playlists Assets on Robyn's Desktop. It doesn't touch `episodes/`.
- `video-producer`: takes a finished concept's link, checks its saved pictures against the script, says what's missing, then makes the storyboard. After Robyn approves that, it narrates and builds the video and Shorts, then makes thumbnails, the YouTube description and a publishing list. It never uploads.

All but `video-producer` are separate from the TypeScript pipeline in `agents/`, which the plan's prompts build. `video-producer` runs that pipeline. Both follow the same rules and write the same episode files.
