# Changing these skills

This covers `storyboard-producer` and `video-producer`. They split at Robyn's storyboard approval and share the same commands, episode files and log. The skills direct, and the modules in `agents/` do the work. `video-producer-plan.md` has the original build plan, from before the split.

| File | Change it when |
| --- | --- |
| Each `SKILL.md` | The steps, approvals or rules change. Some rules are in both, so change both |
| `storyboard-producer/references/storyboard.md` | Shot types, pacing or how to choose a picture change |
| `storyboard-producer/references/playbook.md` | YouTube advice on titles, pace and pictures changes. Say which are YouTube's own |
| `video-producer/references/finishing.md` | YouTube advice on sound, thumbnails and descriptions, or music, thumbnails, the publishing list or the final look change |
| `video-producer/scripts/videos.ts` | A command is added or its report changes |
| Each `scripts/run.sh` | How it's started changes. `storyboard-producer` runs the one in `video-producer`, and `concept-collector`'s `run.sh` finds Node |
| `agents/intake/index.ts` | What a concept needs before it can start, or the episode files |
| `agents/intake/assets.ts` | Rights rules, or how a saved file is matched to a concept. Keep the wording rules in step with `judge()` in `asset-collector` |
| `agents/intake/review.ts` | The asset check and its page |
| `agents/timeline/storyboard.ts` | Storyboard checks, limits and page |
| `agents/timeline/board.ts` | What the Storyboard tab shows: panels, arrows, places to fill and transition words. It follows the usual director's format, so keep it that way. It's saved in the episode's `board/` folder, which git ignores, and its styles are in `skills/concept-collector/site/site.css` |
| `agents/timeline/edits.ts` | How Robyn's storyboard changes are kept, in `episodes/storyboard-edits.json`. Every concept shares it |
| `agents/shared/kit.ts` | The default theme |
| `agents/timeline/pacing.ts` | How long things stay on screen, or how alike two videos can be |
| `agents/timeline/geo.ts` | What a drawn map needs, its checks, or when places appear |
| `render/src/geo.ts` | Map views, zooms and routes. The checks and the video both use it |
| `render/src/Map.tsx` | How maps look. Colors come from the brand kit |
| `render/geo/make.ts` | Which lakes and rivers maps include |
| `agents/timeline/timeline.ts` | Frame times, captions or card lengths |
| `agents/render/index.ts` | How the video is put together, or what's drawn again after a change |
| `agents/render/sound.ts` | Music levels, the voice's clean-up, or how loud the video is |
| `agents/render/check.ts` | What a finished video has to pass |
| `render/src/Video.tsx`, `parts.tsx` | How each shot type, label and caption looks |
| `render/src/draw.ts` | How Chrome and Remotion are run |
| `agents/metadata/credits.ts` | Credits, licenses and the YouTube description |
| `agents/metadata/titles.ts` | Title rules |
| `agents/metadata/package.ts` | The publishing list, ad breaks, the final approval, or how files are saved |
| `agents/metadata/record.ts` | What gets logged to the concept's page, or how pictures are marked Used |
| `skills/concept-collector/scripts/video.ts` | How the Storyboard and Video tabs look. The site reads each episode's `record.json` and never writes to it |
| `agents/thumbs/make.ts`, `draw.py` | Thumbnail rules, or how the brand kit's renderer is called |
| `agents/voice/index.ts` | Takes, pauses, loudness or line times |
| `agents/voice/say.ts` | How numbers, dates and money are read aloud |
| `agents/voice/speak.py` | How Chatterbox is called |

- Run `npm run check` and `npm test`. The tests use made-up concepts in temporary folders, never `concept-data/`, `episodes/` or the Desktop.
- No concept's name goes in the code or in either `SKILL.md`.
- For a practice run, add `--root`, `--data`, `--assets` and `--cache`.

## The thumbnail tools
They live outside the repo, in `~/Library/Application Support/yesterdays-everything/thumbnails/venv`. To set them up again, ask Robyn first, because it downloads six free packages:

```sh
python3 -m venv "$HOME/Library/Application Support/yesterdays-everything/thumbnails/venv"
"$HOME/Library/Application Support/yesterdays-everything/thumbnails/venv/bin/pip" install uharfbuzz fonttools shapely numpy scipy pillow
```

The brand kit's fonts also need Brotli. `draw.py` uses Node for that, so there's nothing else to install.
