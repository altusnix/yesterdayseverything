# Free archive film and free stock video

Checked 2026-12-30. "Live" means a small keyless request was made that day and answered. "UNVERIFIED" means the page could not be opened, or was seen only as a search summary. Counts are what the API returned that day. Verdicts judge every source as commercial use.

## Which archives beyond Prelinger, LOC, NARA and Universal Newsreels have usable film, and which are view-only or paid?

### Takeaway
Connect first: **Open Beelden** (11,041 items, keyless OAI-PMH, a license on every record), **more Internet Archive collections** (same API the Prelinger search uses), **Wikimedia Commons with a video filter**, **NLM Digital Collections** and **Wellcome Collection**. Most national film archives (BFI, NFB, NFSA, Danish Film Institute, Japan) and the European portals (EUscreen, European Film Gateway) are personal-use or paid, so they are research only.

### Cited Findings

**Ranked sources to connect**

1. **Open Beelden / Open Images** | openbeelden.nl | Netherlands | newsreels (Polygoon), Eye and nature film | video
   - Live. The OAI-PMH feed answered without a key and reported `completeListSize="11041"`. — [OAI ListRecords](https://www.openbeelden.nl/feeds/oai/?verb=ListRecords&metadataPrefix=oai_oi)
   - Each `oai_oi` record carries `oi:license`, title, date, Dutch shot list, attribution name and direct MP4/WebM/OGV links. — [Same feed](https://www.openbeelden.nl/feeds/oai/?verb=ListRecords&metadataPrefix=oai_oi)
   - License mix in a sample of 604 records from six points in the feed: Public Domain Mark 398, BY-SA 3.0 NL 102, BY-NC-SA 68, BY-NC-ND 31, BY-ND 3, BY-NC 1, BY 1. This is a sample, not a full count. — [OAI feed](https://www.openbeelden.nl/feeds/oai/?verb=ListRecords&metadataPrefix=oai_oi)
   - The site recommends the `oai_oi` format because it has more detail. It also documents Atom feeds. — [API page](https://www.openbeelden.nl/api)
   - Verdict: **Use** for Public Domain Mark. **Check first** for BY and BY-SA. **Skip** NC and ND. Machine filter: `oi:license`.
   - Gotchas: metadata is mostly Dutch. A guessed Atom search URL and a guessed `/search` URL both returned 404, so no working keyword search was confirmed. Resumption tokens expire in about a minute.

2. **Other Internet Archive film collections** | archive.org | US-hosted, worldwide | video
   - Live. `advancedsearch.php` needs no key and can filter on `licenseurl`. 463,908 movie items have a `licenseurl` containing "publicdomain". — [Query](https://archive.org/advancedsearch.php?q=mediatype%3Amovies+AND+licenseurl%3A*publicdomain*&fl%5B%5D=identifier&rows=2&output=json)
   - Item counts by collection id, all from the same [search API](https://archive.org/advancedsearch.php?q=collection%3AFedFlix&fl%5B%5D=identifier&rows=2&output=json):

   | Collection | Items | With any `licenseurl` | Note |
   |---|---|---|---|
   | `FedFlix` (US government films) | 13,556 | 5,948 | Best next step |
   | `nasa` (movies) | 13,781 | not checked | Includes Great Lakes satellite clips |
   | `silent_films` | 3,525 | 579 marked public domain | Uploader-declared |
   | `avgeeks` (school and industrial films) | 2,352 | 414 | |
   | `home_movies` | 1,898 | 496 | Privacy of families shown |
   | `classic_tv_commercials` | 8,451 | 667 | Broadcast material, skip |
   | `academic_films` | 510 | 1 | Rights mostly unstated |

   - A search for "great lakes" across nasa, FedFlix, prelinger and academic_films returned 80 items. — [Search API](https://archive.org/advancedsearch.php)
   - archive.org says it "does not make guarantees as to the copyright status of items" and that uploaders often supply the license. — [Internet Archive rights help](https://help.archive.org/help/rights/)
   - Verdict: **Check first**, per item. An uploader's license tag is a lead, not proof.
   - **Correction for the existing Prelinger search:** `collection:prelinger` has 10,612 items, but only 1,935 have any `licenseurl` and 1,897 have a public-domain one. — [Query](https://archive.org/advancedsearch.php?q=collection%3Aprelinger+AND+licenseurl%3A*publicdomain*&fl%5B%5D=identifier&fl%5B%5D=licenseurl&rows=2&output=json)
   - Reuse of Prelinger films follows the license on each film's page. Descriptions and shot lists are copyrighted by Prelinger Archives and Getty Images and can't be used commercially without permission. — [Prelinger help page](https://help.archive.org/help/prelinger-archive/)

3. **Wikimedia Commons, video only** (already connected; this is a better filter) | worldwide | video
   - Live. `filetype:video` returned 425,106 files. Adding `haswbstatement:P6216=Q19652` (copyright status: public domain) returned 145,490. With "Michigan" added: 221. — [Commons API](https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=filetype:video+haswbstatement:P6216=Q19652&srnamespace=6&format=json&srlimit=1)
   - `haswbstatement:P275=Q6938433` (license: CC0) returned 12,084 videos. — [Commons API](https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=filetype:video+haswbstatement:P275=Q6938433&srnamespace=6&format=json&srlimit=1)
   - `Category:Media from Open Beelden` holds 7,678 files, which gives the Dutch films a keyword search. — [Commons API](https://commons.wikimedia.org/w/api.php?action=query&prop=categoryinfo&titles=Category:Media_from_Open_Beelden&format=json)
   - Verdict: **Use** for public domain and CC0, **Check first** for BY and BY-SA. Gotcha: the search returned `cirrussearch-too-busy-error` on several tries, so retry with a pause.

4. **NLM Digital Collections** | collections.nlm.nih.gov | US | public health and medical film, books, images
   - Live, no key: `https://wsearch.nlm.nih.gov/ws/query?db=digitalCollections&term=...`. The result carried a `dc:rights` field reading "The National Library of Medicine believes this item to be in the public domain" with a Public Domain Mark link. — [Sample query](https://wsearch.nlm.nih.gov/ws/query?db=digitalCollections&term=malaria+film&retmax=1)
   - Limit: 85 requests a minute per IP address. Caching for 12 to 24 hours is recommended. `dc:rights`, `dc:format` and `dc:type` are searchable fields. — [Web service docs](https://collections.nlm.nih.gov/web_service.html)
   - US government works may be reused without permission in the US. NLM asks for the credit "Courtesy of the National Library of Medicine". — [NLM web policies](https://www.nlm.nih.gov/web_policies.html)
   - Verdict: **Use** where `dc:rights` says public domain. Gotcha: a video-only filter was not confirmed. One guess at the syntax returned 0.

5. **Wellcome Collection** | wellcomecollection.org | UK | medical and social film
   - Live, no key. Video works (`workType=g`): 6,180. By license: BY-NC 608, Public Domain Mark 183, in copyright 169, BY-NC-ND 89, BY 20, BY-ND 3. Filtering to online plus public domain returned 182. — [Catalogue API](https://api.wellcomecollection.org/catalogue/v2/works?workType=g&pageSize=1&aggregations=items.locations.license,availabilities)
   - Verdict: **Use** with `items.locations.license=pdm&availabilities=online`. **Check first** for `cc-by`. **Skip** the rest. Video links are IIIF manifests. Gotcha: surgical footage is common.

**Smaller or guided**

- **Indiana University Media Collections Online** | US | school, industrial and government films. The rights facet shows 3,598 items "No Copyright - United States" and 4,301 "In Copyright". — [Site](https://media.dlib.indiana.edu/). Keyless JSON answered at `/catalog.json?q=` (150 hits for "milk"). — [JSON search](https://media.dlib.indiana.edu/catalog.json?q=milk&per_page=1). `robots.txt` asks for a 10-second crawl delay. — [robots.txt](https://media.dlib.indiana.edu/robots.txt). Requests with the rights filter had their connection dropped, so use it by hand in a browser. Verdict: **Check first**, guided. Download options and site terms UNVERIFIED.
- **National Library of Norway** | nb.no | Live, no key. 11,814 film records, but only 30 with `filter=contentClasses:publicdomain`. — [API query](https://api.nb.no/catalog/v1/items?q=*&filter=mediatype:film&filter=contentClasses:publicdomain&size=1). Verdict: **Check first**. One of the 30 is a US film, so check origin too. Download terms UNVERIFIED.
- **NASA Image and Video Library** (already connected). Live with `media_type=video`. — [API](https://images-api.nasa.gov/search?q=great+lakes&media_type=video&page_size=1). NASA media is generally not copyrighted in the US, must not imply endorsement, and may include marked third-party material. — [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)
- **NASA Scientific Visualization Studio.** The old address, `svs.gsfc.nasa.gov`, now redirects to a page on science.nasa.gov, and its `/api/` paths returned that web page instead of data. — [SVS](https://science.nasa.gov/svs/). SVS clips are also on archive.org in `scientificvisualizationstudiocollection`. — [Search API](https://archive.org/advancedsearch.php)
- **USGS** | USGS-authored material is US public domain, but some items on its sites belong to others and are generally marked. — [USGS copyrights and credits](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits). Web only.
- **ESA** | Europe | Search summaries of ESA's pages say only items expressly marked CC BY-SA 3.0 IGO are open, and other video needs written authorization for commercial use. The terms pages returned 404 or did not resolve. UNVERIFIED. Verdict: **Check first** for marked items, **Skip** the rest. — [ESA terms, not opened](https://www.esa.int/ESA_Multimedia/Terms_and_Conditions)

**View-only or paid: research only**

| Source | What the terms say |
|---|---|
| BFI Player (UK) | "personal and non-commercial use"; no copying. — [Terms](https://player.bfi.org.uk/terms-of-use) |
| European Film Gateway | "Only non-commercial and personal use"; videos "not intended to be downloaded". — [Terms](https://www.europeanfilmgateway.eu/terms_conditions) |
| EUscreen | Use "solely for personal and non-commercial purposes". — [Terms](https://euscreen.eu/terms-of-use/) |
| NFB Archives (Canada) | Licenses stock footage for a fee. — [FAQ](https://archives.nfb.ca/faq/) |
| NFSA (Australia) | Search summary: $90 a second for commercial footage, with fees for public-domain material too. Page returned 403, UNVERIFIED. — [Rates](https://www.nfsa.gov.au/collection/curated/collection-reference-rates-and-fees) |
| Danish Film Institute | DKK 1,500 a minute handling fee for public-domain footage, 3-minute minimum. — [Prices](https://www.dfi.dk/node/42626) |
| National Film Archive of Japan, "Film IS a Document" | No downloads. Use other than streaming needs an arrangement with the archive (Japanese text, my reading). — [About](https://filmisadocument.jp/pages/about), [FAQ](https://filmisadocument.jp/pages/question) |

### Inferences
- Open Beelden works best as a one-time harvest of about 111 pages into a local index, refreshed occasionally, with English search terms translated to Dutch.
- "No Copyright - United States" and US public domain do not settle rights elsewhere. YouTube is worldwide, so foreign films need a second check.
- A public-domain film can have copyrighted music on its soundtrack. Muting archive film removes a large share of the risk.

### Gaps
- Not opened: Finna/Elonet (Finland; the site and API showed a browser challenge, not bypassed), Filmarkivet.se (timed out), University of South Carolina moving images (403), Texas Archive of the Moving Image (loaded without readable terms), NOAA Ocean Exploration media terms (404).
- Europeana needs a key, so its video holdings were not queried. — [API response](https://api.europeana.eu/record/v2/search.json?query=film)
- USDA has no confirmed film source of its own here. An archive.org query for USDA titles returned 125 movie items, not reviewed.
- Eye Filmmuseum's own download and commercial terms were not found. Its films in Open Beelden carry their own license per item.

## Which free stock video services allow commercial YouTube use, and which have an API?

### Takeaway
**Pexels has paused new API keys**, so it stays guided unless a key already exists. **Pixabay** (already connected) and **Coverr** (free tier, 50 calls an hour, free key) are the two that a script can use. **Mixkit** is manual only, and some of its clips are not allowed on YouTube at all.

### Cited Findings

| Service | Commercial YouTube use | API today | AI-made clips | Automated access | Verdict |
|---|---|---|---|---|---|
| Pexels | License page returned 403, UNVERIFIED | "New API key issuance is currently paused and cannot be requested." — [API page](https://www.pexels.com/en-us/api) | Uploads of generative AI content not permitted. — [Acceptable use](https://www.pexels.com/acceptable-use-policy/) | 200 requests an hour, 20,000 a month for key holders. — [Docs](https://www.pexels.com/api/documentation/) | Check first, guided |
| Pixabay | Yes, with no standalone resale. — [Terms](https://pixabay.com/service/terms/) | Free key; `/api/videos/` answered, asking for a key. — [Docs](https://pixabay.com/api/docs/) | Allowed if labeled. — [Terms](https://pixabay.com/service/terms/) | 100 requests per 60 seconds, 24-hour cache, no mass downloads. — [Docs](https://pixabay.com/api/docs/) | Check first |
| Coverr | Yes, no credit needed for website downloads. — [License](https://coverr.co/license) | Free key, "50 free calls per hour", no card. — [Developers](https://coverr.co/developers) | Library includes AI clips under the same stock terms. — [License](https://coverr.co/license) | Bulk downloading by API prohibited. — [License](https://coverr.co/license) | Check first |
| Mixkit | Free License: YouTube and commercial, yes. — [Free License](https://mixkit.co/license/modal/videoFree/). Restricted License: YouTube listed under "Not Allowed". — [Restricted License](https://mixkit.co/license/modal/videoRestricted/) | None found | Not stated on the pages opened | No "scripts or bots to mass download". — [Terms](https://mixkit.co/terms/) | Check first, by hand, Free License only |
| Dareful | CC BY 4.0, credit required; 242 videos. — [Site](https://dareful.com/) | None found | Not stated | Not stated | Check first, by hand |
| Videvo | Address now redirects to Freepik's video page. — [Redirect target](https://www.freepik.com/videos) | n/a | n/a | n/a | Skip |
| Life of Vids | Site timed out, UNVERIFIED | n/a | n/a | n/a | Skip for now |

- **Conflict on Pexels keys:** the documentation page still says keys are issued instantly, while the main API page says issuance is paused. The pause notice appears twice on the main page and is the one to trust. — [Docs](https://www.pexels.com/api/documentation/), [API page](https://www.pexels.com/en-us/api)
- For anyone with an existing Pexels key, video search has moved to `https://api.pexels.com/v1/videos/search`, and the older `/videos/` path is to be deprecated. — [Docs](https://www.pexels.com/api/documentation/)
- Coverr's free tier is labeled "Demo" and needs one app-level "Videos by Coverr" link. — [API docs](https://api.coverr.co/docs/). Production access comes with the paid Pro and Ultimate plans. — [Developers](https://coverr.co/developers)

### Inferences
- A personal search tool that shows a Coverr credit fits the Demo tier as described, but the docs don't define where Demo ends. Confirm before relying on it.
- The Pixabay API docs opened here show no AI-filter parameter, so AI clips need spotting by eye. The same goes for Coverr. For a history channel this matters: an AI clip shown as real would need the channel's AI label.
- When saving a Mixkit clip, record which of the two licenses its page showed.

### Gaps
- When Pexels paused keys, and whether existing keys still work, is unknown.
- Whether Coverr's API marks AI-made clips was not found.
- Pixabay's license summary page returned 403, so its wording here comes from the terms page.

## Can Creative Commons videos on YouTube or Vimeo be reused safely?

### Takeaway
The CC BY license allows reuse with credit, but YouTube's terms don't allow downloading the file, so a script must not fetch it. Use YouTube only to find CC videos, then get the file from the creator or from a copy on Commons or archive.org.

### Cited Findings
- Others can reuse a CC BY video under the license terms, with credit. A video with an active Content ID claim can't be marked CC BY. — [YouTube Help](https://support.google.com/youtube/answer/2797468)
- YouTube's terms bar downloading unless the service authorizes it or YouTube and the rights holders give written permission, and bar automated access such as scrapers. — [YouTube Terms](https://www.youtube.com/static?template=terms)
- API users must not "download, import, backup, cache, or store copies of YouTube audiovisual content" without YouTube's prior written approval. — [API developer policies](https://developers.google.com/youtube/terms/developer-policies)
- The API can find CC videos with `videoLicense=creativeCommon`. — [search.list reference](https://developers.google.com/youtube/data/reference/rest/v3/search/list). A keyless request returned 403. — [Endpoint](https://www.googleapis.com/youtube/v3/search?part=snippet&videoLicense=creativeCommon)
- Vimeo's API returned 401 without credentials. — [Endpoint](https://api.vimeo.com/videos?query=lake&filter=CC0). A search summary of Vimeo's help center says unauthorized scraping breaks its terms and that creators control whether a video can be downloaded. Not opened. — [Vimeo help](https://help.vimeo.com/hc/en-us/articles/27268612917777-What-is-data-scraping-and-what-can-I-do-to-protect-my-content-on-Vimeo)

### Inferences
- Verdict: **Check first**, guided only. The main risk is an uploader marking someone else's footage as CC BY. Prefer original footage from the channel that shot it, and save a dated screenshot of the license.
- On Vimeo, a creator-enabled download button on a CC BY or CC0 video is the safer route. NC and ND versions fail.

### Gaps
- Vimeo's current terms and API addendum returned 403, so its exact download wording is UNVERIFIED.

## How do public-domain films run into Content ID claims, and what evidence helps?

### Takeaway
Public-domain footage isn't allowed as a Content ID reference, yet false claims have happened, often through soundtracks or someone else's reuse. A claim is not a strike, but an appeal that is rejected can become one, so keep a proof file for every clip.

### Cited Findings
- Public domain footage, recordings and compositions, Creative Commons content and non-exclusively licensed content are all listed as ineligible for Content ID references. — [YouTube reference rules](https://support.google.com/youtube/answer/2605065?hl=en)
- Reasons YouTube accepts for a dispute include having all necessary rights and a mistaken match. Giving credit, owning a copy and not monetizing are "NOT legitimate reasons". — [Dispute a claim](https://support.google.com/youtube/answer/2797454?hl=en)
- The claimant has 30 days to answer a dispute. — [Dispute a claim](https://support.google.com/youtube/answer/2797454?hl=en). They have 7 days to answer an appeal, and can reject it with a removal request that, if valid, takes the video down and adds a strike. A counter notification is still possible. — [Appeal a claim](https://support.google.com/youtube/answer/12104471?hl=en)
- Disputing within 5 days holds all revenue from the first day of the claim. — [Monetization during disputes](https://support.google.com/youtube/answer/7000961?hl=en)
- Documented case: in 2022 a YouTuber's use of *Night of the Living Dead* was claimed through its soundtrack, and the dispute was rejected. — [TorrentFreak](https://torrentfreak.com/youtubers-lose-brains-over-night-of-the-living-dead-copyright-claims-220922/)
- Reported cases seen only in search summaries: Universal's 2019 claim over the government film *Your Life Work: The Librarian* after a feature film reused it, and claims on FedFlix and Apollo footage. — [Techdirt](https://www.techdirt.com/articles/20190420/23485242053/emilio-estevez-uses-some-public-domain-footage-film-so-universal-studios-force...), [Boing Boing](https://boingboing.net/2022/07/21/copyright-trolls-claim-public-domain-footage-of-apollo-moon-landing-on-youtube.html)
- Pixabay says some of its music contributors register tracks with Content ID, so legal use can still draw a claim. It advises disputing with the track title, URL and license summary link. — [Pixabay FAQ](https://pixabay.com/service/faq/)
- Separate from copyright: YouTube can remove monetization from a whole channel for reused content without significant original commentary or changes. — [Monetization policies](https://support.google.com/youtube/answer/1311392?hl=en)

### Inferences
- Content ID risk by source type:

| Risk | Sources | Why |
|---|---|---|
| Lower | Silent or muted US government film, Open Beelden Public Domain Mark items | Clear rights statement, no music |
| Medium | Prelinger, A/V Geeks, silent films with added scores | Clips resold and reused in documentaries; modern scores can be copyrighted |
| Higher | Films with music, TV commercials, feature films, CC videos on YouTube | Separate music rights, unreliable uploader labels |

- Proof to save for each clip: source page URL and item id, rights statement word for word, license URL from the API record, a dated screenshot, production year and producer, any copyright-notice or renewal check, and the timecodes used. This list is a recommendation, not YouTube's.
- Mute archive film by default and lay narration over it. Upload as private first, so claims show before publishing.

### Gaps
- No documented false claim naming Prelinger footage was found, and no figures on how often public-domain film is claimed.
