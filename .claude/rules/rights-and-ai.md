# Rights and AI labels

- Accept an archive image only if its rights statement says public domain, CC0 or no known restrictions. Save the statement word for word.
- If the rights are unclear, don't use the asset.
- Log every asset in `rights.json`: file, source url, collection, rights statement, date retrieved.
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

## Upload flag
- Set `containsSyntheticMedia` from `metadata.json`, which gets it from the rights log.
