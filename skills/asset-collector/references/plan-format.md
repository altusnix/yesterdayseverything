# File formats

Write these to a temporary folder. The script keeps its own copy of what it needs.

## Plan, for `check` and `search`

`collect.py plan "<link>" <plan file>` writes this from the concept, along with the whole concept as one file to read. You fill in the rest. `search` stops and lists anything that isn't done.

```json
{
  "episode": "The race that had to decide what a snowboard was",
  "slug": "the-snurfer-how-a-muskegon-toy-started-snowboarding",
  "playlist": "Sports",
  "filters": {"avoid": []},
  "concept": {"slug": "the-snurfer-how-a-muskegon-toy-started-snowboarding", "site": "sports/the-snurfer-how-a-muskegon-toy-started-snowboarding", "story": "..."},
  "read": "/path/to/plan-concept.md",
  "assets": ["Snurfer patent"],
  "extracted": {"objects": ["Snurfer", "tow rope"], "people": ["Sherman Poppen"], "places": ["Muskegon, Michigan"], "dates": ["1965", "1968"],
    "old_names": ["surf-type snow ski"], "makers": ["Brunswick"], "patent_numbers": ["3,378,274"], "events": ["none"]},
  "parts": [
    {"part": "Chapter 2: Christmas in Muskegon", "needs": [
      {"id": "N1", "shows": "The patent drawing of the Snurfer"},
      {"id": "N2", "shows": "Muskegon in the 1960s"}]}
  ],
  "terms": [
    {"term": "Snurfer patent", "backup": "surf-type ski", "asset": "Snurfer patent", "shot": "documents", "needs": ["N1"],
     "look_for": "The 1968 patent drawing, number 3,378,274, with loose boots. Not a later snowboard patent",
     "searches": {
       "commons": {"words": ["Snurfer patent", "Snurfer"], "keywords": ["Snowboard patents"], "filters": {"haswbstatement": "P6216=Q19652"},
         "good": "The patent page itself, with the board and boots", "not": "Photos of modern snowboards"},
       "smithsonian": {"words": ["snowboard"], "keywords": ["Winter sports equipment"], "fields": {"topic": "Snowboarding"},
         "good": "A museum's own Snurfer or early board", "not": "Olympic boards from the 1990s on"}},
     "keyword": "Snurfer", "added": "patent", "years": [1966, 1968], "core": true, "shows": "The drawing of boots on the board",
     "fact": "One patent drawing shows a pair of boots on the board.", "places": ["Muskegon, Michigan"], "old_names": ["surf-type snow ski"],
     "avoid": ["Later snowboard patents"]},
    {"term": "Muskegon map", "shot": "aerial-map", "needs": ["N2"], "look_for": "A map of Muskegon, Michigan, from 1955 to 1980",
     "searches": {"usgs-topo": {"words": ["Muskegon"], "keywords": ["Muskegon West"], "good": "A town map dated 1955 to 1980", "not": "Muskegon in another state"}}, "keyword": "Muskegon", "added": "map", "years": [1955, 1980]}
  ],
  "guided": [{"source": "google-patents", "term": "US3378274", "look_for": "The full patent with its drawing page", "needs": ["N1"]}],
  "skipped_kinds": {"court records, personal records": "No court case or family record is part of this story"},
  "skipped": {"nasa": "Nothing here happens in space or from the air", "japan-search, sweden, norway": "The story stays in Michigan", "group:asia": "The story stays in Michigan"}
}
```

- `parts`: one for each heading in the script. `needs` lists what that part has to show. Give each need its own `id`. Every part needs at least one, and every need takes a term or a guided search.
- `extracted`: what the concept is about, pulled out before any words are written. Every list needs something in it, or `["none"]`. `check` points out any old name, maker or patent number that no search uses.
- `look_for`: what a good result looks like, and what rules it out. Every term and guided search needs one.
- `searches`: one entry for each source.
  - `words`: the search terms, best first. The next ones run only if the first finds nothing usable. Two sources can't start with the same words unless their fields or filters differ.
  - `keywords`: that source's own subject headings, tags or catalog words. They run last, if the words find nothing usable. No two sources can share a set.
  - `fields` and `filters`: only names the source's profile lists, and only its values. Give a list for more than one value. Leave them out when you don't need them. Each one narrows the search.
  - `good` and `not`: the description. What a good result looks like in that source, and what rules one out. Both show on the board, and `good` goes in the keyword log. Write a new one for each source.
  - A source has to hold that kind of thing, so film terms can't go to a photo archive.
- `kinds`: the types of asset a term or guided search is for, like `["maps"]`. `collect.py types` lists them. A full run covers every type or gives the reason in `skipped_kinds`.
- `term` and `backup`: the asset list's own words, to start from. Only the words in `searches` are sent.
- `guided`: searches you do by hand. `source` is any name under BY HAND in `collect.py sources`.
- `skipped`: every source that isn't searched, with the reason. Put several names in one key with commas, or use a group, like `group:asia`. A source you do search beats its group.
- `episode`, `slug`, `playlist`, `concept`, `read` and `assets` come from the concept. Leave them as they are.
- `asset`: the item on the concept's asset list that a term is for. Every item needs at least one term. The run reports which ones it found.
- `shows`, `fact`, `places`, `old_names` and a term's `avoid`: notes from the asset list, for choosing terms and reviewing finds. They don't filter anything.
- `years`: the first and last year, or null for any year. Archives with poor dates return less with a year filter, so set it to null if a term finds nothing.
- `filters.avoid`: words that keep a result off the board when they're in its title. Keep this short and exact, because it applies to every term.
- `filler`: on by default. Set it to false if the user turned filler off, and leave out `pixabay` photo and film terms.
- Every part also needs video and pictures. At least one `film` term and one picture term must carry one of its needs, and the `film` terms must use three or more sources between them. Video has its own room for 40 finds, so pictures can't crowd it out.
- `shot`: `wide`, `aerial-map`, `people`, `details`, `documents`, `then-now`, `film`, `shorts`, `graphics` or `sounds`. A full run needs all ten.
- Sources for `searches`: the names under AUTOMATIC in `collect.py sources`. Graphics come from `commons`, `iconify`, `ambientcg`, `polyhaven`, `pixabay`, `dvids` and `openverse`. Sounds come from `commons`, `gbif`, `nara`, `dpla`, `openverse` and `nasa`, whose sounds are mostly podcasts.
- `core`: true on the asset list's terms. They run first, before the run reaches its limit of 60 finds.
- `keyword` is the subject and `added` is the word from the "Words to add" list. The stats compare them, so fill both in.

## Retry plan

`collect.py retry <run> <plan file>` writes this one. It has only the searches that found nothing useful, with `words` empty and the old ones in `tried`. Write new words, change a field or filter if that was the problem, or take the source out. Leave `tried` and `retry_of` alone. Each run gets one retry.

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
 "asset": "", "needs": [], "kinds": []}
```

`kind` is `image`, `video`, `document`, `graphic` or `sound`. The first seven fields are required. `asset` is the item on the concept's asset list that it's for. Leave it out if it isn't for one. `needs` lists the script needs it covers. Set `archive` to the guided source's name, such as `google-patents`.

## Notes, for `log`

```json
{"searches": [{"term": "US2181391", "source": "hathitrust", "look_for": "The 1939 sled patent", "found": "Nothing", "reuse": "no"}],
 "sources": [{"title": "", "author": "", "date": "", "url": "", "type": "primary", "note": "What it holds", "goodFor": "Race photos"}]}
```

- `searches`: guided searches that added nothing to the board. The others are logged for you. `reuse` is `yes` or `no`.
- `sources`: pages you opened. `type` is `primary` or `secondary`. Never list one you couldn't open.

## Permission lead, for `permission`

```json
{"title": "", "url": "", "collection": "", "contact": "", "fee": "", "episode": "", "why": "what it would prove"}
```
