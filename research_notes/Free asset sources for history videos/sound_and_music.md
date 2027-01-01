# Sound effects, music, historic recordings, oral histories and natural sound

All checks were made on 2026-12-30. How each claim was checked is marked:
- **API tested**: a small keyless request was made and the reply read directly.
- **Opened**: the official page was read through a page-summarizing tool. Quotes come from that tool, so recopy the exact wording from the page before logging it in `rights.json`.
- **Search only**: seen in search results, page not opened.
- **UNVERIFIED**: could not be opened (reason given).

Not legal advice. "Composition" means the notes and lyrics. "Recording" means one captured performance. A music track is only clear when both are clear.

**House-rule conflict for Robyn to decide:** `.claude/rules/rights-and-ai.md` says music comes "from YouTube Audio Library or a licensed service". Public-domain 78s, the National Jukebox and military bands fall outside that wording. Incompetech and ccMixter are CC-licensed, and it is unclear whether they count as "a licensed service". The verdicts below cover rights only. They don't override that rule.

## Which sound effect sources allow commercial use, and which have APIs?

### Takeaway
The best no-key options are Wikimedia Commons audio (including 911 museum files of vanishing industrial sounds), GBIF/iNaturalist wildlife sound and Openverse. BigSoundBank (CC0), two National Park Service libraries (public domain) and the Sonniss GDC bundles are strong but web-only. Freesound and Openverse both have terms that matter for a channel that will earn money.

### Cited Findings

**Sources with an API**

| Source | Holds | License and verdict | Connection, limits, machine filter | Gotchas | Checked |
|---|---|---|---|---|---|
| Wikimedia Commons audio (global) | 4,044,727 audio files as indexed by [Openverse](https://api.openverse.org/v1/audio/stats/?format=json) | Per file. CC0/PD: **Use**. CC BY, BY-SA: **Check first** | No key. Already connected. Add `filetype:audio` to `gsrsearch`, namespace 6, and read `LicenseShortName` and `LicenseUrl` from `extmetadata` | Two of three searches returned `cirrussearch-too-busy-error` with HTTP 200, so the script must read the body and retry. The third returned a CC0 foghorn from East Brother Island Lighthouse | API tested: [Commons API](https://commons.wikimedia.org/w/api.php) |
| Work With Sounds / Sounds of Changes (Sweden, Finland, Slovenia, Poland, Germany) | Disappearing sounds of industrial society, recorded by museum staff. 911 files on Commons | Sampled files say CC BY 3.0: **Check first** (credit needed) | Commons `categorymembers` on `Category:Media from Work With Sounds` | Sampled files were `.webm` video, so extract the audio. The [Commons project page](https://download.osmand.net/wiki/Commons:Work_With_Sounds) (a mirror, search only) says CC BY 4.0, so log each file's own license. These are modern recordings of old machines | API tested for count and 3 files. Project site workwithsounds.eu returned 503: UNVERIFIED |
| Openverse audio (global) | Jamendo 644,711, Wikimedia 4,044,727, Freesound 591,899 ([stats](https://api.openverse.org/v1/audio/stats/?format=json)) | Per item. `cc0`/`pdm`: **Use** after checking the source page. `by`: **Check first** | No key needed. `GET https://api.openverse.org/v1/audio/?q=...&license=cc0,by,pdm`. Reply includes a ready-made `attribution` line | Response headers show anonymous limits of 100/min, 1,000/day and only **10 searches/day**. Terms ban scraping and using several machines to get round limits, and reserve the right to charge for commercial use ([terms](https://docs.openverse.org/terms_of_service.html)). It does not vouch for license data | API tested, terms opened |
| Freesound (Spain) | About 592,000 sounds in Openverse's index | CC0: **Use**. Attribution: **Check first**. Attribution NonCommercial: **Skip** | Free key as `token`; keyless call returned 401. Filter field is `license`, values `Attribution`, `Attribution NonCommercial`, `Creative Commons 0` ([resources](https://freesound.org/docs/api/resources_apiv2.html)). 60/min and 2,000/day; original downloads 30/min and 500/day ([overview](https://freesound.org/docs/api/overview.html)) | Original files need OAuth2; previews (MP3 about 128 kbps, OGG about 192 kbps) do not. "Terms for commercial use of the API will be negotiated on a case by case basis" ([API terms](https://freesound.org/help/tos_api/)). Terms also bar robots and scraping | Opened, API tested without a key |
| GBIF, mostly via iNaturalist (global) | Wildlife sound: 138,667 CC0 and 184,013 CC BY 4.0 records | CC0: **Use**. CC BY: **Check first** | No key. `https://api.gbif.org/v1/occurrence/search?mediaType=Sound&license=CC0_1_0&scientificName=...` (or `CC_BY_4_0`). 149 CC0 records for common loon | Record license and media license are separate. Filter on the record, then read `media[].license` and `rightsHolder` | API tested |
| iNaturalist direct | 252,121 observations with CC0 or CC BY sound | Same as GBIF | No key. `https://api.inaturalist.org/v1/observations?sounds=true&sound_license=cc0,cc-by` | API terms and rate limits not opened: UNVERIFIED | API tested |
| NASA audio | Podcasts, mission audio | **Check first** | No key. Same API as the existing connector with `media_type=audio` | NASA says its audio generally isn't subject to US copyright, but advises getting permission from identifiable people for commercial use, and third-party material is excluded ([media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)) | API tested, page opened |
| xeno-canto (Netherlands) | Bird and wildlife sound | Per recording. NC files: **Skip** | API v3 at `https://xeno-canto.org/api/3/recordings`. A keyless call returned 401, "Missing or invalid 'key' parameter", so a key is required | Third-party pages saying no key is needed are out of date. A [forum post](https://www.xeno-canto.org/forum/topic/37726) says NC recordings can't be used in monetized videos (search only). GBIF is the easier route | API tested. Terms page blocked by bot protection: UNVERIFIED |

**Web-only sources (add to the guided list)**

| Source | Holds | License and verdict | Gotchas | Checked |
|---|---|---|---|---|
| BigSoundBank (France) | 3,500+ sounds | CC0 1.0, commercial use allowed, no credit required: **Use** | Says its free sounds are not registered in Content ID. A free account gives a signed license certificate. No API mentioned | Opened: [license](https://bigsoundbank.com/licenses.html) |
| NPS Natural Sounds gallery (US) | Cannon and musket fire, reveille, boats, sirens, waves, thunder, wildlife | "The files are in the public domain and may be downloaded": **Use** | Asks for credit. For the jazz and Native American music there, check the composition and performers separately | Opened: [gallery](https://www.nps.gov/subjects/sound/gallery.htm) |
| Yellowstone sound library (US) | Loons, wolves, geysers, horse-drawn wagon, wildfire, thunder | Public domain, "used without limitation": **Use** | Asks for National Park Service credit | Opened: [library](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm) |
| Sonniss GDC bundles (UK) | Professional effects | Commercial use, no credit required: custom license, **Check first**, then low risk | Can't be redistributed as sound effects, even altered. AI training is banned | Opened: [license](https://sonniss.com/gdc-bundle-license). Bundle sizes not checked |
| NOAA PMEL acoustics (US) | 8 whale calls as WAV | No rights statement on the page: **Check first** | Several calls are sped up 10x. Say so if it matters | Opened: [page](https://www.pmel.noaa.gov/acoustics/sounds_whales.html) |
| ZapSplat (UK) | Effects and music | Search results say monetized YouTube use is allowed with credit on free accounts: **Check first** | Downloads only through your own account | License page returned 403. Search only: [FAQ](https://www.zapsplat.com/faq-category/license-and-usage/) |
| Mixkit | Effects and music | **Check first**. Music and effects have separate licenses | Terms ban scripts or bots that mass download (cl. 9.10) | [Terms](https://mixkit.co/terms/) opened. The effects license text itself was not seen |
| Pixabay audio | Music and effects | Pixabay Content License: **Check first** | The [API docs](https://pixabay.com/api/docs/) cover images and videos only, so audio stays guided. AI-made audio is allowed on the site. Content ID risk is covered in the last section | Opened |

### Inferences

**What I would connect first (sound and music together)**
1. **Wikimedia Commons audio.** The connector exists. Add an audio filter, busy-error retries and the Work With Sounds category. Best fit for a channel about everyday things.
2. **National Jukebox through the existing `loc` connector.** Real period recordings with WAV links and dates. Needs a date gate, a composition check and Robyn's decision on the music rule.
3. **Incompetech's JSON catalog.** One keyless file with 1,443 tracks, all CC BY 4.0. The simplest background music source.
4. **GBIF sound.** Keyless, with a commercial-safe license filter. Good for loons, gulls, frogs and shorelines.
5. **Internet Archive audio.** The same search API as Prelinger. Large, but its rights metadata is weak, so "check first" throughout.

Openverse is a useful backup, but 10 anonymous searches a day is too few for a main source. Freesound's site licenses are fine. The open issue is whether an automated tool for a channel that will earn money counts as commercial use of its API. Ask Freesound first, or keep it guided.

### Gaps
- Limits for registered Openverse users were not found.
- ZapSplat's full license and Mixkit's sound effects license need to be read by hand.
- NOAA's site-wide disclaimer was not opened.
- Europeana's API answered 401 without a key, so its sound holdings were not measured.
- Not checked: Macaulay Library, British Library Sounds, Conserve the Sound, SoundBible.

## Which music sources are safe, and what did the Music Modernization Act change?

### Takeaway
In the US, recordings first published through 1925 are public domain today, and those from 1926 join them on January 1, 2027. The song needs its own check: compositions published through 1930 are free now, and 1931 compositions join them on the same day. For background music, Incompetech is the cleanest source with a machine-readable catalog.

### Cited Findings

**The law for US recordings made before February 15, 1972**
- Protection runs 95 years from first publication, plus a transition period that depends on the date. Nothing in this group is protected after February 15, 2067 — [17 U.S.C. 1401](https://www.law.cornell.edu/uscode/text/17/1401)

| Recording first published | Extra time after 95 years | Result |
|---|---|---|
| Before 1923 | Transition ended December 31, 2021 | Public domain since January 1, 2022 |
| 1923 to 1946 | 5 years | 100 years in total. 1926 recordings enter January 1, 2027 |
| 1947 to 1956 | 15 years | 110 years in total |
| Later, fixed before February 15, 1972 | Until February 15, 2067 | Enters after that date |

- The Library of Congress gives the same 100-year and 110-year terms in its National Jukebox rights text — [item JSON](https://www.loc.gov/item/jukebox-27607/?fo=json)
- The law has a noncommercial-use exception, which needs a search, a filed notice and a 90-day wait — [17 U.S.C. 1401(c)](https://www.law.cornell.edu/uscode/text/17/1401). It doesn't suit a channel that will earn money.

**Entering the US public domain on January 1, 2027** — [Duke Center for the Study of the Public Domain](https://cspd.law.duke.edu//publicdomainday/2027/)
- **Recordings from 1926**, including Louis Armstrong's Hot Five "Heebie Jeebies", Jelly Roll Morton's Red Hot Peppers "Black Bottom Stomp", Gene Austin "Bye Bye, Blackbird", Paul Whiteman "Valencia", King Oliver "JackAss Blues" and Bertha "Chippie" Hill with Armstrong "Trouble in Mind". Only the 1926 recordings qualify, not later ones by the same artists.
- **Compositions from 1931**, including "As Time Goes By", "All of Me", "Mood Indigo", "Minnie the Moocher", "Goodnight, Sweetheart" and "Life Is Just a Bowl of Cherries". The clock starts when the sheet music was published. Existing recordings of these songs stay protected.

**Music sources, with composition and recording kept apart**

| Source | Composition | Recording | Verdict | Connection and gotchas |
|---|---|---|---|---|
| Incompetech, Kevin MacLeod (US) | CC BY 4.0 for his own works. Arrangements of old tunes: check the track note | CC BY 4.0 | **Check first** (credit required), low risk | API tested: [pieces.json](https://incompetech.com/music/royalty-free/pieces.json) lists 1,443 tracks, all CC BY 4.0, with `isrc`, `feel`, `instruments`, `url`, `credit`. The [FAQ](https://incompetech.com/music/royalty-free/faq.html) allows monetized YouTube videos. Credit: title, "Kevin MacLeod (incompetech.com)", license name and link |
| National Jukebox, Library of Congress (US) | Check each song: published 1930 or earlier (1931 from January 1, 2027) | US public domain if first published 1925 or earlier (1926 from January 1, 2027) | **Check first** | API tested, no key. 21,126 items; 13,352 dated 1910 to 1922 and 2,250 dated 1923 to 1926. Use `dates=1910/1922`. The sampled item had a WAV link. See date warning below |
| Internet Archive 78s, George Blood collection (US) | Check each song | Same date rule | **Check first** | API tested: 187,039 items, 28,160 with `year` 1900 to 1925 and 1,355 with `date` in 1926. `https://archive.org/advancedsearch.php?q=collection:georgeblood AND year:[1900 TO 1925]&output=json`. Sampled items had no `licenseurl` or `rights` value, so rights can't be filtered |
| Internet Archive audio with a license tag | Per item | Per item | **Check first** | API tested: 454,895 audio items carry a public-domain license link and 10,802 carry this exact CC BY 4.0 link. Uploaders set these tags, so they aren't proof |
| UCSB Cylinder Audio Archive (US) | Check each song | Pre-1923 cylinders are described as public domain in the US | **Skip the UCSB files** unless UCSB agrees in writing | Its pages conflict. Search results show the [licensing page](https://cylinders.library.ucsb.edu/licensing.php) saying pre-1923 cylinders can be used for any purpose, while listing commercial fees for its transfers ($500 music, $250 spoken word minimum). The [FAQ](https://cylinders.library.ucsb.edu/help.php) puts the files under CC BY-NC 2.5. Licensing page returned 403: UNVERIFIED |
| Free Music Archive | Per track. A CC license may cover only what the artist owns | Per track | CC0: **Use**. CC BY: **Check first**. NC, ND, FMA-Limited: **Skip** | [License guide](https://freemusicarchive.org/License_Guide) opened. It says a video using a BY-SA track must carry BY-SA, and ND tracks can't go in videos. No API mentioned |
| ccMixter | Per track | Per track, often built from other people's samples | CC BY only: **Check first** | API tested, no key: `http://ccmixter.org/api/query?f=json&lic=by&tags=instrumental`. Without `lic=by`, the first result was NC |
| Jamendo | Per track | Per track | **Skip** the API | [API terms](https://devportal.jamendo.com/api_terms_of_use) allow free use only for noncommercial purposes, and count advertising revenue as commercial. Openverse indexes Jamendo with license filters |
| Musopen (US) | Mostly old classical works; check each | Per track, label varies | **Check first** | [FAQ](https://musopen.org/faq/) and API page both blocked (403 and a bot check). Search results say it doesn't guarantee user uploads are public domain. UNVERIFIED |
| US military bands | Check each work. Sousa-era marches may be free, modern arrangements may not | Public Knowledge argues they are US government works with no copyright | **Check first** | Marine Band told Public Knowledge that its "not for sale" wording applies only to its free CD mailing program — [Public Knowledge](https://publicknowledge.org/?p=15046) (advocacy source, opened). Marine Band and Air Force pages returned 403: UNVERIFIED |
| IMSLP scores (global) | Reviewed for Canada, US, EU and Taiwan | No verdict: recordings need their own license check | Scores: **Check first**. Good for showing sheet music | API tested: `https://imslp.org/api.php` (MediaWiki) answered without a key. [Disclaimer](https://imslp.org/wiki/IMSLP:General_disclaimer) says some determinations may be wrong |
| Mutopia scores | Public domain works | None (scores only) | PD: **Use**. CC BY, BY-SA: **Check first** | [Legal page](https://www.mutopiaproject.org/legal.html) opened. No API mentioned |
| Citizen DJ (Library of Congress) | Statement on each file | Statement on each file | **Check first** | [Guide](https://citizen-dj.labs.loc.gov/guide/) says its audio is free to use from a copyright perspective |
| LibriVox (global volunteers) | Public domain texts | Public domain in the US; may be sold | **Use** (spoken word, not music) | API tested: `https://librivox.org/api/feed/audiobooks/?format=json`. [Page](https://librivox.org/pages/public-domain/) warns that other countries may differ |

**Great 78 Project lawsuit**
- The labels and the Internet Archive settled in September 2025, on confidential terms — [Internet Archive blog](https://blog.archive.org/2025/09/15/an-update-on-the-great-78s-lawsuit/) (search only)
- TorrentFreak reports that many thousands of recordings were removed during the case — [TorrentFreak](https://torrentfreak.com/internet-archive-vs-music-labels-693m-copyright-battle-ends-with-confidential-settlement/) (search only)

### Inferences
- A simple rule for the script, recalculated each January 1: the recording passes if first published at least 101 calendar years ago (1925 in 2026, 1926 in 2027), up to the 1946 cutoff. The composition passes if published at least 96 calendar years ago (1930 in 2026, 1931 in 2027). Both must pass.
- **Date warning:** Jukebox dates look like recording dates (the sample gives a full day and matrix/take number). The law counts from publication. A disc cut in late 1926 may have come out in 1927, so confirm the release date before using anything from a boundary year.
- The Jukebox's rights text still tells users they need permission for protected items, and the sampled item, dated 1918, still carries a Sony/EMI courtesy note. Its age, not the rights line, is what clears it. Save the publication evidence with the asset.
- These dates are US law only. YouTube is worldwide, so a composer who died less than 70 years ago can still be protected in life+70 countries.
- Avoid CC BY-SA music unless Robyn is willing to put the finished video under BY-SA.

### Gaps
- The Copyright Office page I tried returned 404. The statute text covers the rule.
- Foreign recordings first published abroad were not researched.
- UCSB's Discography of American Historical Recordings, a likely source for release dates, gave no usable reply.
- FreePD and similar sites were not checked.

## Which oral history and historic speech collections can be used, and what personality or donor rights apply?

### Takeaway
No large oral history collection I found is cleared as a whole for a channel that earns money. Treat most as research only unless the item has its own clear rights statement or the speaker (or family) agrees.

### Cited Findings

| Collection | Rights position | Verdict | Checked |
|---|---|---|---|
| Veterans History Project, Library of Congress | "researchers must obtain permission from the veteran (or their next of kin)" before publication or exhibition. Staff may help make contact at vohp@loc.gov | **Research only** until permission is given | Opened: [FAQ](https://ask.loc.gov/veterans-history/faq/369365) |
| StoryCorps | Personal and noncommercial use only. Commercial use needs consent, and automated collection is banned | **Skip** as audio | Opened: [terms](http://archive.storycorps.org/terms-of-use) |
| NOAA Voices | Offered for "research, education and scholarly purposes". No reuse statement on the page | **Research only** until NOAA confirms | Opened: [page](https://www.noaa.gov/noaa-voices) |
| NASA oral histories and mission audio | NASA audio generally isn't copyrighted in the US. For commercial use, NASA advises permission from identifiable people, and says estates of deceased staff may hold rights | **Check first** | Opened: [guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) |
| NPS oral histories | The [collection guide](https://www.nps.gov/articles/000/guide-to-the-national-park-service-oral-history-collection.htm) is public domain. That doesn't settle the interviews | **Check first** | Search only |
| Vincent Voice Library, Michigan State University | Search results show "No Copyright" labels on some presidential recordings, and a collection of over 100,000 hours going back to 1888 | **Check first** per item. Strong Michigan lead | UNVERIFIED: the [about page](https://lib.msu.edu/vvl/about) came back empty and [item pages](https://d.lib.msu.edu/vvl/2063) said access is limited |
| Sleeping Bear Dunes oral histories, University of Michigan Deep Blue | Downloadable audio on Lake Michigan families and logging. Copyright was not transferred to the university | **Research only** until the holder agrees | Search only: [example](https://deepblue.lib.umich.edu/handle/2027.42/107603) |
| Mackinac Island resort folklore, Bowling Green State University | No known access restrictions; interviewees signed instruments of gift | **Check first**: ask the archive | Search only: [finding aid](https://lib-2023.bgsu.edu/findingaids/repositories/4/resources/415) |
| Northern Michigan University oral history project | Rights not seen | **Research only** for now | Search only: [site](https://archives.nmu.edu/oral_history/index.html) |

- The Library of Congress audio section returns 34,468 items for "oral history" — [LoC JSON API](https://www.loc.gov/audio/?fo=json&q=oral+history) (API tested). The existing `loc` connector can find them, but each needs its own rights check.
- National Archives guidance for presidential libraries says publicity rights are separate from copyright, and that users must make their own rights decisions — [NARA copyright guide](https://fdrlibrary.org/documents/356632/390886/NARA+Copyright+Guide/16c8e600-820d-4341-9b1c-e8b88c679a2e) (search only)
- The Jukebox rights text also warns that publicity or privacy rights may apply — [item JSON](https://www.loc.gov/item/jukebox-27607/?fo=json)

### Inferences
- An oral history can carry four separate rights: the speaker's words, the interviewer's or archive's recording, any donor agreement, and the speaker's publicity or privacy rights. "Free to listen" settles none of them.
- Safest historic speech: a US federal official speaking as part of the job, in a recording made by a federal agency. A broadcaster's recording of the same speech may have its own rights, and house rules bar broadcast clips anyway.
- Living private people fall under the house rule: no name or voice without their agreement.
- Quoting a short line from a transcript on screen with its source is a different question from playing the voice. It still needs a rights or fair use decision.

### Gaps
- State publicity laws were not researched. They vary, and some last after death.
- Vincent Voice Library terms should be read by hand. It is the best local lead here.
- Miller Center recordings, the FDR Library's audio and Densho were not opened.

## How do public-domain and Creative Commons recordings run into Content ID claims?

### Takeaway
YouTube's rules say public-domain and Creative Commons material can't be used as Content ID reference files, but wrong claims still happen. Keep proof for every track, and check the upload while it is private.

### Cited Findings
- YouTube lists public-domain recordings and compositions, Creative Commons or similar free content, and non-exclusively licensed content as ineligible for Content ID. It also lists sound effects, soundbeds and production loops, plus remasters and sound-alike recordings. Royalty-free production libraries must go to manual review — [YouTube Help](https://support.google.com/youtube/answer/2605065)
- Pixabay says some contributors register their tracks with Content ID, so licensed use can still trigger a claim. License certificates exist for registered tracks. For others, it says to keep the download link, file name and license summary — [Pixabay FAQ](https://pixabay.com/service/faq/)
- Kevin MacLeod describes two causes of claims on his music: people claiming it as their own, and new works built on it. He advises adding the credit, making the video private, then disputing — [Incompetech](https://incompetech.com/music/royalty-free/contentid.html)
- BigSoundBank says its free sounds are not in Content ID, and to cite its license page if a claim appears — [BigSoundBank](https://bigsoundbank.com/licenses.html)
- A music professor's uploads of old Beethoven and Wagner recordings were claimed, and most claims were later removed — [TorrentFreak](https://torrentfreak.com/?p=160722) (search only)
- Valid reasons to dispute include having the necessary rights, or a mistaken match. Giving credit, owning a copy or not monetizing are not valid reasons. The claimant has 30 days to answer a dispute and 7 days to answer an appeal. A valid removal request can lead to a strike — [YouTube Help](https://support.google.com/youtube/answer/2797454?hl=en)

### Inferences

| Risk | Sources | Why |
|---|---|---|
| Lower | NPS, BigSoundBank, Commons field recordings, GBIF | Effects and field sound are rarely distinctive songs, and most have clear licenses |
| Medium | Incompetech, ccMixter, Free Music Archive, Sonniss | Heavily reused, so others may register works containing them |
| Higher | Pixabay music, 78s, National Jukebox, classical recordings | Some Pixabay tracks are registered. Old discs may match commercial reissues, and one classical performance can sound like another |

These risk levels are my judgment. No claim-rate data was found.

- For each track, save the source page, exact license text, download date, creator and ISRC. For old recordings, also save publication evidence for the disc and the song.
- The pipeline already uploads as private. Checking for claims at that stage, before Gate 2, fits without a new step.
- If a public-domain recording is claimed, first work out whether the claim is on the recording or the composition, then dispute with the matching evidence. Robyn should make that decision, because a failed appeal can lead to a strike.
- Not monetizing doesn't prevent claims, so this matters now as well as later.

### Gaps
- YouTube's separate public domain help page and its page on monetization during disputes were not opened.
- No reliable figures were found on how often public-domain or CC audio is claimed.
