# Free archives in Canada, the UK, Ireland, Australia and New Zealand

All checks were made on 2026-12-30. "Opened" means the page or API answered. "Search only" means the wording came from a web search summary of the page, because the page itself blocked or failed; reread it before relying on it. "UNVERIFIED" means no usable source was opened. Verdicts treat the channel as commercial. API checks used small keyless requests; no media was downloaded.

Connect first, in this order:
1. **DigitalNZ** (NZ): keyless, tens of millions of records, has "Use commercially" and "No known copyright restrictions" filters.
2. **Wellcome Collection** (UK): keyless, 73,988 public domain images plus 839 CC0, exact licence filter, IIIF.
3. **Te Papa** (NZ): self-issued guest token, 69,353 object records with no known restrictions, rights field on each image.
4. **National Library of Scotland** (UK): public domain mark written in the IIIF manifests, CC0 on the scans. No search API found, so it means crawling its IIIF collections.
5. **State Library of NSW and State Library Victoria** (Australia), as guided sources: clear commercial permission or a copyright-free pool, but no API confirmed.

For Great Lakes and Canadian topics, the best guided picks are **Toronto Public Library**, **City of Toronto Archives** and **City of Vancouver Archives**.

## What do Canadian archives (LAC, Canadiana, BAnQ, Toronto, Ontario, Vancouver, Great Lakes collections) allow, and do they have APIs?

### Takeaway
City and library collections (Toronto Public Library, Toronto Archives, Vancouver Archives) are the most usable. Canadiana, Archives of Ontario and LAC's Government of Canada material carry terms that block or need permission for commercial use. No open, keyless image-search API was confirmed for any Canadian archive here.

### Cited Findings

| Source | Holds | Rights | Verdict | Connect | Checked |
|---|---|---|---|---|---|
| [Toronto Public Library Digital Archive](https://digitalarchive.tpl.ca/) | Toronto and Ontario photos, maps, ephemera, Toronto Star photos | "Public Domain" images: "for any purpose (including personal, educational, research, commercial and marketing)". Credit "Courtesy of Toronto Public Library" is asked for. Toronto Star Photograph Archive: personal, educational and research only ([licences](https://tpl.ca/digital-archive/licences/)) | **Use** if labelled Public Domain. **Skip** Toronto Star | Web only; no API mentioned on the licence page | Licence page opened |
| City of Toronto Archives | City photos and records | "Permission is not required to use photographs in the public domain or those for which the City of Toronto holds copyright." ([ordering page](https://www.toronto.ca/city-government/accountability-operations-customer-service/access-city-information-or-records/city-of-toronto-archives/copying-whats-in-the-archives/ordering-digital-image-reproductions/)). No charge to publish (search only) | **Use** for public domain; **Check first** for City-copyright items | Web only. Toronto's [open data API](https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action/package_search?q=archives) answers without a key, but the archives search returned name lists and city data, not photos | Page and API opened |
| [City of Vancouver Archives](https://searcharchives.vancouver.ca) | City photos, maps, some film | No use fees, no formal permission or licensing paperwork; user must follow copyright law ([policy](https://vancouver.ca/your-government/archives-reproduction-of-materials-policy.aspx), search only) | **Use** when the item says public domain | Guided. The catalogue returned 403 to scripted requests, including robots.txt. [Vancouver open data](https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets) answers without a key; the one archival dataset seen was 1970s council minutes | Policy: search only. API opened |
| Library and Archives Canada (LAC) | National photos, maps, documents, art | Commercial redistribution of Government of Canada materials needs "prior written permission from the copyright administrator" unless otherwise specified. Expired images "may be in the Public Domain for use in Canada but may not be in the Public Domain for use in other countries" ([terms](https://www.canada.ca/en/library-archives/terms-conditions.html)) | **Check first**, item by item | Guided. [Collection Search](https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Result?q=Great%20Lakes&DataSource=Images) returned a 403 security check to a script. LAC also has a [Flickr account](https://flickr.com/people/lac-bac) | Terms opened |
| [Canadiana](https://www.canadiana.ca) (CRKN) | Early Canadian books, periodicals, government papers; [roadmap](https://www.crkn-rcdr.ca/en/future-canadiana) cites 65M images (search only) | "solely for your personal, non-commercial use"; "You may not use spiders, robots, data mining techniques or other automated devices" to download without written permission. Dated 2021-07-19, under review ([terms](https://pub.canadiana.ca/terms)) | **Research only** | Do not automate. API access is described as a plan | Terms opened |
| BAnQ numérique (Québec) | Québec photos, posters, maps, newspapers | 2019 announcement: over 100,000 public domain heritage items in "libre utilisation" without restriction, with Creative Commons and RightsStatements.org labels to follow. Commercial use is not named ([announcement](https://www.quebec.ca/nouvelles/actualites/details/banq-permet-la-libre-utilisation-de-plus-de-100-000-documents-patrimoniaux-du-domaine-public-numerises-et-diffuses-sur-son-portail-web)) | **Check first**; use only items labelled public domain | Guided. [Portal](https://numerique.banq.qc.ca/) answers; no API found | Announcement and portal home opened |
| Archives of Ontario | Provincial records, photos | Permission needed to publish, exhibit or broadcast, for-profit or not; one-time use ([copyright guide](https://www.archives.gov.on.ca/copyright-and-your-research/), [Visual Database terms](https://www.archives.gov.on.ca/en/db/vdb/vdb_order.aspx), search only) | **Skip** unless permission is granted | Guided; bot check on the page | Search only |
| [Maritime History of the Great Lakes](https://images.maritimehistoryofthegreatlakes.ca/) | Ships, ports, newspaper clippings, from many contributors | No rights statement found | **Research only** until an item shows a clear statement | Guided. Cloudflare challenge blocked a scripted request | [About page](https://images.maritimehistoryofthegreatlakes.ca/about/1), search only |
| [OurOntario](https://search.ourontario.ca) | Ontario community photos and newspapers | UNVERIFIED | **Research only** for now | Guided; Cloudflare challenge | Blocked |

### Inferences
- The LAC sentence covers Government of Canada materials. It does not clearly extend to expired private photographs, so those may be usable, but the US status needs its own check.
- Two of the best Great Lakes sites refuse scripts. They belong in the guided list, not the automatic one.

### Gaps
- Whether the TPL Digital Archive has a public API was not tested.
- Ingenium (Canada's science museum, including rail photos) looked promising, but its open data page returned 403 and search found no licence text. UNVERIFIED.

## What do UK and Irish institutions allow commercially?

### Takeaway
Wellcome Collection and National Library of Scotland out-of-copyright items are the UK's usable sources. The UK National Archives, V&A, Science Museum Group, Imperial War Museums and National Library of Ireland all fail on noncommercial terms, fees or permission. The British Library is only partly restored.

### Cited Findings

| Source | Holds | Rights | Verdict | Connect | Checked |
|---|---|---|---|---|---|
| [Wellcome Collection](https://wellcomecollection.org) | Health, daily life, advertising, science images | Licence on every image. Live counts: 73,988 public domain mark, 839 CC0, 17,639 CC BY, 4,202 CC BY-NC ([API](https://api.wellcomecollection.org/catalogue/v2/images?locations.license=pdm&pageSize=1)). Digitised **archives** are under CC BY-NC ([copyright page](https://docs.wellcomecollection.org/collections-information/lQ0fMyP8xr8hWWJiQkfl/enquiries/images-and-copyright)) | **Use** pdm and cc-0; **Check first** cc-by; **Skip** cc-by-nc | Keyless JSON API ([docs](https://developers.wellcomecollection.org/)). Filter: `locations.license=pdm,cc-0`. Full-size images through IIIF. No rate limit seen on the pages opened | API and docs opened |
| [National Library of Scotland](https://digital.nls.uk) | Books, chapbooks, photos, maps | "Faithful copies have the same copyright status as the original"; NLS waives digitisation rights under CC0. Some items are CC BY-NC-SA, which needs permission for commercial use. Older items may carry outdated labels ([copyright](https://www.nls.uk/copyright/)). Most still images carry no permission fee ([fees](https://www.nls.uk/tools-for-research/copyright/licensing-fees/), updated 2026-02-19) | **Use** items marked public domain; **Skip** NC | Keyless IIIF: [top collection](https://view.nls.uk/collections/top.json). A sample [manifest](https://view.nls.uk/manifest/1204/4314/120443143/manifest.json) carries the public domain mark link inside `attribution`, so a script can test it. No text-search API found | Terms, fees and IIIF opened |
| [NLS Maps](https://maps.nls.uk) | Historical maps, including Ordnance Survey | Some map collections are excluded from the normal commercial rules and usually need a fee ([copyright](https://www.nls.uk/copyright/)) | **Check first**, map by map | Web. The site returned 405 to scripted requests | Maps terms page not opened |
| [British Library](https://www.bl.uk) | Manuscripts, books, maps, sound | See the status notes below | **Check first**; use its [Flickr account](https://www.flickr.com/photos/britishlibrary/) | No working image API found | Status guide opened |
| National Library of Wales | Welsh photos, maps, newspapers | Rights labels vary by item: Public Domain Mark, Unknown Copyright, CC BY-NC-SA. Its [licensing page](https://www.library.wales/commercial-services/media/licensing) asks people to contact it for commercial re-use (search only) | **Check first**; easiest through Wikimedia Commons, where it has released images | IIIF exists, but the image host showed a Cloudflare challenge | [Policy page](https://www.library.wales/copyright/intellectual-property-rights-policy) returned 403 |
| UK National Archives (TNA) | Government records | Open Government Licence does not cover images downloaded from Discovery or the image library; Image Library permission is needed for internet or commercial use ([image reproduction](https://www.nationalarchives.gov.uk/legal/copyright/image-reproduction/), search only) | **Research only** for facts and transcribed text; **Skip** images | Keyless catalogue [API](https://discovery.nationalarchives.gov.uk/API/search/records?sps.searchQuery=toaster&sps.resultsPageSize=1) answers with JSON metadata. robots.txt disallows `/image/` and `/browse/` | API and robots opened; terms page returned 403 |
| Science Museum Group | Objects, technology, railways | Images generally CC BY-NC-SA 4.0, with commercial licensing through its picture library ([about](https://collection.sciencemuseumgroup.org.uk/about), search only) | **Skip** images; **Research only** for object facts | API exists but returned 403. [Datasets](https://coimages.sciencemuseumgroup.org.uk/datasets/index.html) are for academic or personal research | Search only |
| V&A | Design, household objects, fashion | Fees apply to "any commercial use", including "commercial website and digital use". The API is for non-commercial personal and educational use ([terms](https://www.vam.ac.uk/info/va-websites-terms-conditions)) | **Skip** images and API | Keyless API answers; guideline 3,000 calls a day, one per second | Terms and API opened |
| Imperial War Museums | War photos, film, sound | Own Non-Commercial Licence. Its examples of allowed use reportedly include YouTube channels with advertising ([licence](https://www.iwm.org.uk/corporate/policies/non-commercial-licence), search only). Commercial use carries fees | **Skip** under the brief's NC rule | Guided; Cloudflare challenge | Search only |
| National Library of Ireland | Irish photos, maps, manuscripts | Permission "must be secured in advance of publication, broadcast or exhibition", online included. Websites and broadcast: €30 an image for 1 to 10, €20 for 11 or more ([re-use page](https://www.nli.ie/collections/using-our-collections/permission-re-use)) | **Skip** from its own site | Catalogue showed a Cloudflare challenge | Terms opened |
| Digital Repository of Ireland | Irish archives from many depositors | Each object carries the licence its depositor chose ([FAQ](https://dri.ie/general-faq), search only) | **Check first**; CC0 or CC BY items only | Offline: its OAI-PMH address returned 503 with "temporarily taken offline for security maintenance" | Notice seen; terms returned 403 |

**British Library after the October 2023 attack**
- The library's service guide, updated 2026-12-10, lists over 2,000 digitised manuscripts online "with more to come", some collection images on Flickr, some audio on site by appointment, and moving image content "Currently unavailable" ([guide](https://bl.libguides.com/currently-available/introduction/by-content-type)).
- Its [cyber incident page](https://bl.uk/cyber-incident) still says "our digital collection and access to electronic resources is currently unavailable". The two pages conflict; the guide has the later visible date.
- In 2024, restored manuscript pages had no image download ([Medievalists.net](https://www.medievalists.net/?p=100877), search only). The 2026 position was not confirmed.

### Inferences
- The IWM example is worth a direct look by the user. If the page does name ad-supported YouTube channels, IWM could move to Check first, but the licence is still labelled noncommercial.
- For British Library material, Flickr and Wikimedia Commons are more dependable than its own site. Both are already on the user's source list.

### Gaps
- TNA Discovery API terms and rate limits were not found.
- The exact list of excluded maps at NLS was not opened.
- National Library of Ireland images on Flickr Commons were not checked. The fee page does not address out-of-copyright items.

## What do Trove, DigitalNZ, Te Papa, the Australian state libraries and Museums Victoria offer, and what are their API terms?

### Takeaway
New Zealand has the best connections: DigitalNZ and Te Papa both let a script filter by rights. In Australia, the state libraries give the clearest commercial permission, while Trove needs a key and explicit approval for commercial use.

### Cited Findings

| Source | Holds | Rights | Verdict | Connect | Checked |
|---|---|---|---|---|---|
| [DigitalNZ](https://digitalnz.org/developers) | Aggregator: National Library, Auckland Museum, Auckland Libraries, Te Papa, Canterbury Museum and others | Image facets, live: 2,822,233 "Use commercially"; 855,318 "No known copyright restrictions". The API terms cover metadata only; rights in each image stay with its owner. Commercial use of selected metadata is allowed under supplementary terms. Each item shown must name and link its source ([terms](https://digitalnz.org/about/terms-of-use/developer-api-terms-of-use)) | **Use** "No known copyright restrictions"; **Check first** other "Use commercially" items (often CC BY) | Keyless JSON: `https://api.digitalnz.org/records.json?text=ferry&and[category][]=Images&and[copyright][]=No known copyright restrictions` returned 2,501 results. Also `and[usage][]=Use commercially`. 10,000 calls a day per key; keyless callers share one 10,000-call pool | API and terms opened |
| Papers Past, via DigitalNZ | NZ newspapers | DigitalNZ counts 21,014,413 "Use commercially" newspaper records. Rights vary: two sampled 1970s items from a local collection were "All rights reserved" ([sample query](https://api.digitalnz.org/records.json?text=roller+skating&and%5Bcategory%5D%5B%5D=Newspapers)) | **Use** only with the usage filter on; otherwise **Research only** | Through DigitalNZ. The Papers Past site returned a bot-check page | API opened; site's own terms UNVERIFIED |
| [Te Papa](https://collections.tepapa.govt.nz) | Objects, photos, art, natural history | "Some images are openly available and have no restrictions on reuse"; others are CC BY-NC-ND ([terms](https://www.tepapa.govt.nz/about/collections/all-te-papa-websites/copyright-and-terms-use)). Live object counts: 69,353 no known copyright restrictions, 168,236 CC BY 4.0 (the sampled item was a plant specimen), 23,112 CC BY-NC-ND | **Use** no known restrictions; **Check first** CC BY; **Skip** NC-ND | [API](https://github.com/te-papa/collections-api/wiki/Getting-started): an unauthenticated call returns a one-hour guest token, sent as `Authorization: Bearer`. A free registered key allows 10 requests a second. Filter: `q=bicycle AND hasRepresentation.rights.title:"No Known Copyright Restrictions"` (70 results) | API and terms opened |
| [Trove](https://trove.nla.gov.au) (National Library of Australia) | Newspapers, photos, maps from many Australian partners | Metadata terms are the non-commercial version; commercial users must contact Trove and get explicit permission ([using the API](https://trove.nla.gov.au/about/create-something/using-api), [terms](https://trove.nla.gov.au/about/create-something/using-api/trove-api-terms-use), search only). Item rights sit with each partner | **Check first**: ask Trove before any API use. By hand, use items marked out of copyright | v3 API; a keyless request returned 401. v2 ended September 2024 (search only). A [third-party page](https://glam-workbench.net/trove-api-v3) says keys expire after 12 months, renewable | API error seen; terms page returned 429 |
| State Library of NSW | Sydney and NSW photos, maps, manuscripts | "You may freely use material in the Library's catalogue that is not in copyright for any purpose such as... commercial purposes." Asks for creator and library credit ([copyright](https://www.sl.nsw.gov.au/copyright)) | **Use** items not in copyright | Guided. The [collection site](https://collection.sl.nsw.gov.au/) returned 403 to a script | Terms opened |
| [State Library Victoria](https://images.slv.vic.gov.au/) | Melbourne and Victoria photos, maps | Separate "Copyright-free image collection". Search summaries give 225,000+ images, all out of copyright, credit required, and prior permission for Indigenous content ([image pool](https://www.slv.vic.gov.au/search-discover/explore-our-digital-image-pool), search only) | **Use** from this pool, with credit | Guided; no API confirmed | Pool home opened, title only |
| State Library of Queensland | Queensland photos, maps, WWI portraits | [Picture Queensland](https://www.data.qld.gov.au/dataset/4295bf38-708a-4832-9665-443b6c08e4e1): about 40,000 out-of-copyright photos. Rows say "Copyright expired"; the dataset is CC BY 4.0. [Digitised maps](https://www.data.qld.gov.au/dataset/befaf9ae-6100-441f-9f77-2f9ed377e105) are also described as out of copyright | **Use** "Copyright expired" rows, with credit | Keyless [CKAN API](https://www.data.qld.gov.au/api/3/action/package_search?q=author_email:opendata@slq.qld.gov.au) (35 datasets) and bulk CSV or XML. **Problem:** the Picture Queensland files date from August 2019, and the four image links tested did not connect. Use the file as an index, then find the item in [the catalogue](https://onesearch.slq.qld.gov.au) | API and first rows opened |
| [Museums Victoria](https://collections.museumsvictoria.com.au) | Objects, technology, photos | Record data CC0 or CC BY 4.0; images "carry open licenses wherever possible or are marked as Public Domain" ([dataset page](https://discover.data.vic.gov.au/dataset/museum-victoria-collections-api), search only). A separate [image page](https://museumsvictoria.com.au/contact-us/ask-us/image-requests/) asks for permission to commercialise website material (search only) | **Check first**; public domain items are the safest | JSON [API](https://collections.museumsvictoria.com.au/developers) that requires a User-Agent header (search only). My request got a Cloudflare challenge | Search only |
| [National Museum of Australia](https://data.nma.gov.au/object?text=bicycle&media=*&limit=1) | Everyday objects | One sampled image was CC BY-SA 4.0 and its record metadata CC BY-NC 4.0 | **Check first** images; **Research only** for record text | API answers without a key; image rights are in the media `rights` field. A one-request-a-second limit is reported for its API Explorer ([terms](https://www.nma.gov.au/about/our-collection/museum-api/collection-api-terms-of-use), search only) | API opened; terms returned 403 |

### Inferences
- DigitalNZ covers Auckland Libraries and Auckland Museum. Both of their own sites blocked my scripted requests, so the aggregator is the cleaner route.
- Te Papa's own filter is stricter than its download flag. `allowsDownload:true` also appears on CC BY-NC-ND images, so filter on the rights title.

### Gaps
- DigitalNZ's list of metadata cleared for commercial use was not found. Ask develop@digitalnz.org before the channel earns money.
- Te Papa's API terms PDF was not opened.
- Powerhouse (Sydney) answers on the web, but its terms were not checked. The Australian War Memorial API and National Archives of Australia did not respond or blocked access.

## How do Crown copyright, the Open Government Licence and local public-domain terms affect a US-based channel?

### Takeaway
"Public domain in Canada" or "in Australia" does not settle US status. Material published before 1931 is safe in the US. For later items, check whether the work was still protected in its home country on 1 January 1996. This is a working guide, not legal advice, and most of it comes from Wikimedia Commons' summaries, not the statutes.

### Cited Findings
- **US cut-off:** works published before 1 January 1931 anywhere are not in US copyright. Later foreign works generally had US copyright restored if still protected at home on the URAA date ([Commons: URAA](https://commons.wikimedia.org/wiki/Commons:URAA-restored_copyrights), search only).
- **Canada:** non-Crown photographs taken before 1 January 1949 are public domain in Canada. Crown works expire 50 years after publication. URAA date 1 January 1996 ([Commons: Canada](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Canada)).
- **Australia:** photographs taken before 1 January 1955 are public domain there. Government-owned material lasts 50 years from the year it was made. URAA date 1 January 1996 ([Commons: Australia](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Australia)).
- **New Zealand:** Crown copyright lasts 100 years from the end of the year the work was made. URAA date 1 January 1996 ([Commons: New Zealand](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/New_Zealand)).
- **UK:** Crown works generally last 125 years from creation, or 50 years from commercial publication if published within 75 years of creation ([GOV.UK](https://www.gov.uk/government/publications/copyright-notice-duration-of-copyright-term/copyright-notice-duration-of-copyright-term), search only). Pre-1957 Crown photographs are treated separately: 50 years from creation ([Commons: UK](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/United_Kingdom), search only).
- **UK Crown expiry abroad:** Commons reports that HMSO "has declared that the expiry of Crown Copyrights applies worldwide", citing a 2005 email ([PD-UKGov](https://commons.wikimedia.org/wiki/Template:PD-UKGov)).
- **Open Government Licence at TNA:** covers its website material and transcribed text from Crown public records, but not images from Discovery or the image library ([TNA](https://www.nationalarchives.gov.uk/legal/copyright/crown-copyright-and-our-website/), search only).
- **Ontario:** commercial reuse of ontario.ca material needs a licence from the King's Printer ([ontario.ca](https://www.ontario.ca/copyright), search only).

### Inferences
- The US cut-off moves on 1 January 2027, when works published in 1931 should enter the US public domain. A script should calculate the year, not hardcode it.
- A Canadian or Australian photo that was already public domain at home on 1 January 1996 should not have been restored in the US. If the old term was 50 years from creation, that points to photos taken before 1946. Confirm the older rule before coding it.
- Suggested script rule for these countries: **Use** if published before 1931 or explicitly CC0 or public domain mark; **Check first** for 1931 onward, even when the archive says "copyright expired".
- "No known copyright restrictions" is the archive's own finding. It is accepted under the brief, but it is not a US clearance.

### Gaps
- Neither the US statute nor the Canadian, Australian and New Zealand acts were opened.
- The Open Government Licence v3 page returned 403, so its exact attribution wording was not checked.
- US treatment of unpublished foreign photographs was not researched, and many archive photos were never published.
