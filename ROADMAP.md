# Yesterday’s Everything: roadmap

Everything your business plan needs, in order, with its own target dates. Boxes marked **You** need you. Boxes marked **Claude** are mine to build. You make every purchase and upgrade.

Last updated Dec 30, 2026.

## Do these now
Everything else can wait.
- [ ] **You:** search the channel name with Michigan and USPTO, then buy yesterdayseverything.com
- [ ] **You:** sign in to the GitHub tool once: `gh auth login`

## Already done
- [x] Channel name chosen and YouTube handle claimed
- [x] Microphone and Claude Pro
- [x] Business plan, project rules, episode agents and startup voice check
- [x] ElevenLabs connected to Claude Code, on the Free plan
- [x] Photoshop 2026 script test: headline swapped and two thumbnails exported
- [x] Figma file chosen
- [x] Brand kit finished, with three looks. See it with `npm run brand`

## 1. Name and business · by Jan 10
- [ ] **You:** finish the name checks and buy the domain
- [ ] **You:** open a business bank account and put every subscription on its card
- [ ] **You:** start one income and expense spreadsheet and keep receipts
- [ ] **You:** get media liability insurance quotes
- [ ] **You:** book one meeting with a Michigan CPA about tax

## 2. Accounts and keys · by Jan 10
- [x] **You:** dedicated Google account with two-step verification
- [x] **You:** YouTube Brand Account, verified by phone for long uploads and custom thumbnails
- [x] **You:** Google Cloud project and sign-in keys, saved in `.env`
- [x] **You:** YouTube sign-in, with the Google app published so the token lasts
- [x] **You:** Google’s ownership and branding checks for purpleutter.com. Keep both Google codes on the site
- [ ] **You:** turn on Vertex AI, only when we get to images. It needs billing
- [x] **You:** Claude account, with a Yesterday’s Everything project in the Claude app
- [x] **You:** Claude Console API key with a monthly spending limit
- [x] **You:** private GitHub repo: https://github.com/altusnix/yesterdayseverything
- [x] **You:** Cloudflare, linked to the GitHub repo
- [x] **Claude:** put the home, contact, privacy and terms pages live at https://purpleutter.com. Only `site/public` is published
- [x] **You:** Midjourney account. It can’t be connected, so you make images by hand and save them in `design/midjourney/`
- [ ] **You:** vidIQ or TubeBuddy
- [x] **You:** api.data.gov key, for searching Smithsonian images
- [ ] **You:** pick a newsletter tool, a book affiliate program and a music source
- [x] **Claude:** set up `.env` and a checker, `scripts/check-env.sh`
- [x] **You:** sign in to Claude Console with `ant auth login`, so no key is needed on this Mac

## 3. Voice and look · by Jan 10

**Voice**
- [x] **Claude:** install Chatterbox and its voice model on your Mac, in `~/ChatterboxTTS`
- [ ] **Claude:** confirm it runs, using its default voice
- [ ] **You:** record about a minute of reading in a quiet room, saved as a WAV
- [ ] **Claude:** make a sample in your voice, then a longer one to check it holds up
- [ ] **You:** approve the sample, or choose to record the episodes yourself

**Look**
- [x] **You:** design the logo and banner
- [x] **Claude:** build a localhost page for looking through the brand kit
- [ ] **You:** make three layered thumbnail templates in Photoshop. The kit’s blanks are flat JPGs
- [x] **Claude:** build the map style from your map boards, in all three looks. You approved it January 1, 2027
- [ ] **You:** design the title card and lower thirds as stills. The kit has openings and labels to start from
- [ ] **Claude:** script the thumbnail exports from your templates
- [ ] **Claude:** animate the title card in Remotion, during the build in section 4

## 4. Build the pipeline · Jan 11 to Feb 21
- [x] **Claude:** install FFmpeg and the GitHub CLI, then add the pipeline folders and 50-episode backlog (prompt 1)
- [ ] **Claude:** research, script and fact-check (prompts 2–4)
- [ ] **Claude:** read Mixkit’s video licenses before using any of its clips
- [ ] **Claude:** archive images, archive film, stock filler and rights log (prompt 5)
- [ ] **Claude:** narration and video render (prompts 6–7)
- [ ] **Claude:** thumbnails from your Photoshop templates, metadata and private upload (prompts 8–9)
- [ ] **Claude:** script and upload approvals (prompt 10)
- [ ] **You:** watch one full test episode and approve the look, sound and pacing

## 5. Channel setup and pilots · Feb 22 to Mar 14
- [ ] **You:** add the About text, banner, playlists and upload defaults
- [ ] **You:** approve a channel trailer
- [ ] **You:** review the scripts and uploads for all three pilots: Sears houses, the Carl D. Bradley and the Purple Gang
- [ ] **Both:** publish them a week apart with sources, affiliate links and disclosures
- [ ] **You:** pin the sources comment and answer corrections

## 6. Pick the format · Mar 28
- [ ] **Claude:** compare how well each pilot held viewers
- [ ] **You:** choose the format and series to lean on
- [ ] **Claude:** reorder the backlog to match, once you approve

## 7. Go weekly · from Mar 29
- [ ] **Claude:** turn on the Monday run (prompt 11)
- [ ] **Claude:** build the episode site with sources, corrections and email signup (prompt 12)
- [ ] **Claude:** build the monthly analytics report (prompt 13)
- [ ] **You, weekly:** review one script and one upload, about 3–5 hours in all
- [ ] **You, monthly:** read the report, plan episodes and update the books
- [ ] **You, quarterly:** read YouTube’s monetization policy and set aside estimated tax
- [ ] **Both, Jun 28:** 90-day review. If reviews pass 5 hours a week, go to every two weeks before cutting them
- [ ] **Both, from Nov 1:** run the snowboarding history episodes

## 8. Start earning · target Dec 31, 2027
- [ ] **Both:** track progress to 8,000 watch hours in 365 days, about 1,200 views an episode by your plan’s math
- [ ] **You:** turn on fan funding when you reach its lower bar
- [ ] **You:** apply to the Partner Program, link AdSense and submit your W-9 that day
- [ ] **Claude:** build a one-page media kit for sponsors once views are steady
- [ ] **You:** decide on the LLC again before the channel earns. Your plan has the filing steps and fees
- [ ] **You:** look at a trademark once the name has an audience

## Decisions made
- **LLC:** not now, maybe later.
- **Finished videos:** saved in `~/Desktop/Yesterdays Everything/Videos`.
- **ElevenLabs:** Free plan only, no upgrade.
- **Slack:** not using it.
- **Narration:** trying Chatterbox first. ElevenLabs Free doesn’t allow commercial use.
- **Later episodes:** not planning that far ahead yet.
- **Website:** at purpleutter.com.
- **Brand kit:** stays in `~/Desktop/Yesterdays Everything/Branding`. Claude works from that copy and never changes it.
- **Design files:** Photoshop files stay on your Mac. We’re not using Google Drive or Adobe storage.
- **Footage:** archives first, from the [Library of Congress](https://www.loc.gov/free-to-use/public-domain-films-from-the-national-film-registry) and [Prelinger Archives](https://help.archive.org/help/prelinger-archive/). Pexels, Coverr, Pixabay and Mixkit fill gaps. Every clip’s link and license goes in `rights.json`. Details are in “Film and stock footage” in the plan.
- **Naming people:** people who have died can be named, with sources. Living people only for their public role. Living private people stay unnamed unless they agree or the story truly needs it. The full rules are in `.claude/rules/sources-and-scripts.md`.
- **Order:** admin first. Scripts and voice are off hold as of Dec 30, 2026. The research agent is still on hold until Robyn says go.
- **Script approval (Gate 1), Dec 30, 2026:** approving the script in `concept-collector` counts as Gate 1. There's no second approval through a pull request. Episodes made without it still use the pull request.
- **Approving on the site, Jan 1, 2027:** the pitch, concept, script, storyboard and video each have their own state on a concept's page, and clicking Accepted approves that part. Accepting the script counts as Gate 1. A concept is finished once its video is accepted. The fact-check has to pass before the script, and QA before the video. Accepting the video doesn't approve publishing. Only Robyn clicks it.
- **Video narration, Dec 30, 2026:** a Chatterbox clone of Robyn’s voice. Drafts use Chatterbox’s default voice.
- **Where `video-producer` stops, Dec 30, 2026:** at ready-to-upload files. Uploading is a separate step.
- **Video approvals, Dec 30, 2026:** Robyn approves twice, first the storyboard, then the finished video. Neither one approves publishing.
- **Choosing the video, Dec 30, 2026:** Robyn gives `storyboard-producer` a concept’s link each time, and it works only from that. It reads the concept, checks the pictures, says what’s missing, then storyboards. No video is made until Robyn approves the storyboard. The skill names no real concept or its assets in its guides, code or tests, and a test checks that.
- **Credits, Dec 30, 2026:** the YouTube description lists every source and every image used. Licensed images are credited on screen too.
- **YouTube playbook, Jan 1, 2027:** the advice that fits this channel is in `skills/storyboard-producer/references/playbook.md` for titles, intros, pacing, b-roll and joins, and `skills/video-producer/references/finishing.md` for sound, thumbnails and descriptions.
- **Episode length, Jan 1, 2027:** stays at 20 to 30 minutes. The playbook’s 8 to 15 isn’t used.
- **Sound level, Jan 1, 2027:** the finished video is mixed to -14 LUFS. The narration file stays at -16, as the plan says.
- **Thumbnails, Jan 1, 2027:** three options per video, drawn with the brand kit, four words at most. The tools for it live outside the project.
- **Theme, Jan 1, 2027:** Letterpress for every video, unless Robyn asks for another. One theme and one storyboard per video, never several versions. This replaces the brand kit’s theme for each playlist.
- **Storyboard, Jan 1, 2027:** the standard director’s format: numbered panels with shot size, action, narration, camera, sound, length, transitions, and marked places for video and images. It shows on the concept’s Storyboard tab in the Concept Collection site, not on its own page.
- **Storyboard changes, Jan 1, 2027:** each change Robyn asks for is saved in `episodes/storyboard-edits.json` with Robyn’s words, what changed and a rule for later. Every new storyboard starts from those rules.
- **Two skills, Jan 1, 2027:** `storyboard-producer` checks the pictures and makes the storyboard, and ends at Robyn’s approval. `video-producer` starts from there. They share the same commands and records.
- **Video log, Jan 1, 2027:** everything `storyboard-producer` and `video-producer` do shows on the concept’s Video tab in the Concept Collection site. Pictures in a saved video are marked Used in the Library.
- **Music, Jan 1, 2027:** Robyn downloads it into `~/Desktop/Yesterdays Everything/Music` with its license logged. Claude never downloads or buys any.
- **Checkers, Jan 1, 2027:** three agents check the work and never do it: `fact-checker` for scripts, `video-qa` for finished videos and `auditor` for approvals, rights, sources and the plan. They replace `episode-factcheck` and `plan-check`.
- **Books, Jan 1, 2027:** the `finance` skill keeps one ledger and the receipts in `~/Desktop/Yesterdays Everything/Finance`, never in git. Robyn supplies receipts, and a script does the math.

## Decisions I need from you
- Where do you approve uploads without Slack? I’d use a second GitHub pull request. Merging it approves the upload.

## Different from the business plan
The plan now has your footage sources, added Dec 24, and your new Gate 1, added Dec 30. These differences come from what you’ve told me since.
- **Design tools:** Photoshop and your brand kit do most of the work your plan gives Figma. Figma is optional, and only in the one file you gave me.
- **Voice and approvals:** Chatterbox instead of a paid ElevenLabs clone, and no Slack.
- **Naming people:** the plan covers only people who died long ago. Your newer rules, under “Decisions made”, replace that.
- **Title card:** Remotion animates it instead of Figma Motion.
- **Thumbnails:** they need Photoshop open on your Mac, so that step can’t run on GitHub’s machines.

## Checked Dec 24
- **Uploads:** I had warned that YouTube might lock API uploads to private. Google’s [revision history](https://developers.google.com/youtube/data/revision_history) says that limit ended Nov 2, 2026. Some older Google pages still show it, so we’ll test with one upload.
- **Backups:** this Mac has no Time Machine backup set up, so finished videos and your brand kit exist in one place only.
- **ElevenLabs Free:** its [help center](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) says Free has no commercial license, and published audio must credit ElevenLabs in the title.
