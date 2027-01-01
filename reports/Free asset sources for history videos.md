# Start with the archives you already reach

**The best next step is to widen two archives the script already searches, then add seven keyless ones.** The Internet Archive and Wikimedia Commons hold far more than asset-collector asks them for. The Archive alone has [93,323 seed catalogs](https://archive.org/advancedsearch.php?q=collection:usda-nurseryandseedcatalog&fl[]=identifier&fl[]=rights&rows=1&output=json) and [17,355 building trade catalogs](https://archive.org/advancedsearch.php?q=collection:buildingtechnologyheritagelibrary&rows=0&output=json). After that, build one museum connector, USGS maps, one connector for library collections around the Great Lakes, Digital Commonwealth, the National Library of Medicine, Wellcome and Iconify. For YouTube, treat the channel as commercial today. Public domain, CC0 and "no known restrictions" items are the safe core. CC BY needs credit and your OK. Anything noncommercial is out. For timing, start runs **after 9 pm Detroit time, or 1 to 5 am if they run unattended**. That advice is weak: only Wikimedia has published hour-by-hour evidence, and two past runs can't prove a best hour. Fixing how the script handles blocks will help more than changing the clock.

This is general information, not legal advice. It covers what the research notes checked on December 30, 2026. It isn't a list of every archive in the world, and the gaps are at the end.

**On this page:** what to connect first · what can go on YouTube · best times to run · script problems · your decisions · five conflicts · full catalog · skip list · gaps

## What to connect first

The rank runs across all three tables, so you can read them as one list. Duplicates across the notes are merged.

### Small changes to sources the script already has

| Rank | Change | What it gets you | How |
|---|---|---|---|
| 1 | Internet Archive: search texts, images and more film | Seed, building and trade catalogs, postcards, old magazines, government film | The search function is fixed to `mediatype:movies`. Let it take other types and named collections. Read `rights`, `licenseurl`, `possible-copyright-status` and the date. Uploader labels are leads, [not proof](https://help.archive.org/help/rights/) |
| 2 | Wikimedia Commons: add rights and category filters | Dutch, German, Swedish, Swiss and Hungarian photo collections, plus [911 museum recordings](https://commons.wikimedia.org/wiki/Category:Media_from_Work_With_Sounds) of old industrial sounds | Add `haswbstatement:P6216=Q19652` for public domain, `haswbstatement:P275=Q6938433` for CC0 and category searches. File types are already filtered |
| 3 | Library of Congress: add collection presets | [171,512 FSA/OWI negatives](https://www.loc.gov/collections/fsa-owi-black-and-white-negatives/?fo=json&c=1&at=results,pagination), [Sanborn fire maps](https://www.loc.gov/collections/sanborn-maps/?fa=location:michigan&fo=json&c=1&at=pagination), [22,061 Matson photos](https://www.loc.gov/collections/g-eric-and-edith-matson-photographs/?fo=json&c=1) | Same JSON, collection path in the URL. Add `fa=online-format:image` for Sanborn |

### New connectors, no key needed

| Rank | Connector | What it gets you | Why here |
|---|---|---|---|
| 4 | Museum adapter: [Met](https://metmuseum.github.io/), [Cleveland](https://openaccess-api.clevelandart.org/), [Art Institute of Chicago](https://api.artic.edu/docs/), [SMK](https://api.smk.dk/api/v1/docs/) | Household objects, tools, prints, decorative arts | Four similar APIs, each with a public-domain flag |
| 5 | [USGS historical maps](https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Historical%20Topographic%20Maps&bbox=-86.4,43.1,-86.1,43.3&max=1) | Old topographic maps by place. 38 around Muskegon | Replaces the guided topoView step. All public domain |
| 6 | Library collections by OAI-PMH and IIIF | Indiana, Cleveland, Milwaukee, Library of Michigan, NIST, Army Corps, University of Michigan, Michigan State | The best route to Great Lakes material. No keyword search, so it needs a small local index |
| 7 | [Digital Commonwealth](https://www.digitalcommonwealth.org/api), then [Digital Library of Georgia](https://dlg.usg.edu/about/api) | 469,063 "no restrictions" items, including trade cards and postcards | The cleanest rights filter found. Mostly New England |
| 8 | [National Library of Medicine](https://collections.nlm.nih.gov/web_service.html) | Food, milk, medicine, hygiene and advertising pictures, books and film | Rights text can be searched |
| 9 | [Wellcome Collection](https://developers.wellcomecollection.org/) | 73,988 public domain images on health, daily life and ads | Exact license filter |
| 10 | [Iconify](https://iconify.design/docs/api/) | 628,511 icons in 296 sets, Hugeicons included | License comes with every search |
| 11 | Renewal check: [Penn](https://onlinebooks.library.upenn.edu/cce/), [NYPL files](https://raw.githubusercontent.com/NYPL/cce-renewals/master/README.md), [Copyright Office](https://www.copyright.gov/public-records/) | Evidence for US magazines, books and catalogs from 1931 to 1963 | Opens up mid-century print. An empty search is evidence, not proof |
| 12 | [Japan Search](https://jpsearch.go.jp/static/developer/webapi/) | About 1 million items tagged public domain or CC0 | One connector covers three national sources |
| 13 | Europe trio: [DDB](https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select?q=Fahrrad&rows=1&wt=json), [K-samsök](https://www.raa.se/in-english/digital-services/about-soch/), [nb.no](https://api.nb.no/catalog/v1/items?q=sykkel&size=50&filter=mediatype:bilder&filter=contentClasses:publicdomain) | Germany, Sweden and Norway | One pattern, three countries. Search words need translating |
| 14 | [GBIF sound](https://api.gbif.org/v1/occurrence/search?mediaType=Sound&license=CC0_1_0) | Loons, gulls, frogs, shorelines | 138,667 CC0 sound records |
| 15 | [ambientCG](https://docs.ambientcg.com/license/) and [Poly Haven](https://polyhaven.com/our-api) | Paper, wood, fabric and metal textures | CC0. Save a small set once |
| 16 | [Open Beelden](https://www.openbeelden.nl/api) | 11,041 Dutch newsreels and films | A license on every record. Needs a change to your film rule |
| 17 | [Incompetech](https://incompetech.com/music/royalty-free/pieces.json) | 1,443 CC BY 4.0 music tracks | The easiest music source. Needs a change to your music rule |

### Needs a free sign-up or an email from you

| Rank | Source | Your step | What it adds |
|---|---|---|---|
| 18 | api.data.gov key | Check that `DATA_GOV_API_KEY` is set and valid | The Smithsonian connector uses it now. [GovInfo](https://api.govinfo.gov/collections?api_key=DEMO_KEY) takes the same kind of key |
| 19 | [Openverse](https://api.openverse.org/v1/schema/?format=json) | Register an app and click the emailed link | One search across Flickr, Rawpixel, StockSnap and museums. Without a key you get 10 searches a day |
| 20 | DPLA and DVIDS | Get the free keys the script already asks for | Two connectors that are built but skipped until they have a key |
| 21 | [Europeana](https://europeana.atlassian.net/wiki/spaces/EF/pages/2462351393/Accessing+the+APIs) | Request a Personal key | Widest European reach, with a reuse filter |
| 22 | [Coverr](https://coverr.co/developers) | Get a free key. No card | Modern filler clips, 50 calls an hour |
| 23 | [DigitalNZ](https://digitalnz.org/about/terms-of-use/developer-api-terms-of-use) | Email them about commercial use of the metadata first | Strong New Zealand photos and newspapers |

Do the key check before any building. Every Smithsonian search failed in both past runs, and it takes one look at `.env`.

## What can go on YouTube

**Judge every asset as commercial use now.** Creative Commons looks at the [primary purpose of the use](https://wiki.creativecommons.org/wiki/NonCommercial_interpretation), not whether money has arrived. No ruling was found on a channel that plans to earn later, so this point is unsettled. YouTube also requires [commercial rights to every visual and audio element](https://support.google.com/youtube/answer/2490020?hl=en) before a video is monetized. An NC picture used today would have to come out later.

### The checklist

1. **Read the terms.** NC, ND, editorial only, personal only or educational only: **Skip**.
2. **Look for a clear label.** CC0, Public Domain Mark, NoC-US, NKC or "no known restrictions": **Use**. Tag NoC-US "US only" and NKC "not guaranteed".
3. **Unknown rights.** "Undetermined", "not evaluated" or no rights line: **Skip**, unless dates prove it's free.
4. **US work with no label.** Free if it was published before the cutoff below. If it's from 1931 to 1963, check renewals first.
5. **Foreign work.** Free in the US if published before the cutoff. After that, assume US copyright was [restored](https://www.copyright.gov/circs/circ38b.pdf) and **Check first**.
6. **CC BY or an open government license.** **Check first**. Credit the title, creator, source and license.
7. **CC BY-SA picture.** **Check first**. Show it whole. Don't trace, colorize or composite it.
8. **CC BY-SA sound or music.** **Skip**. Syncing it to video [always makes an adaptation](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en).
9. **Music and old recordings.** The tune and the recording must each be clear.
10. **Photo of an object.** The photo needs its own clear rights. The object being old isn't enough.
11. **Read the site's terms too.** If they bar commercial use of a public-domain scan, find another copy.
12. **Look at the picture.** Living people, children, logos and agency marks go to **Check first**.
13. **Save the proof.** Link, exact wording, license version, creator, publication date, date checked and a screenshot.

"Free to read" and "free to show" are different. A **Research only** source is good for facts. Don't show its pages.

### Dates change on January 1

| Rule (US) | Through December 31, 2026 | From January 1, 2027 | Formula |
|---|---|---|---|
| Published work is free if published before | 1931 | 1932 | year minus 95 |
| Sound recording is free if published before | 1926 | 1927 | year minus 100 |
| Unpublished, known author, free if the author died before | 1956 | 1957 | year minus 70 |
| Unpublished, unknown author, free if created before | 1906 | 1907 | year minus 120 |

The first column follows [Cornell's chart](https://guides.library.cornell.edu/copyright/publicdomain). [Duke](https://web.law.duke.edu/cspd/publicdomainday/2027/) confirms the 2027 change for works and recordings. The recording formula holds through 2047. Publication is what counts, [not creation](https://www.copyright.gov/title17/92chap1.html). A 1925 snapshot in a family album may never have been published.

US status doesn't clear the rest of the world, and YouTube is worldwide. Many countries protect work for 70 years after the author's death. Older works are the safest picks.

### Claims, strikes and labels

- Public domain and CC material [can't be a Content ID reference](https://support.google.com/youtube/answer/2605065?hl=en), but wrong claims still happen. Music is the biggest risk.
- A claim isn't a strike. A failed appeal can lead to one. "I gave credit" and "I'm not monetizing" are [not valid dispute reasons](https://support.google.com/youtube/answer/2797454?hl=en).
- Shorts of one to three minutes are [blocked by any active claim](https://support.google.com/youtube/answer/6013276?hl=en). Keep them under a minute or skip the music.
- Mute archive film by default. Its soundtrack may have separate rights.
- Edited archive footage can be monetized when you [add a storyline and commentary](https://support.google.com/youtube/answer/1311392?hl=en). Plain image slideshows can't.
- Realistic AI scenes and AI music [must be disclosed](https://support.google.com/youtube/answer/14328491?hl=en). YouTube doesn't require it for a clone of your own voice. Your own rule to say so still stands.

In the US, a faithful scan of a flat public-domain work [gets no new copyright](https://www.copyright.gov/comp3/chap300/ch300-copyrightable-authorship.pdf). Website terms are a separate contract question, and US courts split on it.

## Best times to run searches

**No archive the notes could read publishes its busy hours.** They publish request limits.

| Sources | Try (Detroit time) | Avoid | Evidence |
|---|---|---|---|
| Wikimedia Commons | 1 to 5 am | 11 am to 5 pm | Moderate. [2011 traffic figures](https://diff.wikimedia.org/2011/02/09/post-mortem-on-last-nights-1-17-deployment-attempts/) and a [2025 incident report](https://wikitech.wikimedia.org/wiki/Incidents/2025-05-08_Papal_announcement_traffic_surge) agree on the shape |
| Library of Congress, Smithsonian, National Archives, DPLA, DVIDS, NASA | 1 to 5 am on weekdays | US office hours | Weak. It assumes mostly US users |
| Internet Archive | 1 to 5 am | Nothing found | Weak |
| European sources | 6 pm to midnight | 3 to 11 am | Weak. Night there, nothing more |
| Trove | 10 am to 2 pm | 5 pm to 1 am in winter | Weak. Night in Canberra |
| Pixabay, Pexels, Openverse, Met, Art Institute, Iconify, GBIF | Any time | Nothing found | None |

**The easy version:** start after 9 pm while the Mac is awake and plugged in. Pick a weeknight for the Library of Congress. Two past planned outages, in [2014](https://old.lib.utk.edu/tndp/2014/08/19/library-congress-websites-offline) and [2019](https://www.loc.gov/item/prn-19-a03/library-websites-down-august-9-11/2019-08-01/), fell on weekends. Two events is thin support. The traffic, outage and Library of Congress limit pages in this section were read through search results, not opened.

### What your two runs show

| | Thursday, December 24 | Wednesday, December 30 |
|---|---|---|
| Start | 3:53 pm | 5:14 pm |
| Automatic part | About 22 minutes | About 7 minutes |
| Finished / failed | 24 / 6 | 17 / 4 |

- **They do show repeat problems.** Smithsonian failed 4 of 4 with HTTP 403. Commons failed 4 of 6 as "too busy". The Library of Congress failed 1 of 16 and Chronicling America 1 of 8.
- **They don't show a best time.** Both were weekday afternoons, with different plans and different script versions. The 7-minute run doesn't prove 5 pm is better.
- **The log can't answer it yet.** It has no time per request, and `searches.csv` leaves failures out.

These figures come from your own files in `~/Desktop/Yesterdays Everything/Playlists Assets/Search history/`.

### What timing can and can't fix

| Stall | Will a quieter hour help? | What will |
|---|---|---|
| Commons "too busy" | Probably | Retry later in the run |
| Library of Congress 503 or timeout | Possibly | Retry later, go slower |
| Library of Congress 429 or CAPTCHA | It lowers the odds, but won't end a block | Stop for at least an hour |
| Smithsonian 403 | No | Check the key |
| DPLA or DVIDS "isn't connected" | No | Add the free key |
| National Archives, Pexels or Openverse quota | No | Make fewer calls, wait for the reset |
| Bot checks | No | Keep the site guided |
| Internet Archive 429 | Unknown | Honor the wait it asks for |
| Planned outage | No | Try another day |

The Smithsonian 403 looks like a key or access problem. That service uses [429 for going over its limit](https://api.data.gov/docs/developer-manual/), and a keyless test in the notes also got 403. The script falls back to a shared demo key when yours is missing. Nobody opened `.env`, so the cause isn't confirmed.

### Script changes, in order

1. **Treat a Library of Congress block as a full stop.** Stop `loc` and `newspapers` together. Save a "don't call before" time at least an hour out. Its limits page says each request during a block [restarts the hour](https://www.loc.gov/apis/json-and-yaml/working-within-limits/) (read through a search result).
2. **Save after every search and allow resuming.** Today a cut-off run loses its results.
3. **Move busy searches to the back of the queue.** Retry after about 5, 15 and 30 minutes. One Commons overload [lasted about 25 minutes](https://phabricator.wikimedia.org/T262694), so a 10-second retry is too short.
4. **Log every request.** Host, start time, seconds, status, requested wait and first error line. A few weeks of this will show your real best hours.
5. **Back off properly.** Double the wait each time, add some randomness and never call sooner than asked.
6. **Pace by host and remember it between commands.** Slow the Library of Congress to one call every 4 to 5 seconds. Its limit is 20 a minute and [can drop under load](https://www.loc.gov/apis/json-and-yaml/working-within-limits/). For Commons, wait 5 seconds after any answer that [took over a second](https://wikitech.wikimedia.org/wiki/Robot_policy).
7. **Add a 10-second connection timeout.** Keep 60 seconds for slow answers.
8. **Search different hosts side by side.** One request at a time for each host.
9. **Cache where terms allow it.** Pixabay [requires 24 hours](https://pixabay.com/api/docs/). Leave the National Archives out until its wording is read.
10. **Schedule overnight runs last.** They need the charger, `caffeinate -i` and a time check. A job missed while the Mac sleeps can start when it wakes.

The retry times are suggestions. None of these changes were tested.

## Script problems found along the way

The rights results below come from read-only runs of `judge()` on December 30. No script was changed.

| Problem | What happens now | Fix |
|---|---|---|
| Label says free, terms say no | A NoC-US link plus "any commercial use… is not permitted" returns **use** | Test for commercial bans first. Save the site terms with each item. [Northwestern](https://api.dc.library.northwestern.edu/api/v2/search?query=winterton&size=1) is a real case |
| Mixed license wording | "CC BY-SA 2.0 (public domain in the US)" returns **use** | Return check when both appear |
| Open wording read as closed | The Newberry's "commercial or non-commercial" returns **skip** | Don't match "non-commercial" when the text allows both |
| Bans in plain words | "Personal or educational use only" and "not to be used for any commercial purpose" return **check** | Return skip |
| Unknown rights don't match | The "undetermined" and "not evaluated" links return **check**. The words "Copyright Undetermined" return **skip** | Return skip for all of them |
| No sound recording rule | The date test uses 95 years for everything | Add year minus 100 for recordings |
| No "US only" tag | NoC-US looks the same as CC0 | Add the tag |
| Other languages | "Dominio público" returns **check** as unclear | Add the words each new source uses |
| Internet Archive search | Fixed to film | See rank 1 |
| Timeouts | Not retried | See change 3 |
| User-Agent has no contact | [Wikimedia's format asks for one](https://www.mediawiki.org/wiki/API:Etiquette) | Your call. See below |

## Decisions for you

1. **Music.** `.claude/rules/rights-and-ai.md` allows music from the YouTube Audio Library or a licensed service. That leaves out public-domain 78s, the National Jukebox and military bands. It's unclear on Incompetech. **Suggestion:** keep YouTube Audio Library as the default and add Incompetech by name, with credit. Allow old recordings only one at a time, with proof for both the tune and the recording.
2. **Gallica copies on Commons.** BnF charges for commercial use of its scans, [public domain or not](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction). Commons holds [7.8 million files from Gallica](https://commons.wikimedia.org/wiki/Category:Files_from_Gallica). BnF's claim is a reuse fee, not a copyright claim. Whether it binds someone who took the file from Commons is unsettled. **Suggestion:** mark them "Check first", look for another copy and never take files from Gallica directly.
3. **Archive film.** The same rules file says archive film comes from the Library of Congress or Prelinger. Open Beelden, NLM, Wellcome and FedFlix fall outside that wording. **Suggestion:** add them by name, per-item license required.
4. **CC BY archive images.** That file also accepts archive images only when they're public domain, CC0 or no known restrictions. The skill marks CC BY "Check first". Bentley, ColBase and John Carter Brown items depend on the answer. **Suggestion:** allow CC BY with credit, and CC BY-SA only when shown whole.
5. **"US only" items.** **Suggestion:** allow them one at a time, with the tag showing on the board.
6. **Contact in the User-Agent.** Wikimedia, the [Art Institute](https://api.artic.edu/docs/) and Crossref ask for one. **Suggestion:** use a page or address you're happy to make public. Leave it generic until you choose.
7. **Emails worth sending.** DigitalNZ on metadata, [Freesound](https://freesound.org/help/tos_api/) on API use, [David Rumsey](https://www.davidrumsey.com/about/copyright-and-permissions) on its conflicting terms and [Bowling Green](https://www.bgsu.edu/library/cac/collections/hcgl.html) on its 100,000+ Great Lakes ship images.

## Five conflicts in the notes, settled

| Question | Answer | What stays open |
|---|---|---|
| Is the NYPL API still available? | **Don't build on it.** The [API page](https://api.repo.nypl.org/) still shows sign-up steps, which explains the note that suggests signing up. Its top notice, reread for this report, says the API ends August 1, 2026 with no public replacement planned. Use the site by hand or the [2015 public-domain files](https://github.com/NYPL-publicdomain/data-and-utilities) | The endpoint still answered 401, so existing tokens might work |
| Are National Library of Scotland scans free or restricted? | **Both, for different material.** NLS [waives its rights in faithful scans](https://www.nls.uk/copyright/) under CC0. Items marked Public Domain can be used commercially. A number of map collections are excluded. NLS also counts ad-supported films and online shows as commercial. Use marked items from the digital gallery. Hold the maps | The list of excluded maps sits behind a CAPTCHA. [Fees](https://www.nls.uk/tools-for-research/copyright/licensing-fees/) don't apply to "most still images", but the page doesn't say which ones pay |
| Does Pexels issue new keys? | **No, as of these notes.** The [main API page](https://www.pexels.com/en-us/api) says new keys are paused. The [docs page](https://www.pexels.com/api/documentation/) still says keys are instant and looks out of date. The skill already says this. Keep Pexels guided | When the pause began, and whether old keys work. A recheck of the page was refused |
| Do Jukebox recordings pass both tests? | **Some do, in the US.** The recording must be published in 1925 or earlier and the tune in 1930 or earlier. On January 1 those become 1926 and 1931. The [Jukebox](https://www.loc.gov/item/jukebox-27607/?fo=json) has 13,352 items dated 1910 to 1922. The same test applies to Internet Archive 78s. A sound archive's label alone clears neither | Jukebox dates look like recording dates, not release dates. Rights abroad depend on the composer's death. Your music rule doesn't allow them yet |
| What do DigitalNZ's metadata terms allow? | **Two separate permissions.** The API terms cover metadata only. Commercial use covers [a selection of it](https://digitalnz.org/about/terms-of-use/developer-api-terms-of-use), and one note says that route needs a key. Each image has its own rights. So the "Use commercially" filter can clear a picture without clearing the script's use of the feed. Search the site by hand until they answer | Which metadata is on the list. Whether a private search tool for a future ad-funded channel counts |

## Full catalog

**Verdict:** Use, Check first, Skip or Research only. "Use" always means the items carrying the free label, not the whole site.
**Checked:** L = a live request answered. P = an official page was opened. S = search summary only. U = unverified, blocked or not read. All on December 30, 2026.
**Key:** "No" means none needed. "By hand" means no usable script route was found.

### Better ways into sources you already have

| Source | What changes | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Library of Congress presets](https://www.loc.gov/collections/fsa-owi-black-and-white-negatives/?fo=json&c=1&at=results,pagination) | FSA/OWI photos | Check first | Existing `loc`, collection path | No | Rights page was blocked | L |
| [Sanborn maps](https://www.loc.gov/collections/sanborn-maps/?fa=location:michigan&fo=json&c=1&at=pagination) | 1,975 Michigan results | Check first | Add `fa=online-format:image` | No | Many aren't digitized. Later volumes need care | L |
| [Matson photos](https://www.loc.gov/collections/g-eric-and-edith-matson-photographs/?fo=json&c=1) | 22,061 Middle East photos | Use | Read `rights_advisory` | No | Only when that line says no known restrictions | L |
| [World Digital Library](https://www.loc.gov/collections/world-digital-library/?fo=json&c=1&at=pagination) | 20,945 items, worldwide | Check first | Existing `loc` | No | No rights value in the search results sampled | L |
| [Chronicling America](https://www.loc.gov/collections/chronicling-america/?q=yo-yo&fo=json&c=1&at=pagination) | Same source | Use if old enough | Already connected | No | Slow. A 25-second limit timed out | L |
| [Commons, by category](https://commons.wikimedia.org/wiki/Commons:Deutsche_Fotothek/de) | Nationaal Archief 431,733; Heritage Board Sweden 185,593; Bundesarchiv 86,168; Fortepan 66,428; Deutsche Fotothek 62,644 | Per file | Category search | No | Several are CC BY-SA | L, S |
| [Commons video](https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=filetype:video+haswbstatement:P6216=Q19652&srnamespace=6&format=json&srlimit=1) | 145,490 public domain videos | Use for PD and CC0 | `haswbstatement` | No | Search is often "too busy" | L |
| [Prelinger](https://help.archive.org/help/prelinger-archive/) | Correction: 1,935 of 10,612 films show a license | Use with a license | Already filtered | No | Don't copy its descriptions or shot lists | L, P |
| [NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/) | Wording update | Check first | Already connected | No | Say "not subject to copyright", avoid logos, imply no endorsement | P |
| [HathiTrust](https://catalog.hathitrust.org/api/volumes/brief/oclc/424023.json) | Rights code by OCLC number | Check first | Lookup only | No | Google scans reported as noncommercial. Prefer an Internet Archive copy | L, S |
| [NPS NPGallery](https://npgallery.nps.gov/SearchResults?view=grid&searchText=lighthouse) | Park photos | Check first | By hand | No | Rights by item. Hit count looks wrong | P |
| [Flickr](https://www.flickr.com/services/api/flickr.photos.search.html) | FDA, [Documerica](https://www.flickr.com/photos/usnationalarchives/collections/72157620729903309/), libraries | Per photo | Openverse, or by hand | Reported to need a paid plan | Commercial keys are reviewed | P, S |
| [Pixabay](https://pixabay.com/api/docs/) | Rule check | Check first, filler | Already connected | Free | Cache 24 hours. No AI filter. Audio isn't in the API | P |

### US libraries and archives

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Digital Commonwealth](https://www.digitalcommonwealth.org/api) | 1.5 million Massachusetts items | Use for "no restrictions" | Add `.json`. `f[reuse_allowed_ssi][]=no restrictions`. IIIF | No | "Creative commons" group may include NC | L, P |
| [Digital Library of Georgia](https://dlg.usg.edu/about/api) | 434,001 NoC-US records | Use | JSON API, `rights_facet` | No | Some records point to another library | L, P |
| [University of Michigan](https://quod.lib.umich.edu/cgi/o/oai/oai?verb=Identify) | Bentley Image Bank, Clark maps | Use for the public-domain sentence | OAI-PMH | No | Mixed CC BY and "may be under copyright". Image pages need a person | L |
| [Library of Michigan](https://cdm16110.contentdm.oclc.org/oai/oai.php?verb=ListSets) | Presque Isle, Capitol, Michigan at War | Per record | OAI-PMH, IIIF | No | 71 of 200 Presque Isle records were NoC-US | L |
| [Michigan State](https://d.lib.msu.edu/oai?verb=ListSets) | 345 sets | Use for `cookmi` | OAI-PMH | No | Lansing Auto Town is in copyright | L |
| [Feeding America](https://d.lib.msu.edu/fa/root) | 76 historic cookbooks | Use for page scans | By hand | No | Check its object photos separately | S |
| [Wayne State, Reuther](https://wayne.contentdm.oclc.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=auto-industry) | Detroit, autos, UAW | Skip without permission | OAI-PMH | No | Noncommercial wording | L |
| [Grand Valley State](https://digitalcollections.library.gvsu.edu/api/items?per_page=1) | West Michigan | Check first | Omeka API | No | Five of five samples in copyright | L |
| [Western Michigan](https://luna.library.wmich.edu/luna/servlet/as/search?q=ferry&bs=2) | Regional photos | Check first | LUNA JSON | No | Rights not checked | L |
| [Michigan Tech, Copper Country](https://cchi.mtu.edu/faq) | Mining and Upper Peninsula | Check first | By hand | No | Two pages conflict | S |
| [Michigan Memories](https://michmemories.org/) | Statewide pointer | Research only | By hand | No | No rights on its home page | P |
| [The Henry Ford](https://www.thehenryford.org/copyright-policy) | Objects, autos | Skip | None | No | Personal, noncommercial use | S |
| [Indiana Memory](https://indianamemory.contentdm.oclc.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=p16066coll13) | Photos, broadsides, trade catalogs | Use for NoC-US and NKC | OAI-PMH, IIIF | No | Filter each record | L |
| [Milwaukee and partners](https://content.mpl.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=HstoricPho) | 169 sets, ships and harbor | Per record | OAI-PMH, IIIF | No | Most waterway photos are in copyright | L |
| [Cleveland Public Library](https://cplorg.contentdm.oclc.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=p4014coll18) | City photos, ore docks | Use for Public Domain Mark | OAI-PMH, JSON | No | Over half the sample was "not evaluated" | L |
| [Columbus](https://digital-collections.columbuslibrary.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=p16802coll28) | 87 sets | Per record | OAI-PMH | No | Filter each record | L |
| [Cincinnati](https://digital.cincinnatilibrary.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=p16998coll2) | Lantern slides, floods | Check first | OAI-PMH | No | Floods are in copyright. Ask about slides | L |
| Cleveland Memory, Purdue | CONTENTdm hosts that answered | Check first | [OAI-PMH pattern](https://help.oclc.org/Metadata_Services/CONTENTdm/Advanced_website_customization/API_Reference/CONTENTdm_API) | No | Rights not sampled | L |
| [Ohio Memory](https://www.ohiomemory.org/digital/api/search/searchterm/ferry/maxRecords/3) | 204 collections | Check first | JSON, OAI-PMH | No | Expect to ask or pay | L, S |
| [Illinois Digital Archives](https://www.idaillinois.org/digital/api/search/searchterm/ferry/maxRecords/3) | 267 collections | Check first | JSON | No | Both samples were restricted | L |
| [New York Heritage](https://cdm16694.contentdm.oclc.org/oai/oai.php?verb=ListSets) | 540 sets, Buffalo, Erie Canal | Per record | OAI-PMH | No | Many bar commercial use | L |
| [Newberry Library](https://www.newberry.org/policies) | Railroads, maps, postcards | Check first | [CARLI OAI-PMH](https://collections.carli.illinois.edu/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=nby_rrlife), IIIF | No | Library allows commercial use. You confirm the item is public domain | L |
| [University of Washington](https://digitalcollections.lib.washington.edu/digital/api/search/searchterm/ferry/maxRecords/3) | 166 collections with "ferry" hits | Check first | JSON | No | Rights are free text | L |
| [Portal to Texas History](https://texashistory.unt.edu/oai/?verb=Identify) | Texas | Check first | OAI-PMH | No | Rights not checked | L |
| [Princeton Figgy](https://figgy.princeton.edu/catalog.json?q=ferry&per_page=1) | Library scans | Check first | JSON | No | Rights not checked | L |
| [NYPL](https://api.repo.nypl.org/) | Photos, menus, maps | Use for public domain | By hand, or 2015 files | API ending | See the conflicts table | P |
| [Harvard Library](https://library.harvard.edu/policy-access-digital-reproductions-works-public-domain) | Books, images | Use for public domain | By hand | No | API test got 403 | P |
| [Yale](https://web.library.yale.edu/node/4083) | Library images | Check first | By hand | No | Pages conflict on purpose of use | P |
| [UW-Madison](https://library.wisc.edu/uwdcc/documentation/copyright) | Great Lakes maritime | Check first | By hand | No | File retrieval costs $15, then $3 each | P |
| [Wisconsin Historical Society](https://www.wisconsinhistory.org/pdfs/Terms%20of%20Image%20Use.pdf) | State photos | Skip | None | No | Permission and fees | S |
| [Northwestern, Winterton](https://api.dc.library.northwestern.edu/api/v2/search?query=winterton&size=1) | East Africa, Great Lakes ferry | Skip | JSON | No | "No Copyright" label, commercial ban in the terms | L |
| [Bowling Green](https://www.bgsu.edu/library/cac/collections/hcgl.html) | 100,000+ vessel images | Check first | By hand | No | No rights found. Ask | P |
| [Alpena, Thunder Bay](https://thunderbay.noaa.gov/heritage/maritime-collection-archive.html) | Great Lakes ships | Already guided | By hand | No | Nothing new found | P |
| [UW-Milwaukee, AGS Library](https://collections.lib.uwm.edu/digital/bl/dmwebservices/index.php?q=dmGetCollectionList/json) | Africa, Asia, Middle East | Skip unless marked | CONTENTdm | No | Samples in copyright | L |
| [Calisphere](https://help.oac.cdlib.org/support/solutions/articles/9000101639-calisphere-api) | California | Through DPLA | None | DPLA key | Old API closed in 2024 | S |
| [Internet Archive images](https://archive.org/advancedsearch.php?q=mediatype%3Aimage+AND+michigan+AND+licenseurl%3A%2Apublicdomain%2A&fl%5B%5D=identifier,licenseurl,title,collection&rows=3&output=json) | 344,433 marked free | Check first | Search JSON | No | Uploaders set the label | L |

### US federal sources

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [National Library of Medicine](https://collections.nlm.nih.gov/web_service.html) | 168,286 books, pictures, films | Use when `dc:rights` says so | `wsearch.nlm.nih.gov/ws/query?db=digitalCollections` | No | 85 calls a minute. Use this service, not the catalog pages | L, P |
| [NIST Digital Archives](https://nistdigitalarchives.contentdm.oclc.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=p16009coll19) | Instruments, standards, Silver Bridge | Use | OAI-PMH, IIIF | No | Use its credit line | L |
| [Army Corps library](https://usace.contentdm.oclc.org/oai/oai.php?verb=ListRecords&metadataPrefix=oai_dc&set=p15141coll5) | Locks, harbors, dams | Use when marked | OAI-PMH, IIIF | No | Many maps have no rights line | L |
| [USGS photos](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits) | Science photos and video | Use | By hand | No | Some belong to others | P |
| [CDC PHIL](https://wwwn.cdc.gov/phil/faq.aspx) | Health history, microscopy | Use when marked | By hand | No | Read each copyright line | P |
| [US Fish and Wildlife](https://www.fws.gov/search/images) | Wildlife | Check first | By hand | No | Old library address now redirects | P |
| [USDA fruit watercolors](https://catalog.data.gov/dataset/u-s-department-of-agriculture-usda-pomological-watercolor-collection-750fb) | About 7,500 paintings | Use | Commons | No | USDA page is gone | S |
| [Presidential libraries](https://www.trumanlibrary.gov/sites/default/files/2024-02/CopyrightStatement.pdf) | Photos, papers | Check first | Try `nara` first | Free | Truman's statement limits commercial use | S |
| [National Weather Service](https://www.weather.gov/disclaimer) | Weather images | Use | By hand | No | Don't imply endorsement | P |
| [NOAA Great Lakes webcams](https://www.glerl.noaa.gov/metdata/) | Muskegon, South Haven, Chicago | Check first | Still images | No | No rights text. Label as today's view | P |
| [DOE OSTI](https://www.osti.gov/api/v1/records?q=reactor&rows=1) | Technical reports | Research only | JSON | No | Check each report | L |

### Museums

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [The Met](https://metmuseum.github.io/) | Art, tools, household objects | Use | `/v1.1/search?isPublicDomain=true&hasImages=true` | No | Old `/v1/search` is gone. Image policy page was blocked | L, P |
| [Cleveland](https://openaccess-api.clevelandart.org/) | 41,905 CC0 works | Use | `cc0=1&has_image=1` | No | Don't use its trademarks | L, P |
| [Art Institute of Chicago](https://api.artic.edu/docs/) | 62,347 public domain works | Use | `query[term][is_public_domain]=true`, IIIF | No | 60 a minute. Descriptions are CC BY | L, P |
| [SMK, Denmark](https://api.smk.dk/api/v1/docs/) | 39,566 public domain works | Use | `filters=[public_domain:true],[has_image:true]` | No | Danish words. Terms page didn't load | L |
| [Rijksmuseum](https://data.rijksmuseum.nl/policy/information-and-data-policy) | 800,000 records | Use for PDM and CC0 | Linked data search | No | Three hops to an image. Dutch words | L, P |
| [Getty](https://data.getty.edu/museum/collection/docs/) | 86,000+ open images | Use for CC0 | SPARQL | No | No simple keyword search | L, P |
| [National Gallery of Art](https://github.com/NationalGalleryOfArt/opendata) | 50,000+ open images | Use when `openaccess` is 1 | CSV files | No | Site was blocked | P, S |
| [Minneapolis](https://search.artsmia.org/chair%20AND%20rights_type:%22Public%20Domain%22?size=1) | Art, furniture | Check first | JSON | No | Image terms not read | L |
| [Paris Musées](https://parismusees.paris.fr/en/actualite/open-content-150000-works-from-the-museum-collections-of-the-city-of-paris-freely) | 150,000 works | Use for CC0 | GraphQL | Likely | Test query refused | P |
| [Yale Center for British Art](https://britishart.yale.edu/using-images) | British art | Use for open access | By hand | No | API unproven | P |
| [Winterthur trade cards](https://digitalcollections.winterthur.org/collections/advertising-ephemera/trade-cards-and-labels-collection-ca.-1734-ca.-1932) | Cards and labels | Check first | By hand | No | CC0 wording not confirmed | U |
| [Smithsonian trade literature](https://library.si.edu/trade-literature) | Nearly 500,000 catalogs | Check first | By hand | No | Only part is online | P |
| [Nationalmuseum, Sweden](https://www.nationalmuseum.se/en/explore-art-and-design/images) | Art and design | Per file | Commons | No | No direct API found | P |
| [Cooper Hewitt](https://www.cooperhewitt.org/open-source-at-cooper-hewitt/) | Design | Through Smithsonian | Existing connector | Free | Its own API returned 404 | L |
| [Walters](https://github.com/WaltersArtMuseum/api-thewalters-org) | Art | Check first | Unproven | Unknown | Bot check | U |
| [V&A](https://www.vam.ac.uk/info/va-websites-terms-conditions) | Design, household | Research only | JSON | No | Commercial fees | L, P |
| [Science Museum Group](https://collection.sciencemuseumgroup.org.uk/about) | Appliances, railways | Research only | JSON | No | Images are noncommercial | S, P |
| [Harvard Art Museums](https://harvardartmuseums.org/terms-of-use) | Art | Skip | API | Free | Noncommercial | P |

### Maps, patents and trademarks

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [USGS historical maps](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map) | US topographic maps | Use | TNM API with a map box | No | Credit requested. No rate limit found | L, P |
| [USGS aerial photos](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-aerial-photo-single-frames) | 6.5 million frames from 1937 | Use | [M2M API](https://m2m.cr.usgs.gov/) | Likely | Account need not confirmed | P |
| [NOAA historical charts](https://historicalcharts.noaa.gov/about.php) | Coasts and Great Lakes | Use | By hand | No | No API found | P |
| [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) | Base maps | Use | Download | No | Modern borders | P |
| [OpenHistoricalMap](https://www.openhistoricalmap.org/copyright) | Dated borders and railways | Use for CC0 parts | Overpass API | No | Volunteer data. Check facts | L, P |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Current map | Check first | Overpass API | No | On-screen credit. No bulk tiles | L, P |
| [Allmaps](https://allmaps.org/) | Places old maps on new ones | A tool | JSON | No | Rights come from the map's owner | L |
| [David Rumsey](https://www.davidrumsey.com/about/copyright-and-permissions) | 153,608 maps | Check first | By hand | No | Text allows publishers. License link says NC | P |
| [National Library of Scotland maps](https://www.nls.uk/copyright/) | UK maps | Check first | By hand | No | Some excluded from commercial use | P |
| [OldMapsOnline](https://www.oldmapsonline.org/) | Map search portal | Finder only | By hand | No | Bot check | U |
| [Michigan State aerials](https://rsgis.msu.edu/imagery-archive/information) | Michigan from the 1930s | Skip | None | No | $30 an image | S |
| [Wayne State DTE aerials](https://digital.library.wayne.edu/dte_aerial) | Detroit | Check first | By hand | No | Didn't load | U |
| [US patents](https://www.uspto.gov/terms-use-uspto-websites) | Drawings and text | Use | Google Patents or [Public Search](https://ppubs.uspto.gov/pubwebapp/) by hand | No | Look for a copyright notice in the patent | P |
| [USPTO Open Data Portal](https://www.uspto.gov/about-us/news-updates/uspto-open-data-portal-require-registration-access-beginning-june-18-2026) | Patent search | Use | REST | Free account | Required since June 2026 | L, P |
| [US trademarks](https://developer.uspto.gov/files/tsdr-api-key-manager-user-guide) | Mark images and status | Check first | TSDR API | Free | Mark owner's policy applies | S, P |
| [Google Patents data](https://github.com/google/patents-public-data) | Text and numbers | Research only | BigQuery | Google account | No drawings seen | S |
| [Espacenet, EPO OPS](https://www.epo.org/en/searching-for-patents/data/web-services/ops) | World patents | Check first | OPS API, 4 GB a week | Free | Drawing rights not stated | P |
| [Canadian patents](https://brevets-patents.ic.gc.ca/opic-cipo/cpd/eng/disclaimer.html) | Canada | Check first | By hand | No | Not for bulk download | S |

### Canada, the UK and Ireland

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Toronto Public Library](https://tpl.ca/digital-archive/licences/) | Ontario photos, maps, ephemera | Use when labeled Public Domain | By hand | No | Skip the Toronto Star photos | P |
| [City of Toronto Archives](https://www.toronto.ca/city-government/accountability-operations-customer-service/access-city-information-or-records/city-of-toronto-archives/copying-whats-in-the-archives/ordering-digital-image-reproductions/) | City photos | Use for public domain | By hand | No | City-owned copyright is Check first | P |
| [City of Vancouver Archives](https://vancouver.ca/your-government/archives-reproduction-of-materials-policy.aspx) | Photos, maps, film | Use for public domain | By hand | No | Blocks scripts | S |
| [Library and Archives Canada](https://www.canada.ca/en/library-archives/terms-conditions.html) | National collections | Check first | By hand | No | Government material needs permission | P |
| [Canadiana](https://pub.canadiana.ca/terms) | Early books and papers | Research only | Don't automate | No | Personal use, no robots | P |
| [BAnQ](https://numerique.banq.qc.ca/) | Québec photos, newspapers | Check first | By hand | No | Commercial use isn't named | P |
| [Archives of Ontario](https://www.archives.gov.on.ca/copyright-and-your-research/) | Provincial records | Skip | None | No | Permission for every use | S |
| [Maritime History of the Great Lakes](https://images.maritimehistoryofthegreatlakes.ca/) | Ships, ports, clippings | Research only | By hand | No | No rights statement found | S |
| [OurOntario](https://search.ourontario.ca) | Community photos | Research only | By hand | No | Blocked | U |
| [Wellcome Collection](https://developers.wellcomecollection.org/) | Health, daily life, ads | Use for PDM and CC0 | `locations.license=pdm,cc-0`, IIIF | No | Digitized archives are noncommercial | L, P |
| [National Library of Scotland](https://www.nls.uk/copyright/) | Books, chapbooks, photos | Use for Public Domain Mark | [IIIF collections](https://view.nls.uk/collections/top.json) | No | No text search. Older labels may be wrong | L, P |
| [British Library](https://bl.libguides.com/currently-available/introduction/by-content-type) | Manuscripts, books | Check first | Flickr or Commons | No | Site only partly restored | P |
| [National Library of Wales](https://www.library.wales/commercial-services/media/licensing) | Welsh photos, maps | Check first | Commons | No | Contact them for commercial use | S |
| [UK National Archives](https://www.nationalarchives.gov.uk/legal/copyright/image-reproduction/) | Government records | Research only | Catalog JSON | No | Images need permission | L, S |
| [Imperial War Museums](https://www.iwm.org.uk/corporate/policies/non-commercial-licence) | War photos, film | Skip | None | No | Its license may name YouTube channels with ads. Worth reading | S |
| [National Library of Ireland](https://www.nli.ie/collections/using-our-collections/permission-re-use) | Irish photos | Skip | None | No | €20–€30 an image | P |
| [Digital Repository of Ireland](https://dri.ie/general-faq) | Many depositors | Check first | OAI-PMH offline | No | Down for maintenance | S |

### Australia and New Zealand

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [DigitalNZ](https://digitalnz.org/developers) | 855,318 images with no known restrictions | Use for pictures so labeled | JSON, `and[copyright][]` | No, or free | Metadata terms. Ask before scripting | L, P |
| [Te Papa](https://github.com/te-papa/collections-api/wiki/Getting-started) | 69,353 objects with no known restrictions | Use for those | JSON, filter `rights.title` | Guest token | The download flag also appears on NC images. API terms not read | L, P |
| [Trove](https://trove.nla.gov.au/about/create-something/using-api/trove-api-terms-use) | Newspapers, photos | Research only by API | v3 API | Free | Commercial use needs approval | L, S |
| [State Library of NSW](https://www.sl.nsw.gov.au/copyright) | Sydney photos, maps | Use when out of copyright | By hand | No | Blocks scripts | P |
| [State Library Victoria](https://www.slv.vic.gov.au/search-discover/explore-our-digital-image-pool) | 225,000+ images | Use, with credit | By hand | No | Indigenous content needs permission | S |
| [State Library of Queensland](https://www.data.qld.gov.au/dataset/4295bf38-708a-4832-9665-443b6c08e4e1) | About 40,000 photos | Use for "Copyright expired" | CSV as an index | No | 2019 image links are dead | L |
| [Museums Victoria](https://collections.museumsvictoria.com.au/developers) | Objects, photos | Check first | JSON | No | Bot check | S |
| [National Museum of Australia](https://data.nma.gov.au/object?text=bicycle&media=*&limit=1) | Everyday objects | Check first | JSON | No | Record text is noncommercial | L |

### Continental Europe

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Europeana](https://europeana.atlassian.net/wiki/spaces/EF/pages/2385739812/Search+API+Documentation) | All Europe | Use for PDM and CC0 | `reusability=open&media=true` | Free | "Open" includes CC BY-SA. The holder's terms can be stricter | P |
| [DDB, Germany](https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select?q=Fahrrad&rows=1&wt=json) | 1.12 million free images | Use for PDM and CC0 | Filter on `license` | No | Don't filter on `license_group`. Terms page blocked | L |
| [Deutsche Fotothek](https://commons.wikimedia.org/wiki/Commons:Deutsche_Fotothek/de) | Photos, maps | Check first | Commons or DDB | No | CC BY-SA | L, S |
| [K-samsök, Sweden](https://www.raa.se/in-english/digital-services/about-soch/) | National aggregator | Use for `pdmark` and `cc0` | XML API, `mediaLicense` | No | 1200 px images. One test of the PDM filter found nothing, another found 9,760 | L |
| [nb.no, Norway](https://api.nb.no/catalog/v1/items?q=sykkel&size=50&filter=mediatype:bilder&filter=contentClasses:publicdomain) | 813,021 free pictures, plus newspapers | Use for pictures so marked | `contentClasses:publicdomain`, IIIF | No | Reuse terms page not found | L |
| [DigitaltMuseum](https://api.dimu.org/doc/public_api.html) | Folk museum objects | Check first | Solr API | Needed | Demo key looks dead | P |
| [Finna, Finland](https://finna.fi) | National aggregator | Check first | Europeana | Via Europeana | Bot check | S |
| [Nationaal Archief](https://nationaalarchief.nl/en/research/terms-of-use-for-scans-of-documents-maps-and-photos) | 400,000+ CC0 photos | Use | Commons | No | Credit photographer and archive | P |
| [Open Archives](https://api.openarchieven.nl/openapi.yaml) | Dutch and Belgian family records | Research only | JSON | No | Links only | L |
| [Moravian Library](https://www.mzk.cz/en/catalogues-databases/databases/multi-disciplinary-databases/digital-library-mzk) | Prints, maps, sheet music | Check first | Kramerius API, `licenses:public` | No | Commercial wording not read | L |
| [Austrian National Library](https://www.onb.ac.at/en/use) | Postcards, newspapers, books | Use for old, non-Google items | By hand | No | Google scans are noncommercial for a set period | P |
| [ETH-Bibliothek](https://commons.wikimedia.org/wiki/User:ETH-Bibliothek/en) | Swiss photos | Use for public domain | Commons | No | Some CC BY-SA | P |
| [e-rara](https://www.e-rara.ch/oai), [e-manuscripta](https://www.e-manuscripta.ch/oai) | Old books, maps, manuscripts | Check first | OAI-PMH | No | Terms blocked | L |
| [Memobase](https://memobase.ch) | Swiss audio and film | Research only | None | No | Bot check | U |
| [BNE, Spain](https://www.bne.es/sites/default/files/repositorio-archivos/procedimiento_normas_reproduccion.pdf) | Books, prints, posters | Check first | By hand or Europeana | No | Any use allowed, with its credit line | P |
| [Fortepan, Hungary](https://fortepan.hu/en/about-us/) | 200,000+ everyday photos | Check first | Commons | No | CC BY-SA. Credit the donor | P |
| [KBR, Belgium](https://www.kbr.be/en/digitisation/digital-collections-what-about-copyrights/) | Newspapers, prints | Check first | By hand | No | Only items showing CC0 | P |
| [Luxembourg newspapers](https://data.bnl.lu/data/historical-newspapers/) | 19th century issues | Use for CC0 packs | Bulk files | No | French and German. Up to 257 GB | P |
| [Royal Danish Library](https://api.kb.dk/data/documentation) | Aerials, texts | Check first | OAI-PMH | No | No commercial rule found | P |
| [Polona, Poland](https://www.bn.org.pl/faq-en) | Almost 4 million items | Check first | Europeana | Via Europeana | API path failed | P |
| [BND, Portugal](https://bndigital.bnportugal.gov.pt/resources/documents/documentacao-tecnica/2019_3_Reutilizacao_informacao_sector_publico_patrimonio_cultural_mic_hp.pdf) | Books, images | Check first | By hand | No | Current terms not found | S |
| [DIGAR, Estonia](https://digilab.rara.ee/en/datasets/datasets-overview/) | Books, maps, postcards | Check first | OAI-PMH | No | A later add | S |
| Latvia, Lithuania (ePaveldas) | National libraries | Not rated | None found | Unknown | No terms or API found | U |
| [Gallica, BnF](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction) | French books, press, images | Research only | Blocks scripts | No | €75 an image before VAT | P |
| [Bundesarchiv](https://www.bild.bundesarchiv.de/dba/en/content/hilfe) | German photos | Skip direct. Commons is Check first | Commons | No | Its free use excludes social media | P |
| [Italian state collections](https://communia-association.org/?p=6895) | Art, monuments | Skip | None | No | Permission and fees | P |

### Asia

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Japan Search](https://jpsearch.go.jp/policy) | National aggregator | Use for `pdm` and `cc0` | JSON, `f-rights=pdm` | No | Japanese words work best. No crawling | L, P |
| [ColBase](https://www.bunka.go.jp/prmagazine/rensai/bunkazai/bunkazai_119.html) | 158,149 museum records | Check first | Japan Search, `f-db=cobas` | No | Credit. Its own terms page didn't load | L, P |
| [NDL Digital Collections](https://www.ndl.go.jp/en/use/reproduction) | Books, maps, prints | Use when copyright expired | Japan Search, then IIIF | No | Other statuses need permission | L, P |
| [NDL Search API](https://ndlsearch.ndl.go.jp/en/help/api) | Catalog data | Skip | None | No | Ad income needs an application | P |
| [National Palace Museum, Taiwan](https://theme.npm.edu.tw/opendata/?lang=2) | About 70,000 images | Check first | Commons, 4,042 files | No | Credit. Site timed out | S |
| [Taiwan Cultural Memory Bank](https://tcmb.culture.tw/zh-tw) | Everyday life | Check first | By hand | No | License filter not confirmed | P |
| [eMuseum, Korea](https://www.museum.go.kr/MUSEUM/contents/M3304000000.do) | 2.8 million records | Type 0 Use, Type 1 Check first | REST | Free | Types 2, 3 and 4 fail | P, S |
| [Gongu Madang, Korea](https://gongu.copyright.or.kr/gongu/main/contents.do?menuNo=200093) | Images, music, sound effects | Check first | By hand | No | Expired and donated items look free | P |
| [National Library of Korea](https://www.nl.go.kr/NL/contents/N31101010000.do) | Catalog | Research only | API | Approval | No images | P |
| [Shanghai Library](https://data.library.sh.cn/index) | People, places, old films | Research only | SPARQL | Free | No image terms | P |
| [Hong Kong Memory](https://www.hkmemory.hk/tc/index.html) | Photos, stories | Research only | None | No | All rights reserved | P |
| [Singapore NLB](https://data.gov.sg/open-data-licence) and [Roots](https://www.roots.gov.sg/terms-of-use) | 76,488 images listed | Research only | Dataset | No | The list is open. The pictures aren't | L, P |
| [National Archives of India](https://nationalarchives.nic.in/en/website-policies), [NDLI](https://ndl.iitkgp.ac.in/), [Indian Culture](https://www.indianculture.gov.in/copyright-policy) | Records, books | Research only | None | No | Permission needed or terms unread | S, U |
| [NCAA India](https://www.ncaa.gov.in/repository/common/copyright) | Audio and video | Skip | None | No | Permission needed | P |

### Latin America and the Caribbean

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [John Carter Brown Library](https://americana.jcblibrary.org/permissions/) | 75,000+ colonial maps, prints, books | Check first | [LUNA JSON](https://jcb.lunaimaging.com/luna/servlet/as/search?q=jamaica&bs=1), IIIF | No | CC BY credit. Few photos | L, P |
| [Banco de la República, Colombia](https://babel.banrepcultural.org/digital/bl/dmwebservices/index.php?q=dmGetCollectionList/json) | 7,474 "Dominio público" hits | Check first | CONTENTdm | No | General terms not read | L |
| [Digital Library of the Caribbean](https://api.patron.uflib.ufl.edu/) | 305,500 newspaper issues, 20,000 photos | Check first | JSON | No | No rights field. Undocumented | L |
| [Memoria Chilena](https://www.memoriachilena.gob.cl/602/w3-article-123838.html) | Chile | Check first | By hand | No | Only "Dominio Público" items | P |
| [Fotografía Patrimonial, Chile](https://fotografiapatrimonial.gob.cl/) | Museum photos | Check first | By hand | No | Terms didn't open | U |
| [Memórica, Mexico](https://memoricamexico.gob.mx/es/memorica/Terminos_y_Condiciones) | National aggregator | Skip by default | None | No | Commercial use barred unless stated | P |
| [INAH, Mexico](https://repositorio.inah.gob.mx/) | Archaeology, photos | Skip | None | No | CC BY-NC-ND | P |
| Mexicana (mexicana.cultura.gob.mx) | Culture ministry | Not rated | None | Unknown | Address didn't resolve | U |
| [Brasiliana Fotográfica](https://brasilianafotografica.bn.gov.br), BNDigital | Brazilian photos | Check first | By hand | No | Rules differ by holder. Blocks scripts | S |
| [Brasiliana Iconográfica](https://www.brasilianaiconografica.art.br/termos-de-uso) | Prints, drawings | Research only | None | No | Consent needed for protected works | P |
| [Biblioteca Brasiliana, USP](https://digital.bbm.usp.br/handle/bbm/1) | Books, images | Check first | By hand | No | No reuse terms found | P |
| [National archive, Argentina](https://www.argentina.gob.ar/node/172850) | Photos, film | Research only | None | No | Paid service | S |
| [BNP Digital, Peru](https://www.bnp.gob.pe/?p=34024) | Courret studio photos | Check first | By hand | No | Timed out | S |
| [CdF Montevideo, Uruguay](https://cdf.montevideo.gub.uy/) | City photos | Check first | By hand | No | CC version not named | P |
| [Biblioteca Digital Iberoamericana](https://www.iberoamericadigital.net) | Regional portal | Not rated | None | Unknown | Timed out | U |

### Africa, the Middle East and collections held elsewhere

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Qatar Digital Library](https://www.qdl.qa/en/copyright-ethical-terms-reuse) | Gulf records | Check first | By hand | No | Asks for consent before commercial use | S |
| [National Library of Israel](https://www.nli.org.il/en/research-and-teach/open-library/search-api) | Books, photos | Check first | API | Free | Commercial rule not read | L, S |
| [Akkasah](https://wp.nyu.edu/akkasah/) | Regional photography | Research only | None | No | By appointment | P |
| [Arabic Collections Online](https://aco.dlib.nyu.edu/about) | 17,698 books | Check first | By hand | No | No API confirmed | P |
| [Bibliotheca Alexandrina](https://dar.bibalex.org/en/static/Disclaimer.aspx) | Books, Egypt | Research only | None | No | No image license | P |
| [Manar al-Athar](https://manar.arch.ox.ac.uk/en/copyright.html) | 92,485 site photos | Skip | None | No | NC, though it mentions documentaries. An email could settle it | P |
| [South African History Online](https://sahistory.org.za/) | South Africa | Research only | None | No | CC BY-NC-SA | P |
| [University of Cape Town](https://ibali.uct.ac.za/s/rephotosa/page/copyright-info) | Photos | Skip | None | No | Noncommercial | S |
| DISA, Stellenbosch, National Archives of South Africa | South Africa | Not rated | None | Unknown | Didn't load | U |
| [Digital Library of the Middle East](https://dlmenetwork.org/library) | Aggregator | Research only | None | No | Rights sit with partners | P |
| [Tropenmuseum on Commons](https://commons.wikimedia.org/wiki/Category:Images_from_the_Tropenmuseum) | 51,509 files | Check first | Commons category | No | Read each license | L |
| [KITLV, Leiden](https://digitalcollections.universiteitleiden.nl) | Indonesia, Caribbean | Check first | By hand | No | Reuse page didn't open | S |
| [Endangered Archives Programme](https://eap.bl.uk/node/3936) | Worldwide | Research only | None | No | Commercial use goes back to owners | P |

### Film and stock video

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Open Beelden](https://www.openbeelden.nl/feeds/oai/?verb=ListRecords&metadataPrefix=oai_oi) | 11,041 Dutch films | Use for Public Domain Mark | OAI-PMH, `oi:license` | No | Some NC and ND. Dutch text | L, P |
| [FedFlix](https://archive.org/advancedsearch.php?q=collection%3AFedFlix&fl%5B%5D=identifier&rows=2&output=json) | 13,556 US government films | Check first | `collection:FedFlix` | No | 5,948 have a license link | L |
| Other [Internet Archive film](https://archive.org/advancedsearch.php) | `nasa` 13,781, `silent_films` 3,525, `avgeeks` 2,352, `home_movies` 1,898, `academic_films` 510 | Check first | Collection search | No | Added scores, private families, missing labels | L |
| [NLM films](https://collections.nlm.nih.gov/web_service.html) | Public health | Use when `dc:rights` says so | Same as NLM above | No | Video filter not confirmed | L |
| [Wellcome films](https://api.wellcomecollection.org/catalogue/v2/works?workType=g&pageSize=1&aggregations=items.locations.license,availabilities) | 182 public domain and online | Use for PDM | `items.locations.license=pdm` | No | Surgery is common | L |
| [Indiana University](https://media.dlib.indiana.edu/) | School and industrial films | Check first | By hand | No | Terms and downloads not read | L |
| [nb.no film](https://api.nb.no/catalog/v1/items?q=*&filter=mediatype:film&filter=contentClasses:publicdomain&size=1) | 30 public domain films | Check first | Same as nb.no above | No | Check where each was made | L |
| [NASA visualization studio](https://science.nasa.gov/svs/) | Earth and space animation | Check first | Internet Archive copy | No | Old API is gone | L |
| [ESA](https://www.esa.int/ESA_Multimedia/Terms_and_Conditions) | Space | Check first if marked CC BY-SA | By hand | No | Skip the rest. Terms didn't open | U |
| [BFI Player](https://player.bfi.org.uk/terms-of-use), [European Film Gateway](https://www.europeanfilmgateway.eu/terms_conditions), [EUscreen](https://euscreen.eu/terms-of-use/) | European film | Research only | None | No | Personal use only | P |
| [NFB Archives](https://archives.nfb.ca/faq/), [NFSA](https://www.nfsa.gov.au/collection/curated/collection-reference-rates-and-fees), [Danish Film Institute](https://www.dfi.dk/node/42626) | Canada, Australia, Denmark | Research only | None | No | Paid footage | P, S |
| [Film IS a Document, Japan](https://filmisadocument.jp/pages/question) | Japanese film | Research only | None | No | No downloads | P |
| Finna/Elonet, Filmarkivet.se, South Carolina, Texas Archive, NOAA Ocean Exploration | Film | Not rated | None | Unknown | Blocked, or no readable terms | U |
| [Pexels](https://www.pexels.com/license/) | Photos and clips | Check first, filler | By hand | Paused | Its policy [bars AI uploads](https://www.pexels.com/acceptable-use-policy/), though users report some | P |
| [Coverr](https://coverr.co/license) | Clips | Check first, filler | API | Free | Includes AI clips. "Demo" tier has no clear limit | P |
| [Mixkit](https://mixkit.co/license/modal/videoFree/) | Clips | Check first, filler | By hand | No | The [Restricted License](https://mixkit.co/license/modal/videoRestricted/) bars YouTube | P |
| [Dareful](https://dareful.com/) | 242 clips | Check first, filler | By hand | No | CC BY 4.0 | P |
| [Videvo](https://www.freepik.com/videos), Life of Vids | Clips | Skip | None | n/a | One redirects to Freepik. One timed out | P, U |
| [CC videos on YouTube](https://support.google.com/youtube/answer/2797468) | Modern clips | Check first | Find there, get the file from its maker | n/a | YouTube's terms [bar downloading](https://www.youtube.com/static?template=terms) | P |
| [CC videos on Vimeo](https://help.vimeo.com/hc/en-us/articles/27268612917777-What-is-data-scraping-and-what-can-I-do-to-protect-my-content-on-Vimeo) | Modern clips | Check first | By hand, with a download button | n/a | Terms didn't open | S |

### Stock photos

All of these are modern filler. Never use one as the real event, place or object.

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Openverse](https://docs.openverse.org/terms_of_service.html) | 52 image sources, plus audio | Use for `cc0` and `pdm` after opening the source page | `license=cc0,pdm` | Free | 10 searches a day without a key. May charge for commercial use | L, P |
| [WP Photo Directory](https://wordpress.org/photos/guidelines/) | 49,108 photos | Use | WordPress JSON | No | No recognizable faces | L, P |
| [StockSnap](https://stocksnap.io) | 40,450 in Openverse | Check first | Openverse | Via Openverse | License page blocked | L |
| [Rawpixel](https://www.rawpixel.com) | 1.29 million in Openverse | Use for `cc0` only | Openverse | Via Openverse | Some are digitally reworked | L, S |
| [Unsplash](https://unsplash.com/license) | Photos | Check first | By hand | n/a | [API rules](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines) don't fit a saving script | P |
| [Burst](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved) | Photos | Check first | By hand | No | Full terms not read | P |
| [Kaboompics](https://kaboompics.com/page/license-and-faq) | Lifestyle photos | Check first | By hand | No | Skip "Editorial Use Only" | S |
| [Picryl](https://picryl.com) | Public domain finder | Finder only | By hand | No | Get the file from the original library | S |
| [Freepik](https://www.freepik.com/blog/ai-generated-images-filter), Vecteezy | Mixed | Check first | By hand | n/a | AI images reported | S |

### Icons, vectors, textures and fonts

MIT, Apache, ISC and OFL items are "Check first" only because your "Use" mark covers public domain and CC0. They're low risk.

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Iconify](https://iconify.design/docs/api/) | 628,511 icons | Use for CC0 sets, Check first for the rest | `/search?query=`, SVG by URL | No | Drop NC and GPL. Logos are still trademarks | L, P |
| [SVG Repo](https://www.svgrepo.com/llms.txt) | Icons, vectors | Check first | Web pages, one second apart | No | License on each page. `/api/` is off limits | P |
| [Openclipart](https://openclipart.org/share) | Clip art | Use | By hand | No | Old JSON is gone | P |
| [Public Domain Vectors](https://publicdomainvectors.org/en/) | 70,000+ vectors | Use | By hand | No | Watch for brands and characters | P |
| [FreeSVG](https://freesvg.org/faq) | Vectors | Use | By hand | No | robots.txt blocks search and downloads | P |
| [SVG Silh](https://svgsilh.com) | 358,942 silhouettes | Check first | Openverse | Via Openverse | Own terms not read | L |
| [PhyloPic](https://www.phylopic.org) | Animal and plant shapes | Check first | JSON | No | Licenses vary | L |
| [Old Book Illustrations](https://www.oldbookillustrations.com/terms-of-use/) | Engravings | Use after checking the date | By hand | No | Don't copy its descriptions | P |
| [The Noun Project](https://thenounproject.com/legal/terms-of-use/) | Icons | Skip for scripts | By hand | OAuth | Bans bots, even for free icons | P |
| [unDraw](https://undraw.co/license) | Illustrations | Check first | By hand | No | Bans automated downloads | P |
| [ambientCG](https://docs.ambientcg.com/license/) | 2,978 textures and materials | Use | `/api/v3/assets?q=` | No | None found | L, P |
| [Poly Haven](https://polyhaven.com/our-api) | 879 textures, plus models | Use | `/assets?t=textures` | No | Needs a named User-Agent. Models are modern | L, P |
| [Textures.com](https://www.textures.com/support/terms-of-use) | Textures | Skip for scripts | None | Paid credits | Bans scripts and AI agents | P |
| [Fontsource](https://api.fontsource.org/v1/fonts) | 3,445 fonts | Check first | JSON | No | Mostly OFL. Brand kit fonts come first | L |
| [Google Fonts](https://github.com/google/fonts) | Same fonts | Check first | GitHub | No | Official API needs a free key | P |
| [League of Moveable Type](https://www.theleagueofmoveabletype.com/) | 18 fonts | Check first | By hand | No | OFL | P |

### Sound effects and field recordings

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Commons audio](https://commons.wikimedia.org/w/api.php) | About 4 million files | Use for CC0 and PD | Already connected | No | Often "too busy" | L |
| [Work With Sounds](https://download.osmand.net/wiki/Commons:Work_With_Sounds) | 911 recordings of old machines | Check first | Commons category | No | Samples were CC BY 3.0. Modern recordings, so say so | L, S |
| [GBIF](https://api.gbif.org/v1/occurrence/search?mediaType=Sound&license=CC0_1_0) | Wildlife sound | Use for CC0 | `mediaType=Sound&license=CC0_1_0` | No | Check `media[].license` too | L |
| [iNaturalist](https://api.inaturalist.org/v1/observations?sounds=true&sound_license=cc0,cc-by) | Wildlife sound and photos | Use for CC0 | `sound_license`, `photo_license` | No | API terms not read | L |
| [Openverse audio](https://api.openverse.org/v1/audio/stats/?format=json) | Wikimedia, Freesound, Jamendo | Use for `cc0` and `pdm` | `/v1/audio/` | Free | Same limits as images | L, P |
| [Freesound](https://freesound.org/docs/api/overview.html) | About 592,000 sounds | Use for CC0, Check first for CC BY | API | Free | Commercial API terms are case by case | P |
| [xeno-canto](https://www.xeno-canto.org/forum/topic/37726) | Bird sound | Per file | API v3 | Needed | Many NC. Use GBIF | L, S |
| [BigSoundBank](https://bigsoundbank.com/licenses.html) | 3,500+ sounds | Use | By hand | No | CC0. Not in Content ID, it says | P |
| [NPS sound gallery](https://www.nps.gov/subjects/sound/gallery.htm) | Cannon, boats, sirens, thunder | Use | By hand | No | Check its music separately | P |
| [Yellowstone sounds](https://www.nps.gov/yell/learn/photosmultimedia/soundlibrary.htm) | Loons, wolves, wagon | Use | By hand | No | Credit requested | P |
| [Sonniss GDC](https://sonniss.com/gdc-bundle-license) | Pro effects | Check first | Download | No | Don't redistribute the files | P |
| [NOAA whale calls](https://www.pmel.noaa.gov/acoustics/sounds_whales.html) | 8 calls | Check first | By hand | No | No rights line. Several are sped up | P |
| [NASA audio](https://www.nasa.gov/nasa-brand-center/images-and-media/) | Missions, podcasts | Check first | Already connected | No | Voices may need permission | L, P |
| [ZapSplat](https://www.zapsplat.com/faq-category/license-and-usage/) | Effects | Check first | By hand | Free account | License page blocked | S |
| [Pixabay audio](https://pixabay.com/service/faq/) | Music, effects | Check first | By hand | No | Some tracks are in Content ID | P |
| [Mixkit audio](https://mixkit.co/terms/) | Music, effects | Check first | By hand | No | Separate licenses. No bots | P |

### Music and recordings

Your current music rule allows only the YouTube Audio Library or a licensed service. These verdicts cover rights, not that rule.

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Incompetech](https://incompetech.com/music/royalty-free/faq.html) | 1,443 tracks | Check first | One JSON file | No | Credit required. Claims [do happen](https://incompetech.com/music/royalty-free/contentid.html) | L, P |
| [National Jukebox](https://www.loc.gov/item/jukebox-27607/?fo=json) | 21,126 recordings | Check first | Existing `loc` | No | Pass both tests. Prove the release date | L |
| [Internet Archive 78s](https://blog.archive.org/2025/09/15/an-update-on-the-great-78s-lawsuit/) | 187,039 discs | Check first | `collection:georgeblood` | No | No rights fields. Labels sued, then settled | L, S |
| [Free Music Archive](https://freemusicarchive.org/License_Guide) | Modern music | Use for CC0, Check first for CC BY | By hand | No | Skip NC, ND and FMA-Limited | P |
| ccMixter | Remixes | Check first, CC BY only | [Query API](http://ccmixter.org/api/query?f=json&lic=by&tags=instrumental) | No | Built from other people's samples | L |
| [Musopen](https://musopen.org/faq/) | Classical | Check first | By hand | Unknown | Doesn't guarantee uploads | U |
| [US military bands](https://publicknowledge.org/?p=15046) | Marches | Check first | By hand | No | Arrangements may be protected | P, U |
| [Citizen DJ](https://citizen-dj.labs.loc.gov/guide/) | Library of Congress clips | Check first | By hand | No | Read each file's statement | P |
| [IMSLP](https://imslp.org/wiki/IMSLP:General_disclaimer) | Sheet music | Check first | MediaWiki API | No | Good for showing scores. Recordings are separate | L |
| [Mutopia](https://www.mutopiaproject.org/legal.html) | Sheet music | Use for public domain | By hand | No | Scores only | P |
| [LibriVox](https://librivox.org/pages/public-domain/) | Read-aloud books | Use in the US | JSON | No | Other countries may differ | L, P |
| [UCSB cylinders](https://cylinders.library.ucsb.edu/licensing.php) | Early recordings | Skip | None | No | Its pages conflict, and it lists commercial fees | S |
| [Jamendo](https://devportal.jamendo.com/api_terms_of_use) | Modern music | Skip the API | None | n/a | Counts ad income as commercial | P |

### Oral histories and speeches

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Veterans History Project](https://ask.loc.gov/veterans-history/faq/369365) | Interviews | Research only | `loc` | No | Ask the veteran or family | P |
| [StoryCorps](http://archive.storycorps.org/terms-of-use) | Interviews | Skip | None | No | Personal use only | P |
| [NOAA Voices](https://www.noaa.gov/noaa-voices) | Fishing, coasts | Research only | By hand | No | No reuse statement | P |
| [NPS oral histories](https://www.nps.gov/articles/000/guide-to-the-national-park-service-oral-history-collection.htm) | Park interviews | Check first | By hand | No | The guide is free. The interviews may not be | S |
| [Vincent Voice Library](https://lib.msu.edu/vvl/about) | 100,000+ hours, Michigan State | Check first | By hand | No | Best local lead. Terms not read | U |
| [Sleeping Bear Dunes](https://deepblue.lib.umich.edu/handle/2027.42/107603) | Lake Michigan families | Research only | By hand | No | Speakers may hold the rights | S |
| [Mackinac Island folklore](https://lib-2023.bgsu.edu/findingaids/repositories/4/resources/415) | Resort stories | Check first | By hand | No | Ask Bowling Green | S |
| [Northern Michigan University](https://archives.nmu.edu/oral_history/index.html) | Upper Peninsula | Research only | By hand | No | Rights not seen | S |

### Newspapers

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Papers Past](https://api.digitalnz.org/records.json?text=yo-yo&per_page=1&and%5Bprimary_collection%5D=Papers+Past&and%5Busage%5D=Use+commercially) | New Zealand | Check first | DigitalNZ | No, or free | Same metadata question. Some are NC | L |
| [nb.no newspapers](https://api.nb.no/catalog/v1/items?size=1&filter=mediatype:aviser&filter=contentClasses:publicdomain) | 469,971 public domain issues | Check first | `contentClasses:publicdomain` | No | Free in Norway isn't free in the US | L |
| [German Newspaper Portal](https://api.deutsche-digitale-bibliothek.de/2/search/index/newspaper-issues/select?q=plainpagefulltext:Fahrrad&rows=1) | 43 million pages | Check first | `plainpagefulltext:` | No | No rights field in results | L |
| [Delpher](https://www.kb.nl/en/research-find/datasets/delpher-newspapers) | Dutch press | Check first | Ask before scripting | By email | Over 140 years old is free | L, P |
| [Hemeroteca Digital, Spain](https://datos.gob.es/es/catalogo/ea0019768-biblioteca-digital-documentos-en-dominio-publico1) | Spanish press | Check first | By hand | No | Credit. Site blocks scripts | P |
| [ANNO, Austria](https://anno.onb.ac.at/) | 28 million pages | Check first | By hand | No | See the Austrian National Library | P |
| [Hemeroteca Nacional, Mexico](https://hndm.iib.unam.mx/) | Mexican press | Research only | None | No | Nonprofit use only | P |
| [Hemeroteca Brasileira](https://memoria.bn.gov.br/) | Brazilian press | Research only | By hand | No | Terms not read | L |
| Welsh, Swiss (eNewspaperArchives.ch), California, Illinois and New York State newspaper sites | Regional press | Research only | By hand | No | Bot checks. Terms not read | U |
| [British Newspaper Archive](https://www.bl.uk/stories/blogs/posts/free-to-view-online-newspapers) | Free UK pages | Research only | By hand | Free sign-up reported | Terms not read | S |
| [Google News Archive](https://news.google.com/newspapers) | Scans | Research only | By hand | No | No terms checked | L |
| [Mediestream](https://www2.statsbiblioteket.dk/mediestream/avis), [Digi](https://digi.kansalliskirjasto.fi/search?query=polkupy%C3%B6r%C3%A4&formats=NEWSPAPER), [Impresso](https://impresso-project.ch/app/) | Denmark, Finland, Switzerland | Research only | By hand | No | Terms not read | L |
| timarit.is, NewspaperSG, Fultonhistory | Iceland, Singapore, New York | Not rated | None | Unknown | Blocked or no answer | U |

### Books, magazines and catalogs

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Internet Archive texts](https://archive.org/advancedsearch.php?q=mediatype%3Atexts+AND+possible-copyright-status%3ANOT_IN_COPYRIGHT&fl%5B%5D=identifier&rows=1&output=json) | 1.54 million marked not in copyright | Use when date and rights agree | Search JSON | No | No rights field means Check first | L |
| [Seed and nursery catalogs](https://archive.org/advancedsearch.php?q=collection:usda-nurseryandseedcatalog&fl[]=identifier&fl[]=rights&rows=1&output=json) | 93,323 items | Use | `collection:usda-nurseryandseedcatalog` | No | Take care with later ones | L |
| [Building catalogs](https://archive.org/advancedsearch.php?q=collection:buildingtechnologyheritagelibrary&rows=0&output=json) | 17,355 items | Use for older ones | `collection:buildingtechnologyheritagelibrary` | No | Block ND. 1931 and later is Check first | L |
| [Trade catalogs](https://archive.org/advancedsearch.php?q=subject%3A%22trade+catalogs%22+AND+date%3A%5B1850-01-01+TO+1930-12-31%5D&fl%5B%5D=identifier,date&rows=1&output=json) | 1,358 from 1850–1930 | Use for US ones | `subject:"trade catalogs"` | No | Brands may still be live | L |
| [General catalogs](https://archive.org/advancedsearch.php?q=collection:catalogs&rows=0&output=json) | 87,439 items | Check first | `collection:catalogs` | No | Unreliable labels | L |
| [Newberry postcards](https://archive.org/details/g4502) | 26,953 cards | Check first | `collection:newberrypostcards` | No | Date each card | L |
| [Popular Science](https://archive.org/advancedsearch.php?q=collection%3Apub_popular-science&fl%5B%5D=identifier,title,rights&rows=1&output=json) | 1,186 items | Use if old enough | `collection:pub_popular-science` | No | Check renewals after 1930 | L |
| [World's fairs](https://archive.org/advancedsearch.php?q=title:%22world%27s+fair%22+AND+mediatype:texts+AND+date:%5B1850-01-01+TO+1930-12-31%5D&rows=0&output=json) | 394 texts | Check first | Title search | No | Go by date | L |
| Matchbooks on Internet Archive | 58 images | Check first | Subject search | No | Thin, and mostly brand marks | L |
| [Duke AdViews](https://archive.org/advancedsearch.php?q=collection:adviews&rows=0&output=json), `classic_tv_commercials` | TV commercials | Skip | None | No | Broadcast material, few licenses | L |
| [Duke Ad*Access](https://repository.duke.edu/dc/adaccess/about) | Print ads | Research only | None | No | Most still in copyright | S |
| LA Public Library crate labels | Fruit labels | Not rated | By hand | Unknown | Found by search only | U |
| [Open Library](https://openlibrary.org/developers/api) | Book finder | Finder only | JSON | No | One call a second | L, P |
| [Google Books](https://developers.google.com/books/docs/v1/using) | Book search | Research only | API | Free | Judge scans separately | P |
| [Project Gutenberg](https://www.gutenberg.org/policy/robot_access.html) | Ebooks | Use in the US | Catalog file | No | Scripting its site gets you blocked | L, P |
| [Standard Ebooks](https://standardebooks.org/about) | Clean classics | Use | RSS | No | Full feed is for paying members | P |
| [Wikisource](https://en.wikisource.org/w/api.php?action=query&list=search&srsearch=toboggan&format=json&srlimit=1) | Transcribed texts | Check first | MediaWiki API | No | Check each work | L |
| [Biodiversity Heritage Library](https://about.biodiversitylibrary.org/help/copyright-and-reuse/) | Nature books | Use for public domain | API v3 | Free | Skip its NC works | P |

### Records, research and facts

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Penn renewals](https://onlinebooks.library.upenn.edu/cce/) | Magazine renewals | Use as evidence | JSON, web | No | Photos and stories may be renewed separately | P |
| [NYPL renewal files](https://raw.githubusercontent.com/NYPL/cce-renewals/master/README.md) | 1950–1991 | Use as evidence | GitHub | No | Titles can differ | P |
| [Copyright Office records](https://www.copyright.gov/public-records/) | 1898–1945, 1978 on | Use as evidence | JSON behind the site | No | No public API docs. Could change | L, P |
| [Catalog of Copyright Entries](https://archive.org/advancedsearch.php?q=collection%3Acopyrightrecords&fl%5B%5D=identifier,title&rows=1&output=json) | 669 scans | Use as evidence | `collection:copyrightrecords` | No | Read by hand | L |
| [GovInfo](https://www.govinfo.gov/about/policies) | 185,654 Serial Set packages, hearings | Use for federal works | REST | Free | Outside material stays protected | L, P |
| [Caselaw Access Project](https://static.case.law/mich/1/CasesMetadata.json) | Court decisions, Michigan from 1847 | Use the text | Static files | No | No search | L |
| [CourtListener](https://wiki.free.law/c/terms/courtlistener/courtlistenercom-terms-of-service-and-policies) | Opinions, filings | Check first | API v4 | Free | 125 calls a day. Exhibits may be protected | P |
| [Congress.gov](https://api.congress.gov/v3/bill?api_key=DEMO_KEY&limit=1&format=json) | Bills | Research only | REST | Free | Mostly modern. Terms not checked | L |
| [Historical Statistics of the US](https://www.census.gov/library/publications/1975/compendia/hist_stats_colonial-1970.html) | Prices, population | Use | Download | No | Rights line not read | P |
| [USDA Quick Stats](https://quickstats.nass.usda.gov/api) | Farm figures | Use | REST | Free | Figures only | P |
| [FRASER](https://fraser.stlouisfed.org/terms-of-use) | Economic documents | Research only | None | Needed | Commercial use needs consent. No bots | P |
| [FRED](https://api.stlouisfed.org/fred/series?series_id=GNPCA&file_type=json) | Economic series | Research only | REST | Needed | Terms not read | L |
| [Our World in Data](https://ourworldindata.org/faqs) | Charts, data | Check first | Add `.csv` | No | Credit it and the source | L, P |
| [World Bank](https://datacatalog.worldbank.org/public-licenses) | Country data | Check first | JSON | No | CC BY. Datasets only | L, P |
| [Old Bailey](https://www.dhi.ac.uk/api/data/oldbailey_record?text=toy&size=1) | London trials | Research only | JSON | No | Noncommercial terms reported | L, S |
| [Historic Hansard](https://api.parliament.uk/historic-hansard/sittings/1950) | UK debates | Check first | Web pages | No | Terms didn't open | L |
| [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/) | Article finder | Research only | JSON | No | One search a second | L, P |
| [OpenAlex](https://help.openalex.org/api/authentication/) | Article finder | Research only | JSON | No, or free | Small daily budget | L, P |
| [DOAJ](https://doaj.org/terms/), [CORE](https://core.ac.uk/terms), [Semantic Scholar](https://www.semanticscholar.org/product/api/license) | Open articles | Research only | JSON | No | Check each article. CORE is for personal use | L, P |
| [Unpaywall](https://api.unpaywall.org/v2/10.1038/nature12373?email=test@example.org) | Free copies by DOI | Research only | JSON | Email in the call | Lookup only | L |
| [JSTOR early journals](https://about.jstor.org/terms/) | 452,031 on Internet Archive | Research only | `collection:jstor_ejc` | No | Noncommercial scans | L, P |
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access) | Dates, names | Lead only | JSON, SPARQL | No | Cite the primary source | L, P |
| [Wikipedia](https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/12/25) | Links, "on this day" | Lead only | JSON | No | Never the cited source | L |
| [GDELT](https://blog.gdeltproject.org/data-tools/) | News leads | Research only | JSON | No | One call every 5 seconds. Refused two tries | L |

### 3D models, nature and space

| Source | Holds | Verdict | How to connect | Key | Main catch | Checked |
|---|---|---|---|---|---|---|
| [Smithsonian 3D](https://3d-api.si.edu/api/v1.0/content/file/search?q=chair&rows=1) | Museum objects | Check first | JSON | No | No rights field | L |
| [Sketchfab](https://api.sketchfab.com/v3/search?type=models&q=chair&downloadable=true&license=cc0&count=1) | Models | Use for CC0 | `license=cc0` | Account to download | Check who made it | L |
| [NIH 3D](https://3d.nih.gov/terms) | Science models | Check first | By hand | No | Licenses vary | P |
| [GBIF photos](https://api.gbif.org/v1/occurrence/search?mediaType=StillImage&license=CC0_1_0&limit=0) | 41.8 million records | Check first | JSON | No | The filter is on the record, not the photo | L |
| [ESA/Hubble](https://esahubble.org/copyright/) | Space | Check first | By hand | No | CC BY 4.0. Show the credit clearly | P |
| [Mapillary](https://www.mapillary.com/terms) | Street photos | Skip | None | n/a | Video use isn't clearly covered | P |

## Skip list

| Reason | Sources |
|---|---|
| Noncommercial or no changes allowed | StoryCorps, INAH, Memórica by default, Science Museum Group images, Harvard Art Museums, Imperial War Museums, Manar al-Athar, University of Cape Town, The Henry Ford, Jamendo's API |
| Label says free, terms say no | Northwestern (including Winterton), DDB items marked NoC-NC |
| Fees or permission, even for old works | Gallica direct, Bundesarchiv direct, Italian state collections, V&A images, National Library of Ireland, Archives of Ontario, Wisconsin Historical Society, Michigan State aerials, UCSB cylinders |
| Permission needed | Wayne State and Reuther, National Cultural Audiovisual Archives of India |
| Bans scripts | The Noun Project, Textures.com |
| Ad income triggers an application | NDL Search API |
| Broadcast material | Duke AdViews, `classic_tv_commercials` |
| Gone or folded into another site | Videvo, Life of Vids |
| Use not clearly covered | Mapillary |

Your existing exclusions still stand: C-SPAN and BBC Sound Effects. Research only sources aren't on this list, since they're still good for facts.

## Gaps

- **Blocked by bot checks.** Finna, Memobase, Gallica, Papers Past, Welsh, Swiss and US state newspaper sites, Hagley, Duke, Florida Memory and Minnesota Digital Library, among others. Nobody tried to get around them.
- **Terms not read.** DDB, nb.no, SMK, The Met's image policy, Te Papa's API terms, Internet Archive's terms, Musopen, Vincent Voice Library and ColBase's own page. Read these before you rely on them.
- **Search summaries only.** Rows marked S need the real page opened before you save an asset. The Library of Congress limits page is one of them.
- **Not surveyed.** National archives in West, East and Central Africa. Much of Eastern and Southern Europe. National Library of China. Local historical societies. Most US state hubs outside the Great Lakes.
- **Not researched.** Privacy and publicity law outside the US, film grain overlays, unpublished foreign photos and fair use.
- **No numbers exist.** Nothing showed how often public-domain film or audio gets a wrong claim, or how much of any stock site is AI-made.
- **Limits not found.** DPLA, NASA, CONTENTdm, USGS maps, Cleveland, SMK and K-samsök. Use one request at a time, about a second apart.

## What to do first

Check the Smithsonian key. Then make the first four script changes and fix the rights checks, since every new source feeds through them. Add the Internet Archive collections next. That order gives you more pictures and fewer wrong "use" marks, and the request log will finally answer the timing question with your own data.
