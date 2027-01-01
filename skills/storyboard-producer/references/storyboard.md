# Storyboard

Read this before the storyboard step.

## A shot
The shots file is a list, in order. Each shot covers one or more whole lines from `videos lines`.

```json
[
  {"type": "photo", "lines": [1, 2], "asset": 5, "move": "slow zoom in on the <detail>", "why": "<what it proves>"},
  {"type": "timeline", "lines": [3, 3], "text": ["<year>: <what happened>", "<year>: <what happened>"], "source": "<source id>", "why": "<why it's drawn>"},
  {"type": "gap", "media": "video", "lines": [4, 4], "need": "<the picture that's missing>", "search": "<two or three search words>", "why": "<what the line says>"},
  {"type": "chapter", "text": ["<the chapter's title>"], "why": "A new part starts"}
]
```

| Type | Use it for | Needs |
| --- | --- | --- |
| `photo`, `film` | The real thing, place or time | `asset` |
| `b-roll` | Quick looks under the narration, or a short section with no narration. See B-roll below | `cuts`, and `seconds` when it has no lines |
| `document` | A patent, ad or report. Say in `move` which line to highlight | `asset` |
| `map` | A real old map, with pins on it | `asset`, `text` for the names and one `pins` point each |
| `drawn-map` | Showing where the story is, or moving to a new place | `map`. See Maps below |
| `timeline`, `comparison`, `quote` | Drawn from saved facts when no picture fits | `text`, and `source` for a quote or number |
| `opening`, `chapter`, `end` | Brand kit cards. They don't need lines. `opening` goes after the cold open. Shorts get no opening or end card | `text` for a chapter's title |
| `gap` | No picture fits yet | `need` and `search` |

`asset` is the number from `videos assets`. Labels and lengths are worked out for you, so leave them out.

These are optional:
- `focus`: the point to move toward, from `[0, 0]` at the top left to `[1, 1]`.
- `fill`: fills the frame and crops the edges.
- `color`: keeps a museum object in color. Photos are black and white without it.
- `highlight`: a box on a document, as left, top, width and height from 0 to 1.
- `size`: the shot size, for every photo, film and b-roll cut: `EWS`, `WS`, `FS`, `MS`, `MCU`, `CU`, `ECU` or `INSERT`. Name what the picture shows once it's framed.
- `transition`: a short note for the editor about the join into this shot, such as what it should feel like. Write one whenever you use `into` or `beat`.
- `media`: for a `gap` only, `video` or `image`. It draws a marked place in the storyboard for what's still to come.
- `start`: seconds into a film to begin.
- `crop`: a close-up. The part of a photo or document that fills the frame, as left, top, width and height from 0 to 1.
- `into`: how it joins the shot before it: `dissolve`, `match` or `sound-first`. Leave it out for a hard cut. `playbook.md` says when to use each. `match` needs a `crop` on both shots, with the matching shape in the same place.
- `beat`: 0.3 to 2 seconds of quiet before this shot's first line. The last picture holds and the music stops. Use it once or twice in a video.

## What Robyn sees
It's the Storyboard tab on the concept's page in the library. `videos storyboard` prints the link, and the tab updates each time the shots are saved. It's laid out the way directors and producers work, six panels to a page, and it prints that way too. Each panel has its shot number, what goes in the frame (video, image, map, graphic or title card), shot size, start time and length. Under the frame come the action, narration, camera, sound and label. Red arrows show the camera. The foot of each panel says how it goes into the next one: CUT TO, DISSOLVE TO, MATCH CUT TO or SOUND BRIDGE TO, with your note.

Every b-roll cut gets its own panel, such as 7A, 7B and 7C. `why` is printed as the action, so describe what the viewer sees happen and what it's for.

Make one storyboard in one theme. It's Letterpress unless Robyn asks for another. Never make versions to compare.

## B-roll
```json
[{"type": "b-roll", "lines": [20, 21], "why": "<what these pictures add>",
  "cuts": [{"asset": 4}, {"asset": 4, "crop": [0.5, 0.3, 0.4, 0.4]}, {"asset": 11, "color": true}, {"asset": 15, "start": 12}]},
 {"type": "b-roll", "seconds": 5, "cuts": [{"asset": 15, "start": 30}, {"asset": 8}], "why": "A breath after something big"}]
```

- Two to six cuts, photos or film. Three or more looks best. Each one stays up at least 1.5 seconds, and changes land on the spoken words.
- Each cut can have its own `crop`, `move`, `color` and `start`. Left alone, they zoom in and out by turns.
- Every cut follows the same rules as a photo: cleared, looked at, on topic and credited on screen.
- With no `lines`, it plays for 3 to 8 `seconds` with no narration, in the main video only. It needs music.
- Mix maps in between runs when the story moves.

## Maps
Read the script for places first. Use a map when the story moves to a new state, country or part of the world, when a route matters, or when a viewer wouldn't know where a place is. Don't map every name.

```json
{"type": "drawn-map", "lines": [12, 13], "source": "<source id>", "why": "The story moves from one place to the next",
 "map": {
   "title": "<a short title>",
   "view": ["United States", "places"],
   "regions": ["<a state, country or lake to fill in>"],
   "places": [
     {"name": "<first place>", "at": [0.0, 0.0], "in": "<its state or country>", "found": "https://..."},
     {"name": "<second place>", "at": [0.0, 0.0], "in": "<its state or country>", "found": "https://...", "leg": "line", "via": [[0.0, 0.0]]}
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
- The cold open plays first, then `opening`. The very first picture has to be marked `proves`, and show what the title promised.
- In the first minute, one still holds for 7 seconds at most.
- After that, one still holds for 12 seconds at most. Split a longer stretch across two shots.
- No picture more than three times in one video, or twice in a row. Close-ups are counted on their own, up to three.
- Something new comes on screen at least once a minute.
- On-screen words stay up long enough to read twice. Maps need about 3 seconds, and a little more for each place.
- Change the kind of shot often. Follow a busy document with something quiet.
- Give each movement a reason: zoom in on a detail, pull out to show the place.
- Each Short is its own vertical video. Pick pictures that work tall.

The limits are starting points. Robyn can change them after the first video.

## What the check catches
Lines with no shot, overlaps, pictures that are off topic or not looked at, missing credits, and numbers or quotes that aren't in the approved script or concept.

It also compares the board with the last three videos and says when it feels too much like one of them.

For a drawn map, it also catches a place outside the state, country or lake you named, and names that aren't in the approved script or concept.

It can't tell if a picture suits its line, if a route went the way it's drawn, if names on screen are right, or if filler could mislead. Read the page from top to bottom and check those yourself. Then check the board against each of Robyn's rules, which the command lists. Fix any it breaks before Robyn sees it.
