# File formats

Write these to a temporary folder. The script keeps its own copy of what it needs.

## Plan, for `check` and `search`

`collect.py plan "<link>" <plan file>` writes this from the concept. You fill in the shots and archives, and add terms for empty shot types.

```json
{
  "episode": "The race that had to decide what a snowboard was",
  "slug": "the-snurfer-how-a-muskegon-toy-started-snowboarding",
  "playlist": "Sports",
  "filters": {"avoid": []},
  "concept": {"slug": "the-snurfer-how-a-muskegon-toy-started-snowboarding", "site": "sports/the-snurfer-how-a-muskegon-toy-started-snowboarding", "story": "..."},
  "assets": ["Snurfer patent"],
  "terms": [
    {"term": "Snurfer patent", "backup": "surf-type ski", "asset": "Snurfer patent", "shot": "documents", "archives": ["commons", "smithsonian"],
     "keyword": "Snurfer", "added": "patent", "years": [1966, 1968], "core": true, "shows": "The drawing of boots on the board",
     "fact": "One patent drawing shows a pair of boots on the board.", "places": ["Muskegon, Michigan"], "old_names": ["surf-type snow ski"],
     "avoid": ["Later snowboard patents"]},
    {"term": "Muskegon map", "backup": "Muskegon", "shot": "aerial-map", "keyword": "Muskegon", "added": "map", "years": [1955, 1980]}
  ]
}
```

- `episode`, `slug`, `playlist`, `concept` and `assets` come from the concept. Leave them as they are.
- `asset`: the item on the concept's asset list that a term is for. Every item needs at least one term. The run reports which ones it found.
- `shows`, `fact`, `places`, `old_names` and a term's `avoid`: notes from the asset list, for choosing terms and reviewing finds. They don't filter anything.
- `years`: the first and last year, or null for any year. Archives with poor dates return less with a year filter, so set it to null if a term finds nothing.
- `filters.avoid`: words that keep a result off the board when they're in its title. Keep this short and exact, because it applies to every term.
- `filler`: on by default. Set it to false if the user turned filler off, and leave out `pixabay` photo and film terms.
- `shot`: `wide`, `aerial-map`, `people`, `details`, `documents`, `then-now`, `film`, `shorts`, `graphics` or `sounds`. A full run needs all ten.
- `archives`: `loc`, `newspapers`, `nasa`, `smithsonian`, `commons`, `dpla`, `dvids`, `pixabay`, `prelinger`, `newsreels`, `nara`. `prelinger` and `newsreels` hold only film. Graphics come from `commons`, `pixabay` and `dvids`. Sounds come from `commons`, `nara`, `dpla` and `nasa`, whose sounds are mostly podcasts. Leave it out for a sensible default.
- `core`: true on the asset list's terms. They run first, before the run reaches its limit of 60 finds.
- `keyword` is the subject and `added` is the word from the "Words to add" list. The stats compare them, so fill both in.

## Marks, for `review`

One entry for each board number:

```json
{"98": {"fit": "proves", "why": "A real Snurfer with a cord and no bindings", "type": "Photo", "keywords": ["Snurfer", "rope", "red stripe"]}}
```

- `fit`: `proves`, `scene` or `off`. Required, with a `why`.
- `type`: Photo, Map, Drawing or print, Patent, Newspaper, Advertisement, Document, Book, Film, Vector graphic or Sound. Leave it out if the board already has it right.
- `keywords`: what the picture shows. They're kept for the same asset in later runs. `fit` isn't, because it depends on the story.

## Guided find, for `add`

```json
{"title": "", "url": "", "collection": "", "rights": "exact wording from the item page", "archive": "noaa",
 "shot": "aerial-map", "term": "the search you used", "keyword": "", "added": "", "creator": "", "date": "",
 "file": "direct link to the largest file", "thumb": "", "width": 0, "height": 0, "kind": "image",
 "asset": ""}
```

`kind` is `image`, `video`, `document`, `graphic` or `sound`. The first seven fields are required. `asset` is the item on the concept's asset list that it's for. Leave it out if it isn't for one.

## Permission lead, for `permission`

```json
{"title": "", "url": "", "collection": "", "contact": "", "fee": "", "episode": "", "why": "what it would prove"}
```
