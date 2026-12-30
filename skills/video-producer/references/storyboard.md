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
| `map`, `timeline`, `comparison`, `quote` | Drawn from saved facts when no picture fits | `text`, and `source` for a quote or number |
| `opening`, `chapter`, `end` | Brand kit cards. They don't need lines | nothing else |
| `gap` | No picture fits yet | `need` and `search` |

`asset` is the number from `videos assets`. Labels and lengths are worked out for you, so leave them out.

## Choosing
- Ask what the line is about, then pick the picture that shows that. If a line names a thing, show that thing or mark a gap.
- `proves` comes first. Use `scene` for places, moods and links between ideas.
- Filler sets a mood. Never put it on a line about a real person, place or event.
- When accounts differ, show both sides the same way.
- A living private person's face stays out, even in the background.
- A drawn shot is a real choice, not a patch. Dates, routes, sizes and side-by-side tests often read better drawn.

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

It can't tell if a picture suits its line, if names on screen are right, or if filler could mislead. Read the page from top to bottom and check those yourself.
