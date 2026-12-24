# Writing and voice skills

Use these for any words that viewers, readers or Robyn will see.

- **All prose** (scripts, descriptions, site copy, emails, docs, commit messages): load `robyn-voice` before drafting. For anything longer than a few lines, read its `samples.md` too.
- **Final pass on scripts and site copy:** the `voice-editor` agent. Tell it to keep every source tag, quote and fact as is. Run `episode-factcheck` after it, never before.
- **Titles and thumbnails:** `vidiq-packaging-studio`, then `robyn-voice`.
- **Keywords, tags and search:** `vidiq-youtube-seo`.
- Ask before any vidIQ call that spends credits.
- The rules in `sources-and-scripts.md` still win on accuracy, length and sourcing.

## At the start of each session
A startup hook confirms that `robyn-voice` is installed. Then:

1. Compare the skills available in this session with the list above.
2. If one is missing, or a new one looks better for a job here, tell Robyn in one line with the reason. If nothing changed, don't bring it up.
3. Never install, swap or edit a skill without Robyn's yes.

When Robyn rewords a draft, add the before/after pair to `~/.claude/skills/robyn-voice/samples.md`.
