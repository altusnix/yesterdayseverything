# Skills and agents guide

How every skill and agent for Yesterday's Everything works, what it needs from you and where its work goes. You don't need the chat that made them.

- [Where everything is](#where-everything-is)
- [Skill or agent](#skill-or-agent)
- [How a video gets made](#how-a-video-gets-made)
- [The skills](#the-skills)
- [The agents](#the-agents)
- [Commands you can run yourself](#commands-you-can-run-yourself)
- [Picking up where you left off](#picking-up-where-you-left-off)
- [Changing a skill or agent](#changing-a-skill-or-agent)

## Where everything is

| Folder | What's in it |
| --- | --- |
| `skills/` | Every skill, one folder each, and this guide |
| `skills/agents/` | Every agent, one file each. It's a link to `.claude/agents/`, so a change in either place is the same change |
| `.claude/skills/` | Links back to `skills/`, so Claude Code can find them. Don't delete them |
| `agents/` | The pipeline's code. It isn't the same as the agents in this guide. The skills and checkers run it for you |

Each skill folder has a `SKILL.md` with its full instructions and a `scripts/` folder. Most also have `references/`, with details the skill reads when it needs them.

Your files live on the Desktop, in `~/Desktop/Yesterdays Everything/`:

| Folder | What's in it |
| --- | --- |
| `Playlists Assets/` | Saved pictures, film and sound, with a rights log for each playlist |
| `Music/` | Tracks you downloaded, with their licenses |
| `Videos/` | Finished videos |
| `Finance/` | The ledger and receipts |

A folder appears the first time something is saved in it. `Music` is the exception. You make that one.

## Skill or agent

- **A skill** works with you in the chat. It asks questions and stops for your approval.
- **An agent** works away from the chat and reports back. It starts fresh, so it can check work it didn't make.
- **A script** does anything with one right answer, such as totals and file checks. Skills and agents both run them.

To start a skill, ask for what you want or type its name, such as `/finance`. To start an agent, ask for it by name: "Have the auditor check everything." New ones may need a new session before they show up.

## How a video gets made

| Step | Who does it | What you do |
| --- | --- | --- |
| 1. Pick a topic, research it and write the script | `concept-collector` | Approve the pitch and the concept |
| 2. Check every claim | `fact-checker` agent | Look at what it flags, then approve the script |
| 3. Find pictures, film and sound | `asset-collector` | Pick what to save |
| 4. Check the pictures and make the storyboard | `storyboard-producer` | Pick three titles and approve the storyboard |
| 5. Narrate and build it | `video-producer` | Listen to a few lines, then OK the first minute |
| 6. Look over the finished video | `video-qa` agent | Listen to the moments it lists |
| 7. Final look | `video-producer` | Watch it, approve it and pick a thumbnail |
| 8. Check the paper trail | `auditor` agent | Read what's broken, if anything |

**Each part has its own state.** The pitch, concept, script, storyboard and video are each Created while they're being worked on, Needs approval once they're ready for you, then Accepted. Change them at the top of a concept's page. Going back asks for a reason, and every part after it needs approval again. A concept is only finished once its video is accepted.

**Checks come first.** The script can't need approval until the fact-check passes. The video can't until `video-qa` passes that exact build.

Every concept's page on the site has a **Copy link** button. Paste that link to `concept-collector`, `asset-collector`, `storyboard-producer` or `video-producer` to say which concept you mean.

Nothing is uploaded. That step isn't built yet, and publishing will need its own yes from you.

`finance` runs on its own schedule. Use it any time money moves.

## The skills

### concept-collector

Decides what a show is about, collects sourced facts and writes the script.

- **Say:** "What should we make next?" or name a topic. It also does small jobs, like adding an idea or logging a correction.
- **You approve:** the pitch, the concept and the script. Approving the script also clears it for video, so there's no second approval. Say yes in the chat, or click **Accepted** on the concept's page.
- **It makes:** a concept with its sources, a script of 3,000 to 4,000 words, two Shorts, titles, a description and a list of pictures to find.
- **Saved in:** `concept-data/`, and shown on the Concept Collection site.
- **It won't:** use a fact without a source it opened, or change work you approved unless it's reopened first.
- **Full instructions:** [SKILL.md](concept-collector/SKILL.md)

### asset-collector

Finds the pictures, maps, documents, film, graphics and sounds a concept needs.

- **Say:** "Collect assets for this" and give it the concept's link. The script has to be approved first.
- **You do:** choose what to save. It shows you the finds on the Concept Collection site, with the video clips listed first.
- **It makes:** saved files, each with a rights entry. A search usually takes 10 to 20 minutes, or over an hour when a source is busy.
- **Saved in:** `Playlists Assets/`, by playlist.
- **It won't:** pick for you, make AI images, or save anything with unclear rights until you OK that item.
- **Full instructions:** [SKILL.md](asset-collector/SKILL.md)

### storyboard-producer

Turns a finished concept and its saved pictures into a storyboard: every shot in order, before any video is made.

- **Say:** "Storyboard this" and give it the concept's link.
- **You do:** pick three titles to test, then ask for changes until the storyboard is right.
- **You approve:** the storyboard. Say yes in the chat, or click **Accepted** on the concept's page.
- **It makes:** a check of every picture against the script, a list of what's missing, and a storyboard with each shot's picture, narration, camera, sound, length and transition. Anything still missing gets a marked place for video or an image.
- **It remembers:** each change you ask for, in your words, with a rule for next time. Every later storyboard starts from those rules.
- **Saved in:** `episodes/`, and shown on the concept's Storyboard tab.
- **It needs:** `PIPELINE_ENABLED=true` in `.env`, which only you turn on.
- **It won't:** reword the script, look for pictures or make any video.
- **Full instructions:** [SKILL.md](storyboard-producer/SKILL.md)

### video-producer

Turns an approved storyboard into a video and Shorts, ready to upload.

- **Say:** "Make the video" and give it the concept's link. The storyboard has to be approved first.
- **You do:** listen to a few lines, OK a one-minute sample before the full build, and pick a thumbnail.
- **You approve:** the finished video.
- **It makes:** the narration, the video, Shorts, captions, three thumbnails, the YouTube description, credits and an upload day list.
- **Saved in:** `episodes/`, and shown on the concept's Video tab. It's copied to `Videos/` once you approve.
- **It needs:** `PIPELINE_ENABLED=true` in `.env`, which only you turn on, and a recording of your voice. Without the recording it uses a stand-in voice and marks the video DRAFT.
- **It won't:** start without an approved storyboard, reword the script, look for pictures, download music, upload or publish.
- **Full instructions:** [SKILL.md](video-producer/SKILL.md)

### finance

Keeps the channel's books: one ledger and a folder of receipts.

- **Say:** "Log this receipt", "What have we spent this year?" or "What's due this month?"
- **You do:** give it receipts and answer a few questions, such as what share of a cost is for the channel.
- **It makes:** totals by month, category and episode, a list of upcoming subscription charges and a list of missing receipts. A script does all the math.
- **Saved in:** `Finance/`. `ledger.csv` opens in Numbers or Excel, and receipts are sorted by year. None of it goes in git.
- **It won't:** buy, pay or cancel anything, delete an entry or give tax advice. A mistake is voided, and its row stays. Money to set aside is worked out only from a percent your CPA gives you.
- **Full instructions:** [SKILL.md](finance/SKILL.md)

## The agents

### The checkers

These three check the work and never do it.

| Agent | What it checks | When it runs | What you get |
| --- | --- | --- | --- |
| [`fact-checker`](agents/fact-checker.md) | Opens the source for every claim and compares the exact wording | `concept-collector` runs it after the voice edit. Run it again after any change to the wording | Pass or fail, a verdict for each claim, and every living person, claim of wrongdoing and number for you to look at |
| [`video-qa`](agents/video-qa.md) | Captions, labels, pictures, sound levels and pacing in the finished video | `video-producer` runs it before you watch | What to fix first, what's worth a look and moments to listen to |
| [`auditor`](agents/auditor.md) | Approvals, rights logs, sources and the business plan | Ask for it after each setup step and before an upload | What's broken, what's missing and what it couldn't check |

Know their limits:

- **`fact-checker`** must never be the one that wrote the script. A source it can't open counts as a fail.
- **`video-qa`** can't hear, and it sees still frames, not motion. Listening and watching are still yours.
- **`auditor`** doesn't redo the other two checks. It confirms they happened.

### One step by hand

These are for an episode made without `concept-collector`. Run them in this order, with the episode's short name:

1. [`episode-research`](agents/episode-research.md) gathers the sources. It's on hold until you say go.
2. [`episode-script`](agents/episode-script.md) writes the script from those sources only.
3. `fact-checker` checks it, then opens a pull request. Merging it is your approval.
4. [`episode-assets`](agents/episode-assets.md) finds archive images and logs their rights.

### Helpers from outside this project

`voice-editor` edits scripts to sound like you, and `robyn-voice` is the writing guide behind it. Both live in `~/.claude/`, so they work in every project and aren't saved in this repo.

## Commands you can run yourself

The skills run these for you. Run them from the project folder. They need Node 22.18 or newer.

| Command | What it shows |
| --- | --- |
| `npm run concepts -- overview` | Concepts waiting on you |
| `npm run videos -- status <slug>` | What's done on a video and what comes next |
| `npm run qa -- <slug>` | Measured problems in a finished video, with frames to look at |
| `npm run audit` | Broken approvals, rights and sources in every episode. Add a slug for just one |
| `npm run money -- total 2027` | The year's spending and income |
| `npm run money -- check` | Missing receipts and charges that aren't logged |
| `npm run episodes` | Every episode and its status |

`<slug>` is an episode's short name, which is its folder name in `episodes/`.

## Picking up where you left off

Your approvals and progress are saved in files, not in the chat. In a new session, say one of these:

- **A concept:** "What concepts are waiting on me?"
- **A search:** "Resume the asset search for" and the concept's link.
- **A storyboard:** "Continue the storyboard for" and the concept's link.
- **A video:** "Where are we on this video?" and the concept's link.
- **The books:** "Check the books."
- **The whole project:** read `ROADMAP.md`. It has what's next and every decision you've made.

## Changing a skill or agent

1. Say what you want changed. Claude edits the files in `skills/` or `.claude/agents/`.
2. `asset-collector` and `video-producer` each have a `references/maintaining.md`, which says what each file does. The one in `video-producer` covers `storyboard-producer` too, because they share the same commands.
3. The site's "How this works" page is made from this guide, so a change here shows up there too. Keep the headings it uses: How a video gets made, The skills, The agents and Picking up where you left off.
4. Update this guide if what it does, what it needs or where it saves has changed.
5. Run `npm run check` and `npm test`. One test fails if a skill or agent is missing from this guide, or if a link or command here is wrong.
