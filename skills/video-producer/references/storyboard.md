# Storyboard

Read this before step 5.

## A shot
The shots file is a list, in order. Each shot covers one or more whole lines from `videos lines`.

```json
[
  {"type": "photo", "lines": [1, 2], "asset": 5, "move": "slow zoom in on the rope", "why": "The board the race was for"},
  {"type": "timeline", "lines": [3, 3], "text": ["1926", "1939", "1965"], "source": "S5", "why": "Three claims, in order"},
  {"type": "gap", "lines": [4, 4], "need": "The front page of the 1975 patent", "search": "mono-ski patent", "why": "The script says to look at it"},
  {"type": "chapter", "text": ["The boards that came first"], "why": "A new part starts"}
]
```

| Type | Use it for | Needs |
| --- | --- | --- |
| `photo`, `film` | The real thing, place or time | `asset` |
| `document` | A patent, ad or report. Say in `move` which line to highlight | `asset` |
| `map` | A real old map, with pins on it | `asset`, `text` for the names and one `pins` point each |
| `drawn-map` | Showing where the story is, or moving to a new place | `map`. See Maps below |
| `timeline`, `comparison`, `quote` | Drawn from saved facts when no picture fits | `text`, and `source` for a quote or number |
| `opening`, `chapter`, `end` | Brand kit cards. They don't need lines. Shorts get no opening or end card | `text` for a chapter's title |
| `gap` | No picture fits yet | `need` and `search` |

`asset` is the number from `videos assets`. Labels and lengths are worked out for you, so leave them out.

These are optional:
- `focus`: the point to move toward, from `[0, 0]` at the top left to `[1, 1]`.
- `fill`: fills the frame and crops the edges.
- `color`: keeps a museum object in color. Photos are black and white without it.
- `highlight`: a box on a document, as left, top, width and height from 0 to 1.
- `start`: seconds into a film to begin.

## Maps
Read the script for places first. Use a map when the story moves to a new state, country or part of the world, when a route matters, or when a viewer wouldn't know where a place is. Don't map every name.

```json
{"type": "drawn-map", "lines": [12, 13], "source": "S4", "why": "The story moves from Chicago to Muskegon",
 "map": {
   "title": "Across the lake",
   "view": ["United States", "places"],
   "regions": ["Lake Michigan"],
   "places": [
     {"name": "Chicago", "at": [41.878, -87.63], "in": "Illinois", "found": "https://..."},
     {"name": "Muskegon", "at": [43.234, -86.248], "in": "Michigan", "found": "https://...", "leg": "line", "via": [[42.6, -87.0]]}
   ]}}
```

- `view`: `world`, `places`, or a state, country or lake. Two of them zoom from the first to the second. To carry on from the last map, start where it ended.
- `places`: six at most, in the order the story names them. Each one appears as the narration says it.
- `at`: latitude, then longitude. Look it up, never guess, and put the page's link in `found`. Use the U.S. Geological Survey's place names site for the U.S. when you can.
- `in`: the state, country or lake it's in. The check uses it to catch a wrong position.
- `leg`: `line` for a trip that was made, `dashed` for one that was planned or never finished. Only draw a route a source supports. Add `via` points so a ship doesn't cross land.
- `note`: a date or what happened there. Notes turn the pins into A, B and C with a key.
- `regions`: states, countries or lakes to fill in. A region's name shows only when it fits inside. Write `Georgia, country` for the country.
- `modern`: set it to true when borders have moved since the story. If the old border is the point, use a real old map.

The map's colors, fonts, source label and credit are added for you.

## Choosing
- Ask what the line is about, then pick the picture that shows that. If a line names a thing, show that thing or mark a gap.
- `proves` comes first. Use `scene` for places, moods and links between ideas.
- Filler sets a mood. Never put it on a line about a real person, place or event.
- When accounts differ, show both sides the same way.
- A living private person's face stays out, even in the background.
- A drawn shot is a real choice, not a patch. Dates, sizes and side-by-side tests often read better drawn.

## Pace
- The cold open plays first, then `opening`. Start with the strongest real picture.
- One still holds for 12 seconds at most. Split a longer stretch across two shots.
- No picture more than three times in one video, or twice in a row.
- Change the kind of shot often. Follow a busy document with something quiet.
- Give each movement a reason: zoom in on a detail, pull out to show the place.
- Each Short is its own vertical video. Pick pictures that work tall.

The limits are starting points. Robyn can change them after the first video.

## What the check catches
Lines with no shot, overlaps, pictures that are off topic or not looked at, missing credits, and numbers or quotes that aren't in the approved script or concept.

For a drawn map, it also catches a place outside the state, country or lake you named, and names that aren't in the approved script or concept.

It can't tell if a picture suits its line, if a route went the way it's drawn, if names on screen are right, or if filler could mislead. Read the page from top to bottom and check those yourself.
