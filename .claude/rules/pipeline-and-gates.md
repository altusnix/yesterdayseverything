# Pipeline and gates

## Episode files
Each `episodes/{slug}/` folder holds `brief.md`, `sources.json`, `script.md`, `claims.json`, `factcheck.md`, `rights.json`, `assets/`, `narration.mp3`, `timings.json`, `timeline.json`, `render.mp4`, `thumbs/`, `metadata.json` and `status.json`. Episodes made with `storyboard-producer` and `video-producer` also have `assets-review.json` (how each asset fits the script), `storyboard.json` (the shot list), `board/` (the storyboard the concept's Storyboard tab shows), `description.txt` and `credits.md` (the YouTube description and every credit) `sound.json` (where music starts and stops), `publish.md` (the upload day list), `thumbs/options.json` (the three thumbnails) `record.json` (the log and progress the concept's Video tab shows) and `production.json` (stages done, input hashes and Robyn's approvals in Robyn's words).

Finished videos also go to `~/Desktop/Yesterdays Everything/Videos/`, named `{slug}.mp4`, with Shorts as `{slug}-short-1.mp4` and `{slug}-short-2.mp4`. Never overwrite a finished video without asking. Audio, video, `assets/` and `board/` never go in git.

## Status order
idea, researched, scripted, script_approved, produced, uploaded_private, publish_approved, scheduled, published

- Status moves in this order only and never skips. The one step back: a Gate 2 rejection returns the episode to `produced`.
- If a step fails, leave the episode at its last good status and report the error.

## The two gates
- **Gate 1:** Robyn approves the script. `concept-collector` records that yes in the concept, in Robyn's words, or Robyn clicks Accepted on the concept's page and it's recorded as "Accepted on the site". For an episode made without `concept-collector`, Robyn merges the script pull request instead. Only one of these sets `script_approved`.
- **Gate 2:** Robyn approves the upload. Only that sets `publish_approved`. Robyn isn't using Slack, so check "Decisions" in `ROADMAP.md` for where approval happens.
- No agent approves or merges a script, approves an upload or bypasses a gate, even in a test. That includes clicking Accepted on the site or sending that request for Robyn.

## Uploads
- Always upload as private. The upload agent never makes a video public.
- Approved videos are scheduled for the next Tuesday at 10:00 America/Detroit.
- Never retry in a way that could upload twice.

## Code
- Keep each step in its own module, so a tool can be swapped if it shuts down or changes price.
- Put paid API calls behind a test mode, and log what each run uses.
- Claude API calls on this Mac use the `ant auth login` sign-in. Treat a blank value in `.env` as not set, so a blank `ANTHROPIC_API_KEY` never overrides it.
- Never hardcode a key. List new variables in `.env.example` with no values.
