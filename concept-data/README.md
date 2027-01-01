# Concept data

Everything the `concept-collector` skill knows. This folder is the original, and the Concept Collection site is built from it.

Run commands from the project folder: `npm run concepts -- validate` checks every file, `npm run concepts -- site` rebuilds the site, and `npm run concepts` lists the rest.

## House rules for this folder

- Dates are written YYYY-MM-DD.
- Playlists are named by their `id`, such as `great-lakes`. Concepts are named by their folder, and sources by ids like `S12`.
- "Lead:" marks an idea nobody has checked yet. "Placeholder:" marks text that still needs writing. A concept can't be finished with placeholder text in it.
- `by` says who wrote something: `ai`, `robyn` or `source`.

## playlists.json

The list of playlists. Change it here, never in code.

- `id`: short name for files and links. It never changes, even if the playlist is renamed
- `name`, `otherNames`: what it's called, and older names that mean the same playlist
- `status`: on, paused or dropped. A dropped playlist keeps its concepts
- `weight`: how much it counts in the rotation. Every playlist starts at 1
- `lastChosen`: the date it was last chosen, or null

## topics/

One page of context for each playlist, always with the same seven parts. Each subtopic and misconception needs a source link, written `[S1](https://example.com)`, or "Lead:" in front.

## ideas.json

Every topic and pitch ever offered.

- `id`, `kind`, `title`: its short name, whether it's a topic or a pitch, and its title
- `playlist`, `alsoFits`: its main playlist, and any others it suits
- `date`, `status`, `reason`: when it came in, then offered, saved, chosen, used or rejected, and why
- `note`, `links`: the details and any links
- `from`: the file it was imported from, or null
- `alsoCalled`: other names for the same story, so a reworded repeat is caught
- `different`: ideas it looks like, and why it isn't a repeat

## concepts/

One folder per concept, in `active`, `used` or `saved`. Each can hold these three files.

**concept.json**

- `slug`, `idea`, `title`: its folder name, the idea it came from, and its working title
- `playlist`, `alsoFits`: its main playlist, and any others it suits
- `site`: its folder on the site. It's set once, so links keep working
- `approvals`: the pitch, concept and script, each with who approved it and when. Null means it's waiting on Robyn
- `ready`: the step that's written and needs Robyn's approval, or null while it's still being worked on
- `finished`: the date its script was approved and cleared for video, or null. The storyboard and video are approved after that
- `needsOk`: anything Robyn has to OK, such as a living person
- `history`: what happened to it, and when
- `sections`: the parts below. A part is null until it's started

The parts are `titles`, `description`, `summary`, `uniqueness`, `facts`, `timeline`, `sources`, `factcheck` and `youtube`. Each entry in `facts` is a fact, disputed or an opinion, and has at least one citation with the source, a short quote and where it appears. A disputed entry shows each side. An opinion names who holds it.

Three more parts are working notes, and a concept can be finished without them: `direction` holds Robyn's answers, `plan` holds the one-page concept, and `notes` holds people, places, old names and story ideas.

**script.md**

The full script. Its parts are Cold open, three to five Chapters, Ending, Short 1 and Short 2. Source tags look like [S1].

**asset-search.json**

- `term`, `backup`: one to three search words, and a shorter backup
- `shows`, `fact`: what the picture should show, and the fact it supports
- `years`, `places`, `oldNames`, `avoid`: details to search with, and lookalikes to avoid

## sources.json

Every source we've used or tried.

- `id`, `title`, `author`, `date`, `url`: what it is and where it is
- `type`: primary or secondary
- `note`, `goodFor`: what it holds and what it helps with
- `score`, `scoreReason`: how useful it was, from 1 to 5, and why
- `usedBy`: the concepts and topic pages that used it
- `lastOpened`: the last date it opened, or null if it never has
- `problems`: such as a paywall or a dead link

## keywords.csv

Every search we've run.

- `term`, `description`: the search, and what it was meant to find
- `where`, `concept`, `playlist`, `date`: where it ran, what it was for, and when
- `purpose`: topic research, YouTube search or asset search
- `found`, `reuse`: what came back, and yes or no to using it again

## calendar.json

Anniversaries for each playlist: `id`, `playlist`, `date`, `event` and `source`. The date is the original one, such as 1913-11-09.

## corrections.json

Corrections made after publishing: `id`, `concept`, `date`, what was `wrong`, the `fix`, and the `source` that caused it.

## inbox.md

Paste links, notes and ideas here any time. Each run marks what it handled and never deletes your text.

## logs/

**runs.jsonl** has one line for each run.

- `date`, `session`: when it ran, and in which Claude Code session
- `offered`, `chosen`, `approvals`: what was suggested, what was picked, and what Robyn approved
- `searches`, `opened`: how many searches ran and how many links were opened
- `tokens`, `costEstimateUsd`: read from Claude Code's own logs, or "not available". The cost is an estimate at API list prices, not a bill

**youtube.csv** has one row for each published video: `concept`, `link`, `published`, `title`, `description`, `tags`, `views`, `watch_hours`, `ctr_percent` and `retention_percent`.
