# Research

Read this before step 6, and before opening sources for any other step.

## Where to look
- Start with "Where to find sources" on the topic page, then `bestSources` in `concepts overview`.
- Check `concept-data/keywords.csv` for searches that worked before.
- Look for primary sources first: government reports, court records, newspapers from the time, official histories, patents, catalogs, maps and letters.
- Use secondary sources to find primary ones. If you still use one, mark it `secondary`.
- Search with the words people used then, not only today's.

## Opening a source
1. Open the page or document itself. A search snippet or an AI summary is not a source.
2. Find the exact words that support the fact. Copy a short quote and note where it is: a page, section or heading.
3. Save it with `concepts add source`, with today's date as `lastOpened`. The command gives you its id.
4. If it won't open, save it with `lastOpened` as null and say what happened in `problems`. You can't cite it.

If the same document is on two sites, use the official copy.

## Scoring a source
Score how useful it is, 1 to 5, with a one-line reason.

- **5:** a primary record that settles the main facts
- **4:** a strong source for part of the story
- **3:** useful background
- **2:** thin, or hard to check
- **1:** wrong, or not worth opening again

## Facts
- One claim per fact, worded no more strongly than the source.
- **Fact:** the source says it, and nothing you found disagrees.
- **Disputed:** sources disagree. Cite each side and say what it claims in `side`. Don't pick a winner quietly.
- **Opinion:** someone's judgment. Name them in `holder`.
- "First", "only" and "invented by" need a primary source, or mark them disputed.
- Numbers, dates and names need their own quote.
- Mark a timeline date as `approximate` unless the source gives it exactly.

## People
Follow "People and crimes" in `.claude/rules/sources-and-scripts.md`. If you can't tell whether someone is living, treat them as living. These go in `needsOk`, one plain line each:

- any living person you want to name
- any claim of a crime or wrongdoing
- a living private person the story can't work without

Crime or wrongdoing by a living person has to stop and wait for Robyn's OK before it goes in a script.

## Searches
Save each search with `concepts add keyword`, including the ones that found nothing. Set `reuse` to `yes` only if it's worth running again. The next run reads these.

## Before the script
Say yes to all four, or stop and ask Robyn:

- Is the main fact sourced and right?
- Are there at least three primary sources?
- Has Robyn OK'd everything that needs it?
- Are there enough facts for 3,000 words without padding?
