# Free modern stock photos, icons, vectors, textures, fonts and cross-source asset search

All checks were made on 2026-12-30. "Live" means one or a few small keyless requests answered. "Terms opened" means the official page was read through a fetch tool that summarizes pages, so re-read the exact wording before saving it to a rights log. UNVERIFIED means the official page could not be opened. No accounts were made, no keys used and no media files downloaded.

Verdicts follow the shared brief. MIT, Apache, ISC and OFL items are "Check first" because the brief's "Use" covers only public domain, CC0 and no known restrictions. They are low risk in practice.

## Which search engines cover many open sources at once? What are Openverse's current limits, filters and sources?

### Takeaway
Openverse is the only broad cross-source search checked here that has a working API and machine-readable license filters. Without a free registration it now allows only 10 searches a day, so a key is effectively required.

### Cited Findings

**Record: Openverse** | https://openverse.org | international | images and audio indexed from other sites | verdict: Use for `cc0` and `pdm` results once the source page confirms the license, Check first for `by` and `by-sa` | REST API, works without a key at a tiny limit, free key by registration | rights filter: yes, `license=` or `license_type=` | live, terms opened

- Live response headers for anonymous use: `anon_burst 100/min`, `anon_sustained 1000/day`, `anon_search 10/day`. Each search lowered the search count — [Openverse API, live request](https://api.openverse.org/v1/images/?q=snow+sled&license=cc0,pdm&page_size=2)
- The 10 a day is deliberate. The published settings say "Enough to try out the API" beside `THROTTLE_ANON_SEARCH` default `10/day` — [Openverse source code](https://raw.githubusercontent.com/WordPress/openverse/main/api/conf/settings/rest_framework.py)
- The same file sets registered (OAuth2) apps at 100 a minute and 10,000 a day, and "enhanced" apps at 200 a minute and 20,000 a day. These come from the code, not from a live registered request — [Openverse source code](https://raw.githubusercontent.com/WordPress/openverse/main/api/conf/settings/rest_framework.py)
- Older third-party figures conflict: a scraper vendor's page says 20 a minute and 200 a day for anonymous use (seen in search results only) — [Apify](https://apify.com/logiover/openverse-scraper). The live headers are the better evidence.
- Asking for 21 results a page without a key returned HTTP 401. Requests for 1 and 2 results worked, and the documented default is 20 — [live request](https://api.openverse.org/v1/images/?q=ornament&page_size=21), [API schema](https://api.openverse.org/v1/schema/?format=json)
- Several anonymous searches each reported exactly 240 results, which looks like a cap and not a true count — [live request](https://api.openverse.org/v1/images/?q=snow+sled&license=cc0,pdm&page_size=2)
- Registration is `POST /v1/auth_tokens/register/` with an app name, description and email. Until the emailed link is clicked, the app keeps anonymous limits — [API schema](https://api.openverse.org/v1/schema/?format=json)
- License values: `by`, `by-nc`, `by-nc-nd`, `by-nc-sa`, `by-nd`, `by-sa`, `cc0`, `nc-sampling+`, `pdm`, `sampling+`. License types: `all`, `all-cc`, `commercial`, `modification` — [API schema](https://api.openverse.org/v1/schema/?format=json)
- Other useful parameters: `source`, `excluded_source`, `category` (`digitized_artwork`, `illustration`, `photograph`), `extension`, `size`, `aspect_ratio`, `filter_dead` (on by default) — [API schema](https://api.openverse.org/v1/schema/?format=json). The list has no AI filter.
- Each result carries `foreign_landing_url`, `url`, `creator`, `license`, `license_url`, `source` and a ready-made `attribution` line — [live request](https://api.openverse.org/v1/images/?q=snow+sled&license=cc0,pdm&page_size=2)
- The live source list has 52 image sources. Largest and most relevant, by reported item count — [image stats, live](https://api.openverse.org/v1/images/stats/):

| Source | Items | Source | Items |
|---|---|---|---|
| Flickr | 536,950,051 | Museums Victoria | 184,155 |
| iNaturalist | 266,268,617 | NASA | 131,756 |
| Wikimedia Commons | 91,223,362 | Science Museum UK | 106,876 |
| Europeana | 14,240,777 | Wellcome Collection | 92,478 |
| Smithsonian Natural History | 4,990,743 | Cooper Hewitt | 92,148 |
| Rawpixel | 1,294,516 | Brooklyn Museum | 72,339 |
| Geograph Britain and Ireland | 1,090,119 | SMK Denmark | 53,680 |
| The Met | 502,081 | WP Photo Directory | 48,977 |
| SVG Silh | 358,942 | Cleveland Museum of Art | 42,650 |
| Finnish Heritage Agency | 318,492 | StockSnap | 40,450 |
| DigitaltMuseum (Norway) | 289,769 | Rijksmuseum | 29,999 |
| Biodiversity Heritage Library | 247,705 | NYPL | 1,281 |

- Terms: no scraping of the catalog, no getting around rate limits, and Openverse "reserves the right to charge fees for commercial uses of Openverse" — [Openverse terms](https://docs.openverse.org/terms_of_service.html)
- Openverse "does not verify its licensing status". Users must check each work — [Openverse terms](https://docs.openverse.org/terms_of_service.html)

**Other multi-source tools**
- Iconify plays the same role for icons (see the icons question). It returned 296 sets and 628,511 icons — [Iconify collections, live](https://api.iconify.design/collections)
- SVG Repo gathers icons from "various known sources of openly licensed content", with a license per item — [SVG Repo licensing](https://www.svgrepo.com/page/licensing/)

### Inferences
- **Connect first, in this order:**
  1. **Openverse with a free registered key.** One adapter reaches Flickr, Rawpixel, StockSnap, Europeana and many museums, with a license filter. Default to `license=cc0,pdm`. Offer `by,by-sa` as Check first. Exclude sources already connected directly (`wikimedia`, `nasa`, the `smithsonian_*` sources) to avoid duplicates.
  2. **Iconify.** No key, thousands of consistent icons for maps and diagrams, license returned with every search.
  3. **Poly Haven and ambientCG together.** Both CC0 with keyless APIs. Good for paper, wood, fabric and metal backgrounds.
  4. **Fontsource or the Google Fonts files.** Keyless, license field per font, includes revivals of historical type.
  5. **Pexels.** Already a guided source, and it has a free-key photo and video API, so it can become automatic. Filler only.
- WP Photo Directory is a good sixth: keyless and CC0.
- Openverse without a key could use up its 10 daily searches on one asset list. Show a "NO KEY" note, as the collector does for other keyed sources, or cache results.
- Registering needs an email address and a verification click, so it is the user's step.
- Openverse is a finder. For a history image, open `foreign_landing_url` and save the rights wording from the original institution. A Flickr user marking a scan "public domain" is not proof. The live test returned a 1920 magazine cover posted by an individual Flickr account.

### Gaps
- Creative Commons' own search portal was not opened, so its current state is UNVERIFIED.
- Audio source counts were not captured, because that endpoint returned a web page to the test request.
- Whether Openverse has ever charged a commercial user is unknown.

## Which stock photo sites have free APIs and terms that let a script save files?

### Takeaway
Pexels, Pixabay and the WP Photo Directory can work with a script that saves picks. Unsplash's API rules do not fit one. Flickr, StockSnap and Rawpixel are best reached through Openverse.

### Cited Findings

| Name | Holds | License | Verdict | Connection | Rate limit | Checked |
|---|---|---|---|---|---|---|
| [Pexels](https://www.pexels.com) | Modern photos and video | Pexels License | Check first, filler | API, free key | 200/hour, 20,000/month | Docs and license opened, API answers 401 without a key |
| [Pixabay](https://pixabay.com) | Modern photos, vectors, illustrations, video | Pixabay Content License | Check first, filler | Already connected | 100 per 60 seconds | Docs, license and FAQ opened |
| [WP Photo Directory](https://wordpress.org/photos/) | 49,108 modern photos | CC0 | Use, filler | WordPress REST API, no key | None seen | Live, guidelines opened |
| [StockSnap](https://stocksnap.io) | 40,450 items in Openverse | CC0 per search results and Openverse data | Check first until the license page is opened, filler | Openverse `source=stocksnap` | Openverse's | Site returned 403, live through Openverse |
| [Rawpixel](https://www.rawpixel.com) | 1,294,516 items in Openverse | CC0 items plus a paid library | Use only for items marked `cc0`, after a page check | Openverse `source=rawpixel&license=cc0` | Openverse's | Site returned 403, live through Openverse |
| [Flickr](https://www.flickr.com) | Photos, licenses vary by item | Per photo | Use for CC0 or PDM, Check first for BY and BY-SA | Openverse `source=flickr`. Own API needs a key | 3,600/hour per key | API terms opened, help page 403 |
| [Unsplash](https://unsplash.com) | Modern photos | Unsplash License | Check first, by hand only | API does not fit | Demo 50/hour, production 1,000/hour | Docs, guidelines, terms and license opened |
| [Burst by Shopify](https://www.shopify.com/stock-photos) | Modern photos | Shopify license, or CC0 on some (CC0 part not checked) | Check first, by hand | No API found | n/a | One license page opened |
| [Kaboompics](https://kaboompics.com) | Modern lifestyle photos | Standard or Editorial Use Only | Check first, Skip for Editorial | By hand | n/a | 403, UNVERIFIED |
| [Picryl](https://picryl.com) | Public domain aggregator | n/a | Skip as a source, use as a finder | By hand | n/a | 403, UNVERIFIED |

**Pexels**
- Photos `GET /v1/search`, video `GET /v1/videos/search`. The older `/videos/` paths are being deprecated — [Pexels API docs](https://www.pexels.com/api/documentation/)
- API users should show a prominent link to Pexels and credit photographers when possible. They may not "copy or replicate core functionality of Pexels" — [Pexels API docs](https://www.pexels.com/api/documentation/)
- Free to use and edit, no attribution required. No implied endorsement, no showing identifiable people in a bad light — [Pexels license](https://www.pexels.com/license/)

**Pixabay (corrections for the existing connection)**
- Requests "must be cached for 24 hours", permanent hotlinking of images is not allowed, and "Systematic mass downloads are not allowed" — [Pixabay API docs](https://pixabay.com/api/docs/)
- Content cannot be used "in a misleading or deceptive way" — [Pixabay license summary](https://pixabay.com/service/license-summary/)

**WP Photo Directory**
- `https://wordpress.org/photos/wp-json/wp/v2/photos?search=paper&per_page=1` answered without a key. The total header read 49,108 — [live request](https://wordpress.org/photos/wp-json/wp/v2/photos?search=paper&per_page=1)
- "Submissions must be licensed as CC0." Digital art and non-photographic images are not wanted, nor are recognizable faces — [WP Photo guidelines](https://wordpress.org/photos/guidelines/)

**Unsplash**
- "The API is to be used for non-automated, high-quality, and authentic experiences." Every use must hotlink the returned `photo.urls`. Apps must call the download endpoint and credit the photographer and Unsplash — [Unsplash API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines)
- A person can download and use photos free, including commercially, with no permission needed — [Unsplash license](https://unsplash.com/license)

**Flickr**
- An app is commercial if its "primary purpose" is "to derive revenue". Commercial keys need a separate application and may cost money. Photos may be stored only for "reasonable periods", with no more than 30 shown per page — [Flickr API terms](https://www.flickr.com/help/terms/api)
- Flickr's help center reportedly limits key requests to paying Pro members. This is from a search summary, because the page itself returned 403 — [Flickr help](https://www.flickrhelp.com/hc/en-us/articles/4404070036884-Flickr-API)
- The rate limit is 3,600 queries an hour per key — [Flickr developer guide](https://www.flickr.com/services/developer/api/)

**Sites that charge around public domain files**
- Rawpixel: secondary sources agree that public domain downloads are free and unlimited, but disagree on the free daily cap for other files (10 or 50). Its paid library has separate terms — [licenseorg guide](https://licenseorg.com/guide/images/rawpixel), [Shutterpoint review](https://www.shutterpoint.com/rawpixel-review). Both seen in search results only.
- Openverse returned Rawpixel CC0 items with direct 1024-pixel image links — [live request](https://api.openverse.org/v1/images/?q=engraving+ornament&source=rawpixel&license=cc0,pdm&page_size=2)
- Picryl: its operator's patron page lists unlimited original-resolution downloads and AI upscales as premium benefits, per a search summary — [GetArchive on Donorbox](https://donorbox.org/getarchive)

**Others**
- Burst grants free commercial use without attribution, but not resale of the files or building a competing service — [Shopify photo license](https://www.shopify.com/stock-photos/licenses/shopify-some-rights-reserved)
- Kaboompics "Editorial Use Only" photos are not cleared for commercial use, per a search summary — [Kaboompics FAQ](https://kaboompics.com/page/license-and-faq)

### Inferences
- The Unsplash API is a poor match for a script that saves files to disk. List Unsplash as guided: the user downloads by hand.
- A channel that plans to earn money may count as a commercial Flickr user. Openverse avoids the key problem, but the photo's own license still applies.
- Picryl is useful for spotting an image. Get the file and rights wording from the library it came from, which avoids both the fee and any AI upscale.
- All of these are modern filler. None of their photos should stand in for a historical event, place or object.

### Gaps
- Official terms for Rawpixel, Picryl, StockSnap and Kaboompics refused automated reading. Someone needs to open them in a browser.
- Burst's full terms of service were not read, so its stance on scripts is unknown.

## Which icon and vector sources are free commercially and scriptable?

### Takeaway
Iconify covers almost every icon set on the list through one keyless API with a license on each set. SVG Repo openly allows focused searches by agents. The Noun Project and unDraw restrict automated use.

### Cited Findings

**Record: Iconify** | https://iconify.design | international | 628,511 icons in 296 sets | license per set | verdict: Use for CC0 sets, Check first for the rest, Skip NC | keyless API, can be self-hosted | live, docs opened
- Search is `https://api.iconify.design/search?query=snowboard`. The reply includes each set's license title, SPDX code and link. Asking for 5 results returned 32, so trim results in the script — [live request](https://api.iconify.design/search?query=snowboard&limit=5)
- The SVG file is `https://api.iconify.design/{set}/{icon}.svg?height=512` — [live request](https://api.iconify.design/lucide/ship.svg?height=512)
- The public API is meant for loading icons into Iconify components. "Any other use is a bonus that should not be abused." No rate number is given, and self-hosting removes the limits — [Iconify API docs](https://iconify.design/docs/api/)
- License spread, counted from the live collection list — [Iconify collections](https://api.iconify.design/collections):

| License | Sets | Icons | Examples | Verdict |
|---|---|---|---|---|
| MIT | 158 | 398,734 | Tabler (7,056), Iconoir | Check first, low risk |
| Apache 2.0 | 33 | 89,925 | Material Symbols (15,828), Material Design Icons, Carbon, Noto emoji | Check first, low risk |
| CC BY 4.0 | 59 | 85,243 | Font Awesome 7 Free, Solar, Streamline free sets, Twemoji | Check first, needs credit |
| CC BY-SA | 9 | 23,429 | OpenMoji, Arcticons, Entypo | Check first, share-alike |
| CC0 | 10 | 11,471 | Pinhead (2,962), Maki, Temaki, Osmic, Simple Icons, Logos | Use, except brand marks |
| ISC | 4 | 6,684 | Lucide (2,212) | Check first, low risk |
| OFL | 12 | 5,956 | Weather Icons, Map Icons | Check first, low risk |
| CC BY 3.0 | 1 | 4,133 | Game-icons | Check first, needs credit |
| GPL family | 6 | 1,529 | WordPress, Dashicons, IcoMoon Free | Avoid, simpler options exist |
| CC BY-NC 4.0 | 1 | 479 | `ps` | Skip |

- Three more sets are under MPL 2.0, BSD 3-Clause and the Unlicense — [Iconify collections](https://api.iconify.design/collections)
- Hugeicons, already a guided source, is in Iconify as an MIT set of 6,114 icons, so it can become automatic — [Iconify collections](https://api.iconify.design/collections)
- Font Awesome Free: icons are CC BY 4.0, fonts are OFL, code is MIT. Brand icons may be used only "to represent the company, product, or service to which they refer" — [Font Awesome Free license](https://fontawesome.com/license/free)

**Record: SVG Repo** | https://www.svgrepo.com | icons and vectors | mixed licenses per item | verdict: Check first | web pages at `/vectors/{term}/`, no API tested | llms.txt, licensing and terms opened
- Its agent guide welcomes focused searches and single downloads, asks for a one-second delay, caching and no parallel bursts, and says not to harvest the whole library — [SVG Repo llms.txt](https://www.svgrepo.com/llms.txt)
- Its robots.txt sets a one-second crawl delay and blocks `/api/`, so a script should use the public search and item pages — [robots.txt](https://www.svgrepo.com/robots.txt)
- Items may be public domain, under SVG Repo's own license, GPL or a logo license, so the license must be read on each item page — [SVG Repo licensing](https://www.svgrepo.com/page/licensing/)

**CC0 vector libraries**
- **Openclipart** | https://openclipart.org | CC0, any purpose "including commercial products" — [Openclipart license](https://openclipart.org/share) | verdict: Use, by hand. The old JSON address returned a normal web page, not JSON — [live request](https://openclipart.org/search/json/?query=boat&amount=1)
- **Public Domain Vectors** | https://publicdomainvectors.org | "70,000+ vector images", all stated as CC0 — [home page](https://publicdomainvectors.org/en/) | verdict: Use, after a sanity check on brands and characters | no API mentioned. Its robots.txt allows general access — [robots.txt](https://publicdomainvectors.org/robots.txt)
- **FreeSVG** | https://freesvg.org | CC0, "Free for personal and commercial use" — [FreeSVG FAQ](https://freesvg.org/faq) | verdict: Use, by hand only. Its robots.txt blocks `/search?` and `/download/`, and also names sponsored Shutterstock blocks — [robots.txt](https://freesvg.org/robots.txt)
- **SVG Silh** | https://svgsilh.com | 358,942 items in Openverse — [image stats](https://api.openverse.org/v1/images/stats/) | connect with `source=svgsilh` | its own terms were not opened, so Check first
- **PhyloPic** | https://www.phylopic.org | animal and plant silhouettes, 13,448 items in Openverse — [image stats](https://api.openverse.org/v1/images/stats/) | own API answers without a key — [live request](https://api.phylopic.org/) | licenses vary, so Check first

**Restricted**
- **The Noun Project**: bans "data mining, robots, scraping" and large-scale copying, even of public domain icons. Free icons are CC BY 3.0 with credit — [Noun Project terms](https://thenounproject.com/legal/terms-of-use/). The API needs OAuth keys — [live request, HTTP 400](https://api.thenounproject.com/v2/icon?query=boat). It offers "Your first 30 days or $5 in value" free, which reads as a trial — [API page](https://thenounproject.com/developers/api-documentation/). Verdict: Skip for scripts, Check first by hand.
- **unDraw**: its license names automated ways to "link, embed, scrape, search or download the assets" without consent, and bars use in AI training — [unDraw license](https://undraw.co/license). Verdict: Check first, by hand only.

**Vintage ornaments and engravings**
- **Old Book Illustrations** | https://www.oldbookillustrations.com | scanned book illustrations. "We don't limit the use of the illustrations", and downloads are welcome "with no restriction in time or quantity", but it disapproves of website downloaders. Its descriptions are CC BY-NC-SA, so don't copy them. Status is a best guess using 1928 as the US date — [terms](https://www.oldbookillustrations.com/terms-of-use/) | verdict: Use after checking the book's date, by hand. The standard WordPress API address returned 404 — [live request](https://www.oldbookillustrations.com/wp-json/)
- **Openverse for ornaments**: `q=ornament&license=cc0,pdm&category=digitized_artwork` hit the 240-result cap, with Rawpixel items first — [live request](https://api.openverse.org/v1/images/?q=ornament&license=cc0,pdm&category=digitized_artwork&page_size=2)
- **Century Library**: a paid membership for vintage graphics, seen in search results only — [pricing](https://centurylibrary.com/pricing). Verdict: Skip, paid.

### Inferences
- Build an allow list from Iconify's `license.spdx` field: `CC0-1.0`, `MIT`, `Apache-2.0`, `ISC`, `OFL-1.1`, then `CC-BY-*` with automatic credit lines. Drop NC and GPL.
- Pick one icon family per video, such as Tabler, Lucide or Material Symbols, so graphics match.
- Maki, Temaki and Osmic are map symbols under CC0, which suits map scenes.
- A CC0 license on a logo file does not remove the trademark. Use Simple Icons and Logos only when the story is about that company.
- Rawpixel's results include reworked pieces. One live title read "Digitally enhanced". Use those as decoration, not as evidence, and go to the museum original for a historical item.

### Gaps
- "Heritage Library" could not be confirmed. The address tried, heritagelibrary.com, did not answer, and search found no matching service. UNVERIFIED.
- SVG Repo's external "Icon API" was not opened.
- FreeSVG and Openclipart collection sizes were not confirmed.
- PhyloPic's license filter settings were not confirmed.

## Which texture, paper, overlay and font sources are free commercially?

### Takeaway
ambientCG and Poly Haven are CC0 with keyless APIs. Fonts under the Open Font License are fine in video, and Fontsource lists them without a key. Textures.com does not suit a script.

### Cited Findings

**Textures**
- **ambientCG** | https://ambientcg.com | 2,978 assets, 14 of them matching "paper" | verdict: Use | keyless API at `https://ambientcg.com/api/v3/assets?q=paper&limit=1`. The older v2 address also answers and returns more detail by default — [v3, live](https://ambientcg.com/api/v3/assets?q=paper&limit=1), [v2, live](https://ambientcg.com/api/v2/full_json?q=paper&limit=1)
- All ambientCG assets are CC0, usable "even for commercial purposes", with no credit required. The page has no API rules — [ambientCG license](https://docs.ambientcg.com/license/)
- **Poly Haven** | https://polyhaven.com | 879 textures in the live list, plus other asset types | verdict: Use | keyless API at `https://api.polyhaven.com/assets?t=textures&c=fabric` — [live request](https://api.polyhaven.com/assets?t=textures&c=fabric)
- Poly Haven's API is free for commercial projects and its assets are CC0. Requests need a unique User-Agent naming the app, and a tool built on the live API must show that assets came from Poly Haven. No rate limit is stated — [Poly Haven API page](https://polyhaven.com/our-api)
- **Textures.com** | https://www.textures.com | downloads use Premium Credits. Its terms ban using "a program, script or AI agent to systematically or bulk download". Use in film and TV is allowed within the terms — [Textures.com terms](https://www.textures.com/support/terms-of-use) | verdict: Skip for scripts
- **StockSnap paper and fabric photos** are reachable through Openverse. "Aged Fabric" came back as CC0 — [live request](https://api.openverse.org/v1/images/?q=vintage+paper+texture&source=stocksnap,wordpress&license=cc0&category=photograph&page_size=1)

**Fonts**
- The Open Font License allows use in graphics, logos and video titling. The artwork does not fall under the license, and credit is "not required" — [OFL FAQ](https://openfontlicense.org/ofl-faq/)
- **Fontsource** | https://fontsource.org | 3,445 fonts in the live list: 3,375 OFL, 54 Apache, a few others. No key, with a `license` field per font — [Fontsource API, live](https://api.fontsource.org/v1/fonts) | verdict: Check first by the brief's rule, low risk
- **Google Fonts** | https://fonts.google.com | the official API needs a free key — [developer API](https://developers.google.com/fonts/docs/developer_api). The GitHub repo holds the font files, sorted into folders by license — [google/fonts](https://github.com/google/fonts). A third-party helper also answers without a key — [gwfh, live](https://gwfh.mranftl.com/api/fonts/im-fell-english?subsets=latin)
- **The League of Moveable Type** | https://www.theleagueofmoveabletype.com | 18 fonts listed, "free & open source, available to use commercially" under the OFL. Includes Goudy Bookletter 1911, League Gothic, Linden Hill and Sorts Mill Goudy — [home page](https://www.theleagueofmoveabletype.com/) | by hand
- Period-style fonts confirmed in Fontsource with their licenses — [Fontsource API, live](https://api.fontsource.org/v1/fonts):

| Font | License |
|---|---|
| IM Fell English, IM Fell DW Pica | OFL |
| Old Standard TT | OFL |
| Libre Caslon Text | OFL |
| Goudy Bookletter 1911 | OFL |
| League Gothic | OFL |
| UnifrakturMaguntia (blackletter) | OFL |
| Rye (Western display) | OFL |
| Special Elite (typewriter) | Apache 2.0 |

### Inferences
- Textures and fonts hardly change, so a small set saved once will do more than a live search. The brand kit still decides which fonts a video uses, so these suit props such as a recreated headline or label.
- A recreated newspaper page set in IM Fell or Special Elite is a modern graphic. Label it, and never log it as a historical document.
- Poly Haven's User-Agent rule can be met with a generic tool name that leaves out the user's name and project.

### Gaps
- No free, scriptable source for film grain, dust or light-leak overlays was verified. These can be made in an editor.
- Historical type specimen books were not checked here. Library scans of them belong with the library and archive notes.
- The Google Fonts FAQ page did not load its text, so its video wording is UNVERIFIED. The OFL FAQ covers the main case.

## Which sites are flooded with AI-made images, and can those be filtered out?

### Takeaway
Pixabay accepts labeled AI images, but its API docs show no way to filter them. Unsplash bans them. No source checked here offers a documented AI filter through a free API.

### Cited Findings

| Source | AI policy | Filter through the API |
|---|---|---|
| Pixabay | Allowed if "original, clearly labeled" and free of real people. Uploaders switch on an AI label — [FAQ](https://pixabay.com/service/faq/) | None documented, no field or parameter — [API docs](https://pixabay.com/api/docs/) |
| Unsplash | Not accepted: "content created by AI generative models" — [submission guidelines](https://help.unsplash.com/en/articles/2534415-unsplash-submission-guidelines) | Not needed in principle |
| Pexels | Unclear. The license page is silent — [license](https://www.pexels.com/license/). Users report AI items there, per a search summary — [Yahoo](https://tech.yahoo.com/ai/articles/designers-ai-making-stock-image-130010334.html) | None seen in the parameters read — [API docs](https://www.pexels.com/api/documentation/) |
| WP Photo Directory | No AI rule by name, but non-photographic images are discouraged and photos are moderated — [guidelines](https://wordpress.org/photos/guidelines/) | None seen |
| Openverse | No AI parameter in the API — [schema](https://api.openverse.org/v1/schema/?format=json) | Choose or exclude by `source` |
| Vecteezy | Named by users as having AI content, per the same article — [Yahoo](https://tech.yahoo.com/ai/articles/designers-ai-making-stock-image-130010334.html) | Not checked |
| Freepik | Mixed, with an on-site choice of "Exclude AI-generated" — [Freepik blog](https://www.freepik.com/blog/ai-generated-images-filter), search summary | Not checked |

- Filters are imperfect. Adobe Stock users report AI images getting past its exclude setting — [Adobe community](https://community.adobe.com/questions-32/ai-images-and-video-appearing-in-searches-even-with-exclude-generative-ai-filter-on-1497367), search summary
- DuckDuckGo and Kagi image search both offer an AI filter for hand searching — [Search Engine Journal](https://www.searchenginejournal.com/duckduckgo-adds-option-to-filter-out-ai-generated-images/551661/), [Kagi help](https://help.kagi.com/kagi/features/exclude-ai-images.html), search summaries

### Inferences
- The collector already marks Pixabay items "check first" because some are AI-made. That is still right. The user should open each Pixabay page and look for the AI label before approving.
- An AI-made pick must be logged as `ai_generated: true` under the project's rules, even if it came from a stock site.
- An `indexed_on` or upload date before 2022 lowers the chance that an Openverse result is AI-made. This is a rule of thumb, not proof.
- For anything that looks old, prefer a library or museum record over a stock site. AI "vintage" pictures are the main risk to this channel's accuracy.

### Gaps
- No source gave a measured share of AI images on any site, so "flooded" is user opinion and not a statistic.
- Pexels' help pages returned 403, so its AI upload rule is UNVERIFIED.
- Pixabay's raw API response was not inspected, because it needs a key. It could carry an undocumented AI field. The user's existing key could settle this in one request.
- AI policies for FreeSVG, Openclipart, Public Domain Vectors and Rawpixel were not found.
