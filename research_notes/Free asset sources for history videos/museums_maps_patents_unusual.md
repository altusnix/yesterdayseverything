# Museums, maps, patents and unusual sources

How to read this: every check was made on 2026-12-30. "Live" means a small keyless request to the API returned data that day. "UNVERIFIED" means the official page or API could not be opened, usually because of a bot check, which was not bypassed. Verdicts assume a commercial channel. Counts are API totals from that day unless noted.

## Which museums have open-access APIs or data dumps, which allow commercial use, and how can open items be filtered?

### Takeaway
The Met, Cleveland, Art Institute of Chicago, SMK, Rijksmuseum, Getty and the National Gallery of Art can all be connected without a key, allow commercial use of their open images, and carry a machine-readable open flag. V&A, Science Museum Group and Harvard have good APIs but their image terms bar commercial use, so skip their images.

### Cited Findings

**Use: keyless and confirmed live**

- **The Met** | US | worldwide art plus decorative arts, tools and household objects | images, data
  - Rights: CC0 for works it believes are public domain; the museum says the policy covers scholarly and commercial use of 375,000+ images. — [Met press release, read as a search summary](https://www.metmuseum.org/press-releases/open-access-2017-news). The [image policy page](https://www.metmuseum.org/policies/image-resources) hit a bot check: UNVERIFIED.
  - **Breaking change:** `/public/collection/v1/search` now returns HTTP 410. It was retired on 2026-10-01. The replacement is `/public/collection/v1.1/search`, paged with `offset` and `limit` (default 100, maximum 500). — [Met API docs](https://metmuseum.github.io/), and [the 410 message itself](https://collectionapi.metmuseum.org/public/collection/v1/search?q=toaster)
  - Filter: `hasImages=true&isPublicDomain=true`. Live: "toaster" 41, "lamp" 3,701. — [live query](https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=toaster&hasImages=true&isPublicDomain=true&limit=3)
  - Search returns only IDs. Fetch `/v1/objects/{id}` (still live) and re-check `isPublicDomain`; `primaryImage` is the full-size file. — [live object](https://collectionapi.metmuseum.org/public/collection/v1/objects/436535)
  - Limit: 80 requests a second, no key. Bulk: Open Access CSV. — [Met API docs](https://metmuseum.github.io/)
- **Cleveland Museum of Art** | US | 41,905 CC0 works with images | images, data
  - Rights: CC0, credit appreciated but not required; no use of the museum's trademarks. — [CMA open access](https://www.clevelandart.org/open-access)
  - Filter: `cc0=1&has_image=1`; each record has `share_license_status` with the values CC0, Copyrighted or Other. All the data is CC0, but only CC0 works come with CC0 images. — [CMA API docs](https://openaccess-api.clevelandart.org/); [live query](https://openaccess-api.clevelandart.org/api/artworks/?cc0=1&has_image=1&limit=1)
  - Search returns image URLs directly, so it takes one call per search. No key. Rate limit not found.
- **Art Institute of Chicago** | US | 62,347 public-domain works | images, data
  - Rights: images labelled "CC0 Public Domain Designation" may be used for any purpose, including commercial. — [AIC open access images](https://www.artic.edu/open-access/open-access-images)
  - Gotcha: the `description` field is CC BY 4.0, not CC0. — [live record, license_text](https://api.artic.edu/api/v1/artworks/28560?fields=id,title,is_public_domain,copyright_notice,image_id)
  - Filter: `query[term][is_public_domain]=true`. Build images from `image_id` on the IIIF base `https://www.artic.edu/iiif/2`, using `/full/843,/0/default.jpg`. — [AIC API docs](https://api.artic.edu/docs/)
  - Limit: 60 requests a minute without a key. Weekly data dumps on GitHub. The docs ask for an `AIC-User-Agent` header with a project name and contact email as a courtesy, so the user should decide what goes there. — [AIC API docs](https://api.artic.edu/docs/)
- **SMK, National Gallery of Denmark** | Denmark | 39,566 public-domain works with images | images, data
  - Filter: `filters=[public_domain:true],[has_image:true]`. Each record has a `rights` URL (the test item returned the Public Domain Mark). No key. — [live query](https://api.smk.dk/api/v1/art/search/?keys=stol&filters=[public_domain:true],[has_image:true]&rows=1&fields=rights); [API docs](https://api.smk.dk/api/v1/docs/)
  - Search in Danish ("stol" for chair). SMK's own terms page did not load: UNVERIFIED.
- **Rijksmuseum** | Netherlands | metadata for 800,000 objects; strong on household objects, prints and photographs | images, data
  - Rights: public-domain items carry PDM or CC0; some of the museum's own rights are CC BY 4.0. Commercial users get the same terms as everyone else. — [Rijksmuseum data policy](https://data.rijksmuseum.nl/policy/information-and-data-policy); [data services](https://data.rijksmuseum.nl/)
  - Connect: the Search API answered with no key: `https://data.rijksmuseum.nl/search/collection?imageAvailable=true&title=stoel` (2,460 results; "toaster" gave 0). — [live query](https://data.rijksmuseum.nl/search/collection?imageAvailable=true&title=stoel)
  - Gotchas: it returns Linked Art JSON. Getting an image takes three hops: object → `shows` (VisualItem) → `digitally_shown_by` (DigitalObject) → `access_point`, an IIIF URL. Rights cannot be set in the search as far as was found; read them from the record. One record contained both a PDM and a CC0 link, so check which node each belongs to. — [live object](https://id.rijksmuseum.nl/200100988); [live digital object](https://id.rijksmuseum.nl/5008910398567010810098)
- **Getty** | US | over 86,000 artwork images, plus 78,000 more listed on the page, in Open Content | images, data
  - Rights: items with the CC0 icon can be used commercially without fees. — [Getty Open Content](https://www.getty.edu/projects/open-content-program/)
  - Connect: Linked Art REST, ActivityStream, IIIF and SPARQL, all keyless. A SPARQL query was live. — [Getty API docs](https://data.getty.edu/museum/collection/docs/); [SPARQL endpoint](https://data.getty.edu/museum/collection/sparql)
  - Filter: object records link to CC0 or a rightsstatements.org value, so filter by that URI in SPARQL. There is no simple keyword endpoint in the docs read. More work than the others.
- **National Gallery of Art** | US | data on 130,000+ works; 50,000 to 60,000+ open images depending on the page | images, data
  - Rights: CC0 for open images, commercial included; no logo use. — [NGA open access policy, read as a search summary](https://www.nga.gov/notices/open-access-policy.html); nga.gov itself showed a bot check: UNVERIFIED directly.
  - Connect: bulk CSV on GitHub, CC0, no key. — [NGA opendata](https://github.com/NationalGalleryOfArt/opendata)
  - Filter: `data/published_images.csv` has an `openaccess` column (1 = open), an `iiifurl`, and an `assistivetext` description that names details such as words on a jug, which makes it useful for object searches. — [published_images.csv, first rows read](https://raw.githubusercontent.com/NationalGalleryOfArt/opendata/main/data/published_images.csv)
- **Minneapolis Institute of Art** | US | images, data
  - Live and keyless: `https://search.artsmia.org/{query} AND rights_type:"Public Domain"` gave 343 for "chair". — [live query](https://search.artsmia.org/chair%20AND%20rights_type:%22Public%20Domain%22?size=1). Verdict: Check first, because its image terms were not opened.
- **Wellcome Collection** | UK | health, household, food and advertising images | images, texts
  - Filter: `locations.license=pdm,cc-0`. Live: 2,330 images for "advertisement"; each result gives credit, license and an IIIF URL. No key. — [live query](https://api.wellcomecollection.org/catalogue/v2/images?query=advertisement&locations.license=pdm,cc-0&pageSize=2). Verdict: Use, for PDM and CC0 items only.
- **Swedish heritage aggregator (K-samsök)** | Sweden | many museums in one API
  - Live and keyless. `mediaLicense="http://kulturarvsdata.se/resurser/license#cc0"` gave 939 for "stol". Responses are XML/RDF. A second query using the Public Domain Mark URI returned 0, so the exact license URIs need working out. — [live query](https://kulturarvsdata.se/ksamsok/api?method=search&version=1.1&hitsPerPage=1&query=text%3Dstol%20AND%20mediaLicense%3D%22http%3A%2F%2Fkulturarvsdata.se%2Fresurser%2Flicense%23cc0%22). Verdict: Check first, per item.

**Free key or token needed**

- **Te Papa** | New Zealand | 800,000+ items, 150,000+ with images | Free key; also hands out a one-hour guest key when called without one. 10 requests a second on a permanent key. — [Te Papa API guide](https://github.com/te-papa/collections-api/wiki/Getting-started). Verdict: Check first; image rights vary by item and the API terms PDF was not opened. The guest key was not used.
- **Paris Musées** | France | 150,000 works from the city's museums, including Carnavalet | CC0, "whether for commercial use or not"; first release was 2D works only. GraphQL API at apicollections.parismusees.paris.fr. — [Paris Musées announcement](https://parismusees.paris.fr/en/actualite/open-content-150000-works-from-the-museum-collections-of-the-city-of-paris-freely). The endpoint answered one empty request and refused a query with 403, so a token is likely needed. Verdict: Use for CC0 files.
- **DigitaltMuseum** | Norway and Sweden | everyday objects from folk museums | Solr API; docs list `artifact.license` and `artifact.hasPictures:true` as fields and publish a `demo` key. — [DIMU API docs](https://api.dimu.org/doc/public_api.html). The test address redirected to the docs, so no live result. Verdict: Check first, per item.
- **NYPL Digital Collections** | US | free sign-up token, 10,000 requests a day, `publicDomainOnly=true` filter, `/items/rights` endpoint. — [NYPL API docs](https://api.repo.nypl.org/). Verdict: Use for public-domain items. Strong for menus, trade cards and city views (from general knowledge, not checked).

**Skip for images on a commercial channel**

- **V&A** (UK): API is live and keyless ("toaster" 27 records), but it is offered for "non-commercial personal and educational purposes", and fees apply to commercial digital use through V&A Images. — [V&A terms, sections 3 and 9](https://www.vam.ac.uk/info/va-websites-terms-conditions). Verdict: Research only.
- **Science Museum Group** (UK): JSON API is live, but images are released under a Non-Commercial Creative Commons license, and commercial use goes through a paid picture library. — [SMG collection, about](https://collection.sciencemuseumgroup.org.uk/about). Verdict: Research only. This one is a loss, since it covers domestic appliances well.
- **Harvard Art Museums** (US): content is for "personal, noncommercial use". Key needed. — [Harvard terms](https://harvardartmuseums.org/terms-of-use); [API page](https://harvardartmuseums.org/collections/api). Verdict: Skip.

**Other checks**

- **Cooper Hewitt** (US): `api.collection.cooperhewitt.org/rest/` returned a storage "NoSuchKey" 404, and the collection site redirects to si.edu. Its page still says collection data, excluding images, is CC0. — [Cooper Hewitt open source page](https://www.cooperhewitt.org/open-source-at-cooper-hewitt/). No shutdown notice was found. Use the existing Smithsonian connection instead.
- **Yale Center for British Art** (US): open-access images can be downloaded and used without restriction. — [YCBA using images](https://britishart.yale.edu/using-images). Yale's cross-collection LUX API returned an empty 202 response: UNVERIFIED. The Yale University Art Gallery page was blocked: UNVERIFIED.
- **Walters** (US): the API's GitHub repository is still up, but the site showed a bot check. — [Walters API repository](https://github.com/WaltersArtMuseum/api-thewalters-org). UNVERIFIED.
- **Nationalmuseum** (Sweden): its page points to free images on Wikimedia Commons; a guessed API address failed. — [Nationalmuseum images](https://www.nationalmuseum.se/en/explore-art-and-design/images). Reach it through the existing Commons connection.
- **Europeana** (EU): API confirmed to need a key; the `reusability=open` parameter was sent but could not be tested. — [live 401](https://api.europeana.eu/record/v2/search.json?query=toaster&reusability=open&rows=1)

### Inferences
- One shared "museum" adapter could cover Met, CMA, AIC and SMK: each takes a keyword, a public-domain flag and an image flag, and returns JSON.
- A script should store both the flag value and the rights URL per item, because several museums mix open and closed works in one API.
- For toasters, lamps, jugs and other ordinary objects, the Met, Cleveland and NGA's CSV descriptions look most useful. SMK and Rijksmuseum need Danish and Dutch search words.
- A CC0 photograph of a branded product does not clear the brand. Museum terms above separately reserve museum logos.

### Gaps
- Finna (Finland), Museums Victoria, Auckland Museum, Walters and nga.gov returned bot checks. Their terms and APIs are UNVERIFIED here.
- Published rate limits were not found for CMA, SMK, Rijksmuseum, Getty or Mia.
- The Met's and SMK's image terms were not read on their own pages.

## Which map sources are open and scriptable, and what credit does each need?

### Takeaway
USGS historical topographic maps have the best scriptable API and are public domain. Library of Congress Sanborn maps, NOAA historical charts and Natural Earth also clear commercial use. David Rumsey's page contradicts itself on commercial use, and National Library of Scotland counts ad-supported use as commercial.

### Cited Findings

- **USGS historical topographic maps** | US | upgrade the existing guided topoView source to automatic
  - API: `https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Historical Topographic Maps&bbox=...`. Live and keyless: 38 maps for a box around Muskegon, each with a title, date, GeoPDF download and JPG preview. — [live query](https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Historical%20Topographic%20Maps&bbox=-86.4,43.1,-86.1,43.3&max=1)
  - Rights: free and public domain, no restrictions. Requested credit: "Map services and data available from U.S. Geological Survey, National Geospatial Program." — [USGS FAQ](https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map). Verdict: Use.
- **Sanborn fire insurance maps (Library of Congress)** | US | 1,975 results for Michigan
  - Use the existing loc.gov connection with `/collections/sanborn-maps/?fa=location:michigan&fo=json`. — [live query](https://www.loc.gov/collections/sanborn-maps/?fa=location:michigan&fo=json&c=1&at=pagination)
  - Gotcha: many records are not digitized (a 1969 Muskegon volume shows `digitized: false`). Adding `fa=online-format:image` cut Muskegon to 9 usable results, dated 1911 and 1950 in the sample. — [live query](https://www.loc.gov/collections/sanborn-maps/?q=muskegon&fa=online-format:image&fo=json&c=2&at=results,pagination)
  - The rights page was blocked: UNVERIFIED. Verdict: Check first, reading each item's rights text, with extra care for later volumes such as 1950.
- **NOAA Historical Map & Chart Collection** | US coasts and Great Lakes | nautical charts, sketches, Civil War maps
  - Rights: free to download and usable "for commercial or educational purposes"; the credit "NOAA's Historical Map & Chart Collection" is encouraged. — [NOAA historical charts, about](https://historicalcharts.noaa.gov/about.php). Coast Survey data is CC0. — [Coast Survey data licensing](https://nauticalcharts.noaa.gov/data/data-licensing.html)
  - Connect: web search by place or map point; no API found. Verdict: Use, guided.
- **Natural Earth** | world | vector and raster base maps for animated maps
  - Public domain, including commercial use, no credit needed. Bulk download. — [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/). Verdict: Use. Modern borders, so not for historical ones.
- **OpenHistoricalMap** | world | historical borders, streets, railways with dates
  - Mostly CC0, with some elements marked CC BY or CC BY-SA in `license=*` tags. Credit appreciated. — [OHM copyright](https://www.openhistoricalmap.org/copyright). The Overpass API is live and states CC0. — [live query](https://overpass-api.openhistoricalmap.org/api/interpreter?data=[out:json];node(1);out;). Verdict: Use for CC0 elements. Coverage is volunteer-made, so check facts elsewhere.
- **OpenStreetMap** | world | current map data
  - ODbL: credit "OpenStreetMap" and make clear the data is under the ODbL. — [OSM copyright](https://www.openstreetmap.org/copyright). Bulk downloading its tiles is not allowed, and a clear User-Agent is required. — [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/). The Overpass data API was live. Verdict: Check first; credit on screen.
- **Allmaps** | world | open-source tool that places scanned IIIF maps on a modern map
  - `https://annotations.allmaps.org/maps?limit=1` is live and keyless, and returns the source image address. — [live query](https://annotations.allmaps.org/maps?limit=1); [Allmaps](https://allmaps.org/). Verdict: a tool, not a license. Rights come from the library that owns the scan.
- **David Rumsey Map Collection** | US-based, world maps | 153,608 maps and images
  - Conflict on one page: the text allows use without charge "in any publication... by any for profit or non profit publisher", yet the license link on the same page is CC BY-NC-SA 3.0. It also warns that maps published after 1929 may be in copyright. Credit: "David Rumsey Map Collection, David Rumsey Map Center, Stanford University Libraries". — [Rumsey permissions](https://www.davidrumsey.com/about/copyright-and-permissions)
  - robots.txt disallows the search and export paths, and the viewer showed a bot check. — [robots.txt](https://www.davidrumsey.com/robots.txt). Verdict: Check first, guided only.
- **National Library of Scotland maps** | UK
  - Ad-supported publications are among its examples of commercial re-use. — [NLS copyright](https://www.nls.uk/copyright). Licenses vary by layer, some CC BY and some CC BY-NC-SA, and commercial use often carries a fee. — [NLS licensing fees, read as a search summary](https://www.nls.uk/tools-for-research/copyright/licensing-fees/). The map site showed a bot check. Verdict: Skip unless the layer says CC BY.
- **USGS EROS aerial photos** | US | over 6.5 million frames from 1937 on
  - Medium and high resolution scans can be downloaded. — [USGS aerial single frames](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-aerial-photo-single-frames). Public domain; credit "courtesy of the U.S. Geological Survey". — [EROS citation](https://www.usgs.gov/centers/eros/data-citation). An [M2M API](https://m2m.cr.usgs.gov/) exists, and is thought to need a free account. Verdict: Use.
- **Michigan aerials**
  - Michigan State's archive (1930s to early 2000s) charges non-MSU users $30 an image, and MSU downloads cannot be shared. — [MSU RS&GIS, read as a search summary](https://rsgis.msu.edu/imagery-archive/information). Verdict: Skip.
  - Wayne State hosts the DTE aerial collection for the Detroit area. — [DTE aerials](https://digital.library.wayne.edu/dte_aerial). It did not load: rights UNVERIFIED.

### Inferences
- USGS maps from different years with the same bounding box make an easy "how this town grew" sequence, all public domain.
- To animate a map: a public-domain scan from USGS or LOC, placed with Allmaps, over Natural Earth outlines, avoids both NC and share-alike terms.
- A written yes from the Rumsey collection would settle its conflict.

### Gaps
- OldMapsOnline showed a bot check: UNVERIFIED. As a search portal, its rights would come from each holding library.
- The LOC Sanborn rights page, the NLS layer list and the Wayne State terms were not read.

## How can patents and trademarks be reached by API, and are the drawings free to show?

### Takeaway
US patent text and drawings are typically free of copyright, so they can be shown. The USPTO's Open Data Portal now requires a USPTO.gov account and its API needs a key, so keep Google Patents as the guided route for drawings. Trademark images are different: showing one is subject to the mark owner's policy.

### Cited Findings
- **US patent drawings:** the USPTO says the text and drawings of a patent are "typically not subject to copyright restrictions", with limited exceptions under 37 CFR 1.71(d) and (e) and 1.84(s), where an owner may include a copyright or mask work notice. — [USPTO terms](https://www.uspto.gov/terms-use-uspto-websites). Verdict: Use, after looking for a copyright notice in the patent.
- **Trademark images:** the USPTO says anyone using a trademark from its records must follow the mark owner's licensing policies. — [USPTO terms](https://www.uspto.gov/terms-use-uspto-websites). Verdict: Check first.
- **USPTO Open Data Portal:** registration with a USPTO.gov account has been required since 2026-06-18. — [USPTO notice, May 1, 2026](https://www.uspto.gov/about-us/news-updates/uspto-open-data-portal-require-registration-access-beginning-june-18-2026). The search API returned 401 without a key. — [live 401](https://api.uspto.gov/api/v1/patent/applications/search?q=toaster&limit=1). The old developer.uspto.gov address now redirects to data.uspto.gov.
- **Trademark status API (TSDR):** 60 requests per key per minute; an older guide gives 4 a minute for PDF and ZIP files. — [TSDR key guide, read as a search summary](https://developer.uspto.gov/files/tsdr-api-key-manager-user-guide). Key needed.
- **Patent Public Search:** the web tool loads without a sign-in. — [Patent Public Search](https://ppubs.uspto.gov/pubwebapp/)
- **Google Patents data on BigQuery:** CC BY 4.0, credited to IFI CLAIMS Patent Services and Google, with the first 1 TB a month of queries free. — [Google Cloud public datasets, read as a search summary](https://docs.cloud.google.com/bigquery/public-data); [Google's repository](https://github.com/google/patents-public-data). It appears to be text and metadata, not drawings. Needs a Google Cloud account. Verdict: Research only, for finding patent numbers.
- **Espacenet, through the EPO's Open Patent Services (OPS):** free up to 4 GB a week after registration; the paid tier is EUR 2,800 a year. — [EPO OPS](https://www.epo.org/en/searching-for-patents/data/web-services/ops). No royalties are due to the EPO on products that include OPS data. — [OPS terms, 4.7](https://www.epo.org/en/service-support/ordering/ops-terms-and-conditions). Automated searching of Espacenet itself is not the route; the EPO points to OPS. Verdict: Check first; the terms read do not say who owns the drawings.
- **Canadian Patents Database:** not meant for bulk downloads. — [CIPO disclaimer, read as a search summary](https://brevets-patents.ic.gc.ca/opic-cipo/cpd/eng/disclaimer.html). CIPO's IP data terms are reported to allow commercial use, but that page returned 404. The site itself returned 429. Verdict: Check first, guided.

### Inferences
- Best working route today: find the number by keyword on Google Patents by hand, then show the drawing with "Source: U.S. Patent No. ..." on screen. This matches the project's label rule.
- If the user registers for the Open Data Portal, patent search could become automatic. That is the user's step.
- Showing a historic logo while telling the brand's own story is a different act from using it as the channel's branding, but this is not legal advice. Avoid logos in thumbnails and channel art.
- Design patents show product shapes and are worth searching for toys, bottles and appliances.

### Gaps
- Current rate limits for the Open Data Portal were not found, and its help pages load only with JavaScript.
- Whether European and Canadian patent drawings can be shown commercially was not confirmed.
- Google Patents' terms on automated access were not found, so keep it guided.

## What unusual sources fit everyday-object history?

### Takeaway
The strongest finds are on the Internet Archive, which the skill already reaches for film: 93,323 seed and nursery catalogs, 17,355 building trade catalogs and 26,953 Newberry postcards, each with rights text that a script can read. Digital Commonwealth adds a keyless API with a true "no restrictions" filter.

### Cited Findings

**Catalogs, ads, postcards and cookbooks**

- **USDA seed and nursery catalogs** | mostly US | 93,323 items, 192 with "Michigan" in the title
  - Connect: Internet Archive search, `collection:usda-nurseryandseedcatalog`, keyless JSON. — [live query](https://archive.org/advancedsearch.php?q=collection:usda-nurseryandseedcatalog&fl[]=identifier&fl[]=rights&rows=1&output=json)
  - Rights: 93,268 items have a `rights` field; samples read "The contributing institution believes that this item is not in copyright." 46,088 also have `possible-copyright-status`, with samples reading "Public domain. The BHL considers that this work is no longer under copyright protection." — [sample 1935 catalog](https://archive.org/details/diamondjubilee751935grif); [sample 1936 list](https://archive.org/details/CAT31289246)
  - The National Agricultural Library says most of its website is public domain, and asks for a credit line. — [NAL policies](https://www.nal.usda.gov/web-policies-and-important-links). Verdict: Use, saving the rights text. Take more care with later items (one sample is from 1960).
- **Building Technology Heritage Library** | US, Canada, some Europe | 17,355 trade catalogs, house plans and building guides
  - Connect: `collection:buildingtechnologyheritagelibrary AND licenseurl:*publicdomain*` gives 12,515 marked public domain. — [live query](https://archive.org/advancedsearch.php?q=collection:buildingtechnologyheritagelibrary&rows=0&output=json)
  - The host group describes it as documents in the public domain. — [APT](https://apti.org/building-technology-heritage-library)
  - Gotcha: some items carry CC BY-ND even though they are marked "pre-1923 document", and 5,577 of the public-domain items are dated 1931 to 1964. — [sample ND item](https://archive.org/details/ConcreteThroughTheAgesLookingBackwardTwentyCenturiesOnConcrete). Verdict: Use for older items marked public domain; Check first for 1931 and later.
- **Newberry Library postcards** | US | 26,953 postcards, 292 matching "michigan"
  - Connect: `collection:newberrypostcards` on the Internet Archive.
  - Rights: the item text says the Newberry makes its collections available "for any lawful purpose, commercial or non-commercial" without fees, subject to its terms page. — [sample postcard](https://archive.org/details/g4502). Verdict: Check first, because that settles the library's side but not whether each card is still in copyright.
- **Digital Commonwealth** | Massachusetts | 30,871 "postcard" and 4,613 "advertising trade cards" results with no restrictions
  - Connect: keyless `https://www.digitalcommonwealth.org/search.json`, filter `f[reuse_allowed_ssi][]=no restrictions`. Records give `rights_ss`, `license_ss` and an IIIF manifest. — [live query](https://www.digitalcommonwealth.org/search.json?q=advertising+trade+cards&f%5Breuse_allowed_ssi%5D%5B%5D=no+restrictions&per_page=1). The site says users must work out restrictions themselves. — [terms](https://www.digitalcommonwealth.org/copyright). Verdict: Use.
- **Smithsonian trade literature** | US | nearly 500,000 catalogs from about 40,000 companies
  - Only parts are online, including seed catalogs, scientific instruments and sewing machines. — [Smithsonian Libraries](https://library.si.edu/trade-literature). Verdict: Check first, guided. Good for learning that a company's catalog exists.
- **Winterthur trade cards and labels, about 1734 to 1932** | US | reported as released under CC0. — [Winterthur](https://digitalcollections.winterthur.org/collections/advertising-ephemera/trade-cards-and-labels-collection-ca.-1734-ca.-1932). The CC0 wording came from a search summary and was not in the page text fetched: UNVERIFIED. Verdict: Check first, guided.
- **Los Angeles Public Library fruit crate labels** | US | found by search only; rights UNVERIFIED. Guided.
- **Feeding America cookbooks (Michigan State)** | US | 76 historic cookbooks, with page scans and text
  - Item pages show "No Copyright". — [Feeding America, read as a search summary](https://d.lib.msu.edu/fa/root). The [dataset readme](https://listings.lib.msu.edu/feedingamericadata/readme.txt) asks for a citation and gives no license. MSU's site blocked automated reading. Verdict: Use for book pages marked No Copyright, guided; Check first for its photos of kitchen objects.
- **Duke Ad*Access** | US and Canada | vintage ads
  - Most are still in copyright; use is for research, teaching and private study, and commercial use needs the owner's permission. — [About Ad*Access, read as a search summary](https://repository.duke.edu/dc/adaccess/about). Verdict: Research only.
- **Duke AdViews TV commercials** (Internet Archive, 9,028 items): none has a rights or license field. — [live query](https://archive.org/advancedsearch.php?q=collection:adviews&rows=0&output=json). Verdict: Skip.
- **Internet Archive "catalogs"** | world | 87,439 items, 27,571 marked public domain by uploaders. — [live query](https://archive.org/advancedsearch.php?q=collection:catalogs&rows=0&output=json). One sample is a 1950 Mercedes brochure, so uploader labels cannot be trusted alone. Verdict: Check first.
- **World's fairs:** 394 texts from 1850 to 1930 have "world's fair" in the title on the Internet Archive. — [live query](https://archive.org/advancedsearch.php?q=title:%22world%27s+fair%22+AND+mediatype:texts+AND+date:%5B1850-01-01+TO+1930-12-31%5D&rows=0&output=json). Verdict: Check first, by date.
- **Matchbooks:** 58 images tagged "matchbook" on the Internet Archive. Thin, and brand marks are the whole picture. Verdict: Check first.

**Data for charts**

- **Our World in Data** | world | charts it made are CC BY; third-party data keeps its own license. — [OWID FAQ](https://ourworldindata.org/faqs). Add `.csv` or `.metadata.json` to a chart address; both were live and keyless. — [live metadata](https://ourworldindata.org/grapher/life-expectancy.metadata.json). Verdict: Check first; credit OWID and the source.
- **World Bank data** | world | default CC BY 4.0, commercial use allowed. — [World Bank licenses](https://datacatalog.worldbank.org/public-licenses). Keyless API, live. — [API access](https://datahelpdesk.worldbank.org/knowledgebase/articles/889392). Other World Bank website material is non-commercial only, so stay with the datasets. Verdict: Check first; credit.
- **USDA Quick Stats** | US | farm statistics; free key by email, up to 50,000 records a call. — [NASS API](https://quickstats.nass.usda.gov/api). Verdict: Use for figures.

**3D models**

- **Smithsonian 3D** | US | the file API is keyless and live (47 files for "chair", GLB format). — [live query](https://3d-api.si.edu/api/v1.0/content/file/search?q=chair&rows=1). The result has no rights field, and 3d.si.edu was down that day. Verdict: Check first, reading each model's usage terms.
- **Sketchfab** | world | search is keyless: `type=models&downloadable=true&license=cc0`. The slugs `by`, `by-sa`, `by-nc`, `by-nd` and `ed` (editorial) also exist, so only `cc0` and `by` should be let through. — [live query](https://api.sketchfab.com/v3/search?type=models&q=chair&downloadable=true&license=cc0&count=1); [license list](https://api.sketchfab.com/v3/licenses). "toaster" gave 0 CC0 results. Downloading is thought to need a free account. Verdict: Use for CC0, with a check that the uploader made the model.
- **Poly Haven** | world | CC0 models, textures and lighting; commercial use, no credit. — [Poly Haven license](https://polyhaven.com/license). Keyless API, live. — [asset list](https://api.polyhaven.com/assets?t=models). Verdict: Use. Modern models, so label them as illustrations and never as artifacts.
- **NIH 3D** | US | anyone can download; users upload models, so licenses vary. — [NIH 3D terms](https://3d.nih.gov/terms). Verdict: Check first.

**Science, space, nature and live views**

- **CDC Public Health Image Library** | US | microscope and health history images, mostly public domain, with a "Public Domain" search filter and a copyright line per image. — [PHIL FAQ](https://phil.cdc.gov/faq.aspx). No API found. Verdict: Use for public-domain images, guided.
- **ESA/Hubble** | Europe | CC BY 4.0, with the credit shown clearly and unaltered. — [ESA/Hubble copyright](https://esahubble.org/copyright/). Verdict: Check first. ESA's main image policy page returned 404: UNVERIFIED.
- **NASA** (already connected): a wording update. The brand page now says the insignia, identifiers "and imagery are not in the public domain", while also saying content is generally not subject to US copyright and that commercial use must not imply endorsement. — [NASA images and media](https://www.nasa.gov/nasa-brand-center/images-and-media/). Save the rights text as "not subject to copyright, credit NASA" and avoid logos.
- **GBIF** | world | 41,777,871 records with CC0-licensed data and still images. — [live query](https://api.gbif.org/v1/occurrence/search?mediaType=StillImage&license=CC0_1_0&limit=0). Caution: that filter is on the record; the photo can have its own license. Verdict: Check first.
- **iNaturalist** | world | `photo_license=cc0` filter is live and keyless (11,823 monarch butterfly records). — [live query](https://api.inaturalist.org/v1/observations?photo_license=cc0&taxon_name=Danaus%20plexippus&per_page=1&only_id=true). Developer terms were blocked: UNVERIFIED. Verdict: Use for CC0 photos; good for the plants and animals behind products.
- **National Weather Service** | US | public domain unless noted; do not claim it or imply endorsement. — [NWS disclaimer](https://www.weather.gov/disclaimer). Verdict: Use.
- **NOAA Great Lakes webcams** | Muskegon, South Haven, Chicago, Thunder Bay Island and others | latest still images; some cameras were down. — [NOAA GLERL](https://www.glerl.noaa.gov/metdata/). Verdict: Check first; no rights text was found. Label as today's view.
- **Mapillary** | world | street-level photos are CC BY-SA, but the service's commercial terms list only certain purposes, such as product and map development and client services. — [Mapillary terms, section 12](https://www.mapillary.com/terms). Verdict: Skip; video use is not clearly covered.

### Inferences

**Which to connect first**
1. **Internet Archive collection adapter** (seed catalogs, building catalogs, Newberry postcards). About 137,000 items of exactly this channel's material, one keyless API the project already knows, and readable rights text. It needs a date check and an ND block.
2. **Met, Cleveland, Art Institute of Chicago and SMK as one museum adapter.** Clear CC0 or public-domain flags and four similar APIs. Use the Met's v1.1 search from the start.
3. **USGS historical maps through the TNM API.** Turns a guided source into an automatic one, with no rights work.
4. **Digital Commonwealth.** The cleanest reuse filter found, with IIIF images. New England only.
5. **Wellcome Collection**, for ads, food and health, with a license filter in the query.

Next: NGA's CSV, Rijksmuseum, Sketchfab CC0 and Poly Haven. NYPL is worth a free sign-up by the user.

**Shared rules for a script**
- Accept only an allow-list of values: CC0, Public Domain Mark, "no restrictions", `isPublicDomain: true`. Hold everything else for review.
- Save the rights text word for word, plus the date, as the project rules ask.
- Uploader labels on the Internet Archive are claims, not proof. Weigh library collections above personal uploads.
- Packaging, ads and catalogs often show live trademarks. A public-domain page does not free the brand, so use them as evidence in the story and keep them out of thumbnails and branding.

### Gaps
- Biodiversity Heritage Library, Duke, Hagley and MorphoSource showed bot checks. BHL's seed catalogs are covered by the Internet Archive route.
- The USDA pomological watercolors page returned 404, so its current address and terms are UNVERIFIED.
- Local historical society sites, telescope archives beyond ESA/Hubble, and Flickr-style geotagged photos were not surveyed.
- The Newberry's full terms page was not opened, and the Internet Archive's own terms page did not render.
- Smithsonian Open Access returned 403 without a key; it is already connected, so it was not tested further.
