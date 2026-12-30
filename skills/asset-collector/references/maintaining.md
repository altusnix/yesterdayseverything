# Maintaining this skill

Read this before changing the skill. The user looks after it in Claude Code, inside VS Code.

The files are in `skills/asset-collector/`. `.claude/skills/asset-collector` is a link to that folder, so Claude Code can find the skill. Edit the real files and keep the link.

## What each file does

| File | Change it when |
| --- | --- |
| `SKILL.md` | The steps change |
| `references/channel-notes.md` | The channel filter, shot types or the "Words to add" list change |
| `references/keywords.md` | A term proves good or useless |
| `references/sources-and-rights.md` | A source or a rights rule changes |
| `references/plan-format.md` | A plan field changes |
| `scripts/archives.py` | An archive changes, or a new one is added. The rights check, `judge()`, is here too |
| `scripts/collect.py` | Commands, reading a concept link, saving, stats or the spreadsheets change |
| `scripts/tags.py` | The details written inside saved JPG and PNG files change |
| `scripts/board.py`, `scripts/sheet.py` | The picture board or contact sheet changes |
| `scripts/test_collect.py` | Always, along with any script change |

## Add an archive

1. Read its API and license pages first. Leave it out if it forbids commercial use.
2. In `archives.py`, write `search_name(term, limit, years=None, want="image")`. Return a list built with `item()`. Copy `search_dpla` as a pattern.
3. Add it to `SEARCHES` and `HOLDS`.
4. If it needs a key, use `key_for()`. Add the empty name to `.env.example` and to `optional` in `scripts/check-env.sh`.
5. If an item's full file needs a second lookup, add that to `source_file()` in `collect.py`.
6. Add a test with a sample answer, and a row in `sources-and-rights.md`.

## Rules that must stay true

- Tagging a file never changes the picture. If a file can't be tagged safely, it's saved as it came.
- Never crop a picture, or drop one for its size or shape.
- A date alone never makes something free to use.
- Every search starts from a concept the user chose and approved in `concept-collector`. This skill never makes topics, facts, concepts or scripts.
- `concept-data/` is only read, never changed. Its fields belong to `concept-collector`, so if `asset-search.json` changes there, update `cmd_plan()` here.
- "Check first" items aren't saved without the user's yes.
- Nothing is overwritten, and nothing saves twice.
- Keys come from `.env` and are never printed.
- Never write to the playlist's `Scripts` or `Icons` folders, or to `episodes/`.

## Check a change

From the project folder:

```
python3 -m unittest discover -s skills/asset-collector/scripts
```

The tests use made-up answers, so they're quick and don't touch the real archives or the user's files. To try a real search safely, make an empty folder and pass it with `--root`.

The history is in `Search history/history.json` in the assets folder. Don't edit it while a search is running. If a playlist folder is renamed, its saved paths show as "moved" on the contact sheet, and the files are still recognized as saved.
