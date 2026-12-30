# Fields

Read this before you save anything. `concept-data/README.md` explains every field in every file. The examples here are made up.

Every command that takes a file wants JSON. `concepts add` takes one entry or a list. Leave out what you don't know, and the command fills in ids, dates and blanks. If anything's wrong, nothing is saved and it tells you why.

## Records

A source, with `concepts add source`. Adding the same link again updates it.

```json source
{ "title": "Made-up county report", "author": "Made-up County", "date": "1920", "url": "https://example.com/report", "type": "primary",
  "note": "What it covers", "goodFor": "Building dates", "score": 4, "scoreReason": "Gives exact dates", "lastOpened": "2026-01-02" }
```

An idea, with `concepts add idea`. `kind` is `topic` or `pitch`. `status` is `offered`, `saved`, `chosen`, `used` or `rejected`.

```json idea
{ "title": "The made-up barn that moved", "playlist": "housing", "status": "offered", "note": "Why it's worth telling", "links": ["https://example.com/report"] }
```

If it's flagged as a repeat and it is the same story, use `concepts add alias` with `{"id": "<idea id>", "title": "<other name>"}`. If it isn't, add `"different": [{"from": "<idea id>", "why": "<how>"}]`.

A pitch Robyn hasn't chosen. Put its angle, story and scores in `note`.

```json idea
{ "kind": "pitch", "title": "The made-up barn, told by its mover", "playlist": "housing", "status": "offered", "note": "Pitch for the-made-up-barn-that-moved. Angle: the mover. Two-sentence story. Unique 4, engaging 3, interesting 3, popular no data.", "links": ["https://example.com/report"] }
```

A search, with `concepts add keyword`. `purpose` is `topic research`, `YouTube search` or `asset search`. `reuse` is `yes` or `no`.

```json keyword
{ "term": "barn moving 1920", "description": "Looking for the mover", "where": "Web search", "playlist": "housing", "purpose": "topic research", "found": "Nothing useful", "reuse": "no" }
```

An anniversary, with `concepts add anniversary`.

```json anniversary
{ "playlist": "housing", "date": "1920-06-01", "event": "The made-up barn moves", "source": "S1" }
```

- **Correction:** `concept`, `wrong`, `fix`, `source`.
- **YouTube results:** `concept`, `link`, `published`, `title`, `views`, `watch_hours`, `ctr_percent`, `retention_percent`. The same link updates its row.
- **Run:** `since` (when the run started), `offered`, `chosen`, `approvals`, `searches`, `opened`. Tokens and cost are filled in.

## Concept sections

Save with `concepts write <slug> <file>`. Send only what changed. A section you send replaces the old one. `by` is `ai`, `robyn` or `source`. You can also send `title`, `playlist`, `alsoFits` and `needsOk`.

Step 3 is `direction`. Step 4 is `uniqueness`:

```json write
{ "sections": {
  "direction": [{ "question": "Whose side are we on?", "answer": "The mover's", "by": "robyn" }],
  "uniqueness": {
    "angle": "The mover", "surprise": { "text": "It crossed a frozen lake.", "url": "https://example.com/report" },
    "tags": [{ "name": "little known or widely misunderstood", "url": "https://example.com/report" }],
    "closest": [{ "title": "A made-up video", "url": "https://example.com/video" }], "howOursDiffers": "Uses the mover's own records", "thumbnail": "The barn on the ice",
    "scores": {
      "unique": { "score": 4, "reason": "One close video, and it skips the mover" }, "engaging": { "score": 3, "reason": "Will the ice hold?" },
      "interesting": { "score": 3, "reason": "People moved buildings all the time" }, "popular": { "score": null, "reason": "no data", "evidence": [] } },
    "by": "ai" } } }
```

A popular score needs evidence: `[{ "url": "https://...", "date": "2026-01-02" }]`.

Step 5 is `summary` and `plan`:

```json write
{ "title": "The made-up barn that moved", "sections": {
  "summary": { "story": "A short story paragraph.", "whyToday": "Why it matters now.", "by": "ai" },
  "plan": { "started": "Where it started", "questions": ["Who paid for it?"], "chapters": ["The barn", "The ice", "The new farm"], "risks": ["Only one record of the route"], "by": "ai" } } }
```

Step 6 is `sources`, `facts`, `timeline` and `notes`. List every source id the concept uses, most important first. The site puts primary ones on top.

```json write
{ "needsOk": ["Names the owner's grandchild, who is living"], "sections": {
  "sources": ["S1", "S2"],
  "facts": [
    { "id": "F1", "kind": "fact", "text": "The barn moved in 1920.", "holder": null, "citations": [{ "source": "S1", "quote": "moved in 1920", "where": "p. 4", "side": null }] },
    { "id": "F2", "kind": "disputed", "text": "Who paid for the move.", "holder": null, "citations": [
      { "source": "S1", "quote": "paid by the county", "where": "p. 5", "side": "The county paid" }, { "source": "S2", "quote": "at his own cost", "where": "p. 2", "side": "The owner paid" }] },
    { "id": "F3", "kind": "opinion", "text": "It was the finest barn in the county.", "holder": "A made-up neighbor", "citations": [{ "source": "S2", "quote": "the finest", "where": "p. 3", "side": null }] }],
  "timeline": [{ "date": "1920", "approximate": true, "event": "The barn moves", "sources": ["S1"] }],
  "notes": { "people": ["The mover"], "places": ["The lake"], "oldNames": ["Building mover"], "storyIdeas": ["Follow the ice road"], "by": "ai" } } }
```

Step 9 is `titles`, `description` and `youtube`. `titles` holds the four other options. The main one is the concept's `title`.

```json write
{ "sections": {
  "titles": { "options": ["One", "Two", "Three", "Four"], "by": "ai" },
  "description": { "text": "A hook.\n\nChapters\n00:00 The barn\n[chapter time] The ice\n\nSources\n1. Made-up county report\nFull source notes: [episode page link]\n\nAbout this video: researched from the sources above, narrated by an AI model of my voice.", "by": "ai" },
  "youtube": { "keywords": ["barn moving"], "tags": ["history"], "searchDescriptions": ["How a barn crossed a lake"], "by": "ai" } } }
```

Step 8 is `factcheck`. `result` is `pass` or `fail`:

```json write
{ "sections": { "factcheck": { "date": "2026-01-02", "checkedBy": "A separate agent", "result": "pass",
  "lines": [{ "claim": "The barn moved in 1920.", "verdict": "supported", "note": "S1, p. 4: moved in 1920" }], "flags": ["Number: 1920"] } } }
```

## Script and asset list

`concepts write <slug> - --script <file.md> --assets <file.json>` saves both. The asset list looks like this:

```json assets
[{ "term": "barn moving", "backup": "house moving", "shows": "A building on rollers", "fact": "F1", "years": "1915-1925", "places": ["Michigan"], "oldNames": ["building mover"], "avoid": ["Barn raisings"] }]
```
