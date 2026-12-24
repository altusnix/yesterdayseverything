# Yesterday's Everything

A history channel that tells the true backstory of everyday things, starting from Michigan and the Great Lakes. A pipeline researches, scripts, narrates, edits and uploads. Robyn approves every script and every upload.

`yesterdayseverythingbusinessplan.md` is the source of truth. Read the section that covers your task before you start. These files summarize it. If they disagree with it, the plan wins, except for "Decisions made" in `ROADMAP.md`. Those are Robyn's later calls and they come first.

## Where to look in the plan

- What's done and what's next: `ROADMAP.md`. Check items off as they're finished
- What to build next: "Setup steps" and "Claude Code prompts"
- What an episode covers: "Channel concept and series" and "Episode backlog"
- Descriptions, labels, About text: "Channel copy"
- Tools and costs: "Tech stack and software" and "Money needed to start"
- Order of the weekly run: "Pipeline architecture"
- What can go wrong: "Risks and how to handle them"

## House rules

- Every factual claim in a script has a source id from `sources.json`.
- Only cover people who died long ago, or public institutions. Name no living private person.
- No realistic AI image or voice of a real person. The one exception is the narration, which is a clone of Robyn's own voice.
- Label every AI-made realistic scene "AI reconstruction".
- Use only assets with a recorded rights status of public domain, CC0 or licensed.
- Narration is warm and plain, with short sentences, no em dashes and no hype words.
- Never upgrade a plan, start a subscription or buy anything. Only Robyn does that.
- Use only this Figma file: https://www.figma.com/design/6PA962ouHc5oZ4pE8tz0Ep/Yesterday-s-Everything. Never open, edit or create any other Figma file. It's on a free plan, so don't rely on paid Figma features.
- All Photoshop work for this channel belongs in this Adobe project: https://www.adobe.com/files/projects/urn:aaid:sc:VA6C2:e7777299-1d32-468a-8cb7-101d877f6db2. Don't use or change any other Adobe project.
- Secrets come from environment variables only. Never commit or print one.
- Every pipeline agent checks `PIPELINE_ENABLED` first and stops if it is off.
- Nothing renders or uploads before Robyn merges the script. Nothing goes public before Robyn approves the upload.

## Detailed rules

Claude Code loads these on its own. Codex and other tools: read the ones that apply before you work.

- `.claude/rules/follow-the-plan.md`: every task
- `.claude/rules/sources-and-scripts.md`: research, scripts, fact-checks, titles, descriptions
- `.claude/rules/writing-skills.md`: any prose, titles or descriptions
- `.claude/rules/rights-and-ai.md`: images, video, music, voice, AI labels
- `.claude/rules/pipeline-and-gates.md`: pipeline code, episode files, uploads, scheduling
