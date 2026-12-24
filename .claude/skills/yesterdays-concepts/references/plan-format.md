# File formats

Write these to a temporary folder. The script keeps its own copy of what it needs.

## Plan, for `check` and `search`

```json
{
  "episode": "Sears houses",
  "slug": "sears-houses",
  "playlist": "Housing",
  "filters": {"years": [1908, 1940], "avoid": ["Aladdin"]},
  "approved": false,
  "backlog_line": "- Sears houses: ordered by mail (added 2026-12-24)",
  "concept": {
    "story": "In 1908 Sears began selling houses by mail. The parts came by train, and the buyer built it.",
    "fact": "A whole house came by train, in up to 30,000 pieces.",
    "idea": "The boxcar as the delivery truck for a house",
    "origin": "Sears, Roebuck and Co., Chicago, 1908",
    "today": "",
    "ours": "Told through the boxcar, not the catalog",
    "details": ["1908 to 1940", "Honor Bilt"],
    "facts": [
      {"id": "S1", "text": "Up to 30,000 pieces came in one or two boxcars.", "quote": "", "source": "Hagley Museum",
       "url": "https://hagley.org/node/770", "checked": false, "doubt": "Secondary source"}
    ],
    "outline": [{"title": "Cold open", "about": "The boxcar arrives", "shots": ["wide"], "assets": [4]}],
    "shorts": ["The instruction book for a house"]
  },
  "terms": [
    {"term": "boxcar freight", "backup": "boxcar", "keyword": "boxcar", "added": "freight", "shot": "wide",
     "archives": ["loc", "commons"], "years": [1900, 1945], "core": true}
  ]
}
```

- `approved`: true only after the user has seen the concept and said yes to collecting. The search stops without it.
- `backlog_line`: the whole line from `topic-backlog.md` when the topic came from there. Leave it out when it didn't. It moves to `topic-archive.md` after the search.
- `story`, `origin`, `today` and `ours` are the lines from the concept you showed the user.
- `slug`: short, lowercase, with hyphens. It starts every file name, so keep it the same for every run of an episode.
- `playlist`: the exact folder name, from `collect.py playlists`. The search stops if there's no such folder.
- `episode`: the topic chosen in Prompt 2, using the backlog title when it matches one.
- `filters.years` is optional, and a term's own `years` replaces it. Archives with poor dates return less with a year filter.
- `filters.avoid`: words that keep a result off the board when they're in its title. Keep this short and exact.
- `filler`: on by default. Set it to false if the user turned filler off in Prompt 5, and leave out `pixabay` photo and film terms.
- `shot`: `wide`, `aerial-map`, `people`, `details`, `documents`, `then-now`, `film`, `shorts`, `graphics` or `sounds`. A full run needs all ten.
- `archives`: `loc`, `newspapers`, `nasa`, `smithsonian`, `commons`, `dpla`, `dvids`, `pixabay`, `prelinger`, `newsreels`, `nara`. `prelinger` and `newsreels` hold only film. Graphics come from `commons`, `pixabay` and `dvids`. Sounds come from `commons`, `nara`, `dpla` and `nasa`, whose sounds are mostly podcasts. Leave it out for a sensible default.
- `core`: true on the terms closest to the main fact. They run first, before the run reaches its limit of 60 finds.
- `keyword` is the subject and `added` is the word from the "Words to add" list. The stats compare them, so fill both in.
- In the outline, `assets` are board numbers and `shots` pulls in every saved pick of that type.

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
 "file": "direct link to the largest file", "thumb": "", "width": 0, "height": 0, "kind": "image"}
```

`kind` is `image`, `video`, `document`, `graphic` or `sound`. The first seven fields are required.

## Permission lead, for `permission`

```json
{"title": "", "url": "", "collection": "", "contact": "", "fee": "", "episode": "", "why": "what it would prove"}
```
