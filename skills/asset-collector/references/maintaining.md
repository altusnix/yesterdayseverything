# Maintaining this skill

Read this before changing the skill. The user looks after it in Claude Code, inside VS Code.

The files are in `skills/asset-collector/`. `.claude/skills/asset-collector` is a link to that folder, so Claude Code can find the skill. Edit the real files and keep the link.

## What each file does

| File | Change it when |
| --- | --- |
| `SKILL.md` | The steps change |
| `references/channel-notes.md` | The channel filter, shot types or the "Words to add" list change |
| `references/keywords.md` | A term proves good or useless |
| `references/sources-and-rights.md` | A rights rule changes, or a source needs a note |
| `references/source-profiles.json` | A source's fields, filters, limits, rights wording or docs change. `check` holds every plan to it |
| `references/source-progress.md` | Work on the sources is still under way |
| `references/plan-format.md` | A plan field changes |
| `scripts/net.py` | Pacing, waits, blocks or the request log change. Every call to a site goes through it |
| `scripts/archives.py` | One of the first 11 archives changes. The rights check, `judge()`, is here too |
| `scripts/sources.py` | One of the newer archives changes, or one is added. The renewal check is here too |
| `scripts/collect.py` | Commands, reading a concept link, saving, stats or the spreadsheets change |
| `scripts/tags.py` | The details written inside saved JPG and PNG files change |
| `scripts/board.py` | The picture board changes |
| `scripts/test_collect.py` | Always, along with any script change |

## Run, resume and fix

**Run:** `collect.py plan`, `check`, then `search`. Each search is saved as it finishes, so a stopped run keeps its finds.

**Resume:** `collect.py resume <run name>` carries on with whatever is left. It never repeats a search that finished. Leave the name out for the latest run.

What the lines mean:

| Line | What happened | What to do |
| --- | --- | --- |
| BUSY | The site was slow or overloaded | Nothing. It goes to the back of the queue and is tried again after about 5, 15 and 30 minutes, never sooner than the site asked |
| DOWN | Still busy after those three tries | Resume later |
| BLOCKED | The site refused, or asked for a bot check | Wait until the time it gives, then resume. Nothing is sent before then. Never get around a bot check |
| FAILED | The answer was an error, or not what the script expected | See below. Two in a row stop that source |
| NO KEY | It needs a free key | Robyn gets the key and adds it to `.env` |

**Fix a source that keeps failing:**

1. Look at its last lines in `Search history/requests.csv`: the status, the wait it asked for and the first line of the error.
2. Open the docs link in its profile. See whether the address, a field or the shape of the answer changed.
3. Fix its function, then its profile. Set `checked` to today. If you can't confirm something in the docs, take it out.
4. Run the tests. Then run one small search in an empty folder with `--root`, from a folder with no `.env`.
5. Resume the run.

If a source can't be fixed, change its profile's `how` to `by hand` or `skipped`, and take it out of `SEARCHES` and `HOLDS`. A test checks that the two match.

`Search history/hosts.json` keeps each site's last call and any wait. Don't delete it to get past a block. The Library of Congress starts its hour again with every call made during one.

## Add an archive

1. Read its API and license pages first. Leave it out if it forbids commercial use, or if it needs an answer by email first.
2. Write its profile in `source-profiles.json`, with fields and filters named exactly as its docs name them. Never guess one.
3. In `sources.py`, write `search_name(term, limit, years=None, want="image", fields=None, filters=None)`. Return a list built with `item()`. Copy `search_cleveland` as a pattern. Use `strict()` for its rights.
4. Add it to `NEW`, with what it holds. The name has to match the profile.
5. If it needs a key, use `key_for()`. Add the empty name to `.env.example` and to `optional` in `scripts/check-env.sh`.
6. If an item's full file needs a second lookup, add that to `FILES`.
7. If the site publishes a pace, add it to `PACE` in `net.py`.
8. Add a test with a sample answer, and a row in `sources-and-rights.md`. One test already checks that every field and filter in a profile reaches the request.

## Rules that must stay true

- Tagging a file never changes the picture. If a file can't be tagged safely, it's saved as it came.
- Never crop a picture, or drop one for its size or shape.
- A date alone never makes something free to use.
- Every search starts from a concept the user chose and approved in `concept-collector`. This skill never makes topics, facts, concepts or scripts.
- Every search starts from the whole concept, script included. Don't loosen what `unplanned()` asks for.
- `concept-data/` is read here, and added to only by `collect.py log`, through concept-collector's own `add` command. Its fields belong to `concept-collector`, so if `asset-search.json`, `sources.json` or `keywords.csv` changes there, update `cmd_plan()` and `cmd_log()` here.
- "Check first" items aren't saved without the user's yes.
- Nothing is overwritten, and one file is saved once per playlist unless the user asks for both.
- One item has one history entry. `same_thing()` decides by file link, or by page on Wikimedia Commons. `aliases` in `history.json` remembers merged names, so an old name never comes back as a new entry.
- Looks are compared with Pillow, or with the Mac's own `sips`. Video and sound are compared with `ffmpeg`, in `clip_print()` and `same_clip()`. Without it, only identical files are found. Icons and PDFs aren't compared by look. A look-alike is only ever a question for the user.
- When two sources disagree on one file's rights, the stricter one counts.
- `also_for` in `rights.json` lists other concepts that share a copy. `agents/intake/assets.ts` reads it, so change them together.
- `duplicates` never removes a file by itself. `--trash` moves one named copy to the Trash.
- Every full run covers each type in `asset-types.json`, or gives a reason in `skipped_kinds`. `kind_problems()` checks it.
- Each source gets its own words, keywords and description. `same_words()` rejects copies.
- Social sites are for leads only. Nothing opens, scrapes or downloads from them, and `add` refuses a post.
- Every full run searches for video for every part of the script. `b_roll()` checks it, and a run isn't "Ready" without a clip that fits.
- Library of Congress films all carry one blanket notice, so they're "check first". Open the film's own page for its date and notes.
- Keys come from `.env` and are never printed or logged.
- One request at a time to each site, and never sooner than it asks.
- A new archive's items are public domain, CC0 or no known restrictions.
- Never write to the playlist's `Scripts` or `Icons` folders, or to `episodes/`.

## Check a change

From the project folder:

```
python3 -m unittest discover -s skills/asset-collector/scripts
```

The tests use made-up answers, so they're quick and don't touch the real archives or the user's files. To try a real search safely, make an empty folder and pass it with `--root`.

The history is in `Search history/history.json` in the assets folder. Don't edit it while a search is running. The Library on the concept site reads it too, along with each run's `run.json` and `thumbs`. If a playlist folder is renamed, its files are still recognized as saved. What worked and what didn't at each source is kept under `learned` in `history.json`.

Never run a live test against the Library of Congress while a search is running.
