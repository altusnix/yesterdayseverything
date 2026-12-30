# Rights and AI labels

- Accept an archive image only if its rights statement says public domain, CC0 or no known restrictions. Save the statement word for word.
- Archive film comes from the Library of Congress or the Prelinger Archives. Use a Prelinger film only if its page shows a license that allows commercial use. Don't copy its descriptions or shot lists.
- Modern stock video (Pexels, Coverr, Pixabay, Mixkit) is filler for gaps the archives can't cover. Check each clip's license, and never pass it off as the real event, place or person.
- If the rights are unclear, don't use the asset.
- Log every asset in `rights.json`: file, source url, collection, rights statement or license, date retrieved.
- Look in the archives first. Make an AI image only when no archive image covers the scene.
- Mark AI images `ai_generated: true` and save the prompt used.
- Never use stock footage of real events, news clips or broadcast video.
- Music is from YouTube Audio Library or a licensed service, and is logged too.
- Midjourney and Figma Weave are for Robyn to use by hand. Never automate them. Midjourney bans automated access, so don't install unofficial Midjourney APIs, MCP servers or bots.
- Robyn saves Midjourney files in `design/midjourney/`. Log each one that's used in `rights.json` with `ai_generated: true`, the prompt and "Midjourney" as the source. Ask Robyn for the prompt if it's missing.

## On-screen labels
- "AI reconstruction" in the corner of any realistic AI-made scene.
- "Archive photo, {collection}" as a lower third on archive images.
- "Source: {document}" under any quote or figure.

## Credits
- The YouTube description credits every source and every image, film or sound the video uses.
- Creative Commons work needs its title, creator, link and license in the description, and its creator and license on screen.
- Never drop a source or a licensed credit to fit YouTube's 5,000-byte limit.

## Upload flag
- Set `containsSyntheticMedia` from `metadata.json`, which gets it from the rights log.
