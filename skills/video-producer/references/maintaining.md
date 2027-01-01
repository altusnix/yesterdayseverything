# Changing this skill

The skill directs, and the modules in `agents/` do the work. `video-producer-plan.md` has the full build plan and what comes next.

| File | Change it when |
| --- | --- |
| `SKILL.md` | The steps, approvals or rules change |
| `references/storyboard.md` | Shot types, pacing or how to choose a picture change |
| `scripts/videos.ts` | A command is added or its report changes |
| `scripts/run.sh` | How it's started changes. `concept-collector`'s `run.sh` finds Node |
| `agents/intake/index.ts` | What a concept needs before it can start, or the episode files |
| `agents/intake/assets.ts` | Rights rules, or how a saved file is matched to a concept. Keep the wording rules in step with `judge()` in `asset-collector` |
| `agents/intake/review.ts` | The asset check and its page |
| `agents/timeline/storyboard.ts` | Storyboard checks, limits and page |
| `agents/timeline/geo.ts` | What a drawn map needs, its checks, or when places appear |
| `render/src/geo.ts` | Map views, zooms and routes. The checks and the video both use it |
| `render/src/Map.tsx` | How maps look. Colors come from the brand kit |
| `render/geo/make.ts` | Which lakes and rivers maps include |
| `agents/timeline/timeline.ts` | Frame times, captions, card lengths or which look a playlist gets |
| `agents/render/index.ts` | How the video is put together, or what's drawn again after a change |
| `agents/render/check.ts` | What a finished video has to pass |
| `render/src/Video.tsx`, `parts.tsx` | How each shot type, label and caption looks |
| `render/src/draw.ts` | How Chrome and Remotion are run |
| `agents/metadata/credits.ts` | Credits, licenses and the YouTube description |
| `agents/voice/index.ts` | Takes, pauses, loudness or line times |
| `agents/voice/say.ts` | How numbers, dates and money are read aloud |
| `agents/voice/speak.py` | How Chatterbox is called |

- Run `npm run check` and `npm test`. The tests use made-up concepts in temporary folders, never `concept-data/`, `episodes/` or the Desktop.
- No concept's name goes in the code or in `SKILL.md`.
- For a practice run, add `--root`, `--data`, `--assets` and `--cache`.
