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
- How each skill and agent works: `skills/README.md`
- What can go wrong: "Risks and how to handle them"

## Commands

Run these from the project folder. They need Node 22.18 or newer.

- `npm run episodes`: list the backlog and each episode's status
- `npm run episode:new -- <id>`: start an episode folder from `backlog/backlog.csv`
- `npm run episode:move -- <slug> <status>`: move an episode one step. It can't set the two approval statuses
- `npm run agent -- <name> <slug>`: run a pipeline agent. It stops unless `PIPELINE_ENABLED=true`
- `npm run videos`: list the commands that `storyboard-producer` and `video-producer` share. `npm run videos -- check "<concept link>"` shows the concept and changes nothing. `npm run videos -- start "<concept link>"` turns a finished concept into an episode folder, and `npm run videos -- assets <slug>` checks its pictures against the script. Run `npm run videos -- status <slug>` to see what comes next. All but `check` and `lines` also needs `PIPELINE_ENABLED=true`
- `npm run concepts -- overview`: show the concepts waiting on Robyn
- `npm run qa -- <slug>`: list measured problems in a finished video, with frames to look at
- `npm run audit`: list broken approvals, rights and sources in every episode. Add `-- <slug>` for just one
- `npm run money -- total <year>`: show the year's spending and income. `npm run money -- check` lists missing receipts and charges that aren't logged
- `npm run brand`: show Robyn's brand kit at http://localhost:8794
- `npm run check` and `npm test`: run both before committing pipeline code

Change a status only with `episode:move` or `moveEpisode()`, never by editing `status.json` or the CSV. They keep the two in step. Make every agent with `defineAgent()`, which checks the switch first.

## House rules

- Every factual claim in a script has a source id from `sources.json`.
- Naming real people, in full under "People and crimes" in `.claude/rules/sources-and-scripts.md`:
  - People who have died: name them freely, with a source for each fact.
  - Living people with a public role in the story: name them for what they publicly did, with a source.
  - Living private people: leave the name out unless they agree or the story truly needs it.
  - Crime or wrongdoing by a living person: court records or official findings only, in their exact words, and Robyn's OK first.
  - Disputed facts: say that accounts differ.
- No realistic AI version of a real person's face or voice. The one exception is the narration, which is a clone of Robyn's own voice. Archive photos of people need cleared rights.
- Label every AI-made realistic scene "AI reconstruction".
- Use only assets with a recorded rights status of public domain, CC0 or licensed.
- Narration is warm and plain, with short sentences, no em dashes and no hype words.
- Never upgrade a plan, start a subscription or buy anything. Only Robyn does that.
- Use only this Figma file: https://www.figma.com/design/6PA962ouHc5oZ4pE8tz0Ep/Yesterday-s-Everything. Never open, edit or create any other Figma file. It's on a free plan, so don't rely on paid Figma features.
- All design work follows Robyn's brand kit in `~/Desktop/Yesterdays Everything/Branding/yesterdays-everything-brand-kit/`. Read its `README.md` first, then the page for the look you're using. Every video uses the Letterpress look unless Robyn asks for another, and only one look. Never redraw the logo. Read the kit from there. Don't change it or copy it into this repo.
- Photoshop files stay on Robyn's Mac, in `design/`, which git ignores for PSDs. Don't use Google Drive or Adobe cloud storage for them.
- Secrets come from environment variables only. Never commit or print one.
- Every pipeline agent checks `PIPELINE_ENABLED` first and stops if it is off.
- Nothing renders or uploads before Robyn approves the script (Gate 1 in `.claude/rules/pipeline-and-gates.md`). Nothing goes public before Robyn approves the upload.

## Detailed rules

Claude Code loads these on its own. Codex and other tools: read the ones that apply before you work.

- `.claude/rules/follow-the-plan.md`: every task
- `.claude/rules/sources-and-scripts.md`: research, scripts, fact-checks, titles, descriptions
- `.claude/rules/writing-skills.md`: any prose, titles or descriptions
- `.claude/rules/rights-and-ai.md`: images, video, music, voice, AI labels
- `.claude/rules/pipeline-and-gates.md`: pipeline code, episode files, uploads, scheduling
