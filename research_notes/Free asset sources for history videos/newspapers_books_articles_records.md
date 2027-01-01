# Free text sources: newspapers, books, articles, records and reference data

Checked 2026-12-30. "Live" means a small read-only request was answered that day; no keys were used except the public `DEMO_KEY` that api.data.gov services accept. "UNVERIFIED" means the official page or API could not be opened, so the point rests on a search summary or is unknown. Commercial use is assumed throughout.

**On-screen test used here.** The underlying page must be public domain in the US, and the host's terms must not forbid commercial use of the scan. Quoting or paraphrasing facts from a "Research only" source is fine; showing its page is not.

**Connect first (ranked)**
1. **Internet Archive texts**: keyless search over books, magazines, trade catalogs and copyright records, with date and rights fields.
2. **Copyright-check trio** (Penn periodical renewals, NYPL renewal files, Copyright Office search): no key was needed. They help show whether a US work from the renewal era (published before 1964) was renewed, which unlocks many mid-century magazines, books and catalogs.
3. **GovInfo**: free key, federal documents, 185,654 Congressional Serial Set packages.
4. **DigitalNZ for Papers Past**: keyless newspaper search with a working "Use commercially" filter. Read the API-terms warning below first.
5. **National Library of Norway (nb.no)**: keyless, with a machine-readable public-domain class and IIIF links. Its reuse terms still need to be read by hand.

For facts rather than pictures, add Wikidata/Wikipedia, Caselaw Access Project and Crossref early: all answered without a key.

## Which free newspaper archives exist beyond Chronicling America? Which have APIs, and which claim rights over the scans?

### Takeaway
Only a few newspaper archives combine a working API with a rights filter: DigitalNZ/Papers Past and Norway are the best found. Many others are free to read but blocked our script (Cloudflare or similar), restrict commercial use of scans, or charge for it. Treat those as guided, research-only sources until their terms are read in a browser.

### Cited Findings

**Could be shown on screen, item by item**

| Source | Holds | Rights and verdict | Connection | Gotchas |
|---|---|---|---|---|
| **Papers Past via DigitalNZ** (New Zealand) | Newspapers; "yo-yo" gave 85,842 Papers Past hits, 71,592 of them tagged "Use commercially" ([live](https://api.digitalnz.org/records.json?text=yo-yo&per_page=1&and%5Bprimary_collection%5D=Papers+Past&and%5Busage%5D=Use+commercially)) | **Check first.** A 1904 item read "No known copyright restrictions"; a 1933 item was CC BY-NC-SA and fails ([live](https://api.digitalnz.org/records.json?text=yo-yo&per_page=2&and%5Bprimary_collection%5D=Papers+Past)) | REST JSON, keyless. Filter: `and[usage]=Use commercially` | 10,000 calls a day per key; keyless users share one 10,000-call pool. Only "a selection" of metadata is cleared for commercial use, and that route needs a key ([terms](https://digitalnz.org/about/terms-of-use/developer-api-terms-of-use)). Papers Past itself served a bot check to our script |
| **National Library of Norway** (nb.no) | 469,971 newspaper issues, 60,431 books and 44,803 periodical items classed public domain ([live](https://api.nb.no/catalog/v1/items?size=1&filter=mediatype:aviser&filter=contentClasses:publicdomain)) | **Check first.** Each record has `isPublicDomain` and `license`; some open-to-read papers are `ccbyncnd` and fail ([live](https://api.nb.no/catalog/v1/items?q=sykkel&size=1&filter=mediatype:aviser&digitalAccessibleOnly=true)) | REST JSON, keyless, with IIIF manifest links. Filter: `filter=contentClasses:publicdomain` (case-sensitive; `license:publicdomain` returned nothing) | Reuse terms page not found (404 on the URL tried). Norwegian public domain is not automatically US public domain |
| **Luxembourg, BnL open data** | Newspaper packs from 250 MB to 257 GB, with PDF, TIFF, PNG and OCR; listed packs cover issues from 1845 to 1877 | **Use** for packs marked "Public Domain, CC0" ([BnL](https://data.bnl.lu/data/historical-newspapers/)) | Bulk zip, no search API seen | Narrow in topic and period; French/German text |
| **Delpher** (Netherlands) | Dutch newspapers, books, magazines | **Check first.** KB says newspapers older than 140 years are public domain; newer ones may be protected ([KB](https://www.kb.nl/en/research-find/datasets/delpher-newspapers)) | SRU answered without a key ([live](https://jsru.kb.nl/sru/sru?operation=searchRetrieve&version=1.2&x-collection=DDD_artikel&query=fiets&maximumRecords=1)); OAI-PMH also exists | KB asks people to contact it for API access and marks the APIs "Not open", so ask before scripting. An open pre-1880 bulk set is linked from the KB page |
| **German Newspaper Portal** (DDB) | 43,174,805 page records; 1,432,366 match "Fahrrad" ([live](https://api.deutsche-digitale-bibliothek.de/2/search/index/newspaper-issues/select?q=plainpagefulltext:Fahrrad&rows=1)) | **Check first**, per issue. Page records returned no rights field, so rights must be looked up separately | Solr-style JSON, full text in the reply. Use `q=plainpagefulltext:word`; a bare `q=word` found nothing | Item lookup without a key was refused. Search answered keyless, but a search summary of DDB's pages says a key is required. FAQ and API terms pages: UNVERIFIED (403/404) |
| **Hemeroteca Digital** (Spain, BNE) | Spanish press | **Check first.** The government data catalog says BNE's public-domain works may be reused freely under CC BY ([datos.gob.es](https://datos.gob.es/es/catalogo/ea0019768-biblioteca-digital-documentos-en-dominio-publico1)) | Metadata files with links to objects and OCR; the site and SPARQL endpoint blocked our script (403) | BNE's own legal notice: UNVERIFIED. A Culture Ministry resolution of 2026-11-12 ([BOE-A-2026-24181](https://www.boe.es/boe/dias/2026/11/18/pdfs/BOE-A-2026-24181.pdf)) came up in the search but could not be read; its relevance is unknown |

**Research only for now (scan claims, commercial limits or unread terms)**

| Source | What was found | Verdict |
|---|---|---|
| **Gallica / BnF** (France) | BnF requires authorization and a fee for commercial use of its reproductions, "du domaine public ou non", and names audiovisual production ([BnF](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction)). The SRU API returned 403 to our script | **Research only.** Clearest scan claim found |
| **Trove** (Australia) | API v3 needs a key ([live 401](https://api.trove.nla.gov.au/v3/result?q=snowboard&category=newspaper&encoding=json)). The API terms are titled non-commercial and cover metadata only, not images ([terms](https://trove.nla.gov.au/about/create-something/using-api/trove-api-terms-use)) | **Research only** through the API. Old pages may be public domain, but the Trove copyright page returned 403 |
| **ANNO** (Austria) | Homepage states 28 million pages and more than 1,600 titles ([ANNO](https://anno.onb.ac.at/)). ÖNB points to a separate reuse page ([FAQ](https://onb.ac.at/en/digital-offers/faq-oenb-digital)), which was not opened | **Check first**, guided. API UNVERIFIED |
| **Hemeroteca Nacional Digital de México** | Page metadata allows reproduction only for non-profit purposes without written permission ([HNDM](https://hndm.iib.unam.mx/)) | **Research only** |
| **Welsh Newspapers, eNewspaperArchives.ch, California (CDNC), Illinois (IDNC), NYS Historic Newspapers** | All five returned a browser challenge (403) to a plain script request | Guided. Terms UNVERIFIED; **Research only** until read |
| **British Newspaper Archive, free-to-view pages** (UK) | British Library announcement of free pages found in search, not opened ([BL](https://www.bl.uk/stories/blogs/posts/free-to-view-online-newspapers)); a search summary says free sign-up is needed | Guided, **Research only**; terms UNVERIFIED |
| **Google News Archive** | Page still loads ([live](https://news.google.com/newspapers)) | Web only, **Research only**; no terms or API checked |
| **Fultonhistory** | No answer from our connection | UNVERIFIED |
| **Hemeroteca Digital Brasileira** (Brazil) | Site answered ([live](https://memoria.bn.gov.br/)); its guide was found in search but not opened | Guided, **Research only** until read |
| **timarit.is** (Iceland), **NewspaperSG** (Singapore), **BAnQ** (Quebec), **Finna** (Finland) | Each returned a bot check or an empty reply | Guided; terms UNVERIFIED |
| **Mediestream** (Denmark), **Digi** (Finland), **Impresso** (Switzerland/Luxembourg) | Pages loaded ([Mediestream](https://www2.statsbiblioteket.dk/mediestream/avis), [Digi](https://digi.kansalliskirjasto.fi/search?query=polkupy%C3%B6r%C3%A4&formats=NEWSPAPER), [Impresso](https://impresso-project.ch/app/)); Digi's page metadata says all rights reserved | **Research only** until terms are read |
| **Europeana** (Europe) | API needs a key ([live 401](https://api.europeana.eu/record/v2/search.json?query=bicycle&rows=1)); terms page returned 403 | **Check first**; free-key terms UNVERIFIED |

**Existing source:** Chronicling America answers through loc.gov JSON, with 867,381 page results for `yo-yo` ([live](https://www.loc.gov/collections/chronicling-america/?q=yo-yo&fo=json&c=1&at=pagination)). An earlier request with a 25-second limit timed out, so allow a longer timeout and retries.

### Inferences
- A foreign newspaper can be out of copyright at home and still protected in the US. Safest rule: show a foreign page only when it is old enough for US public domain too.
- BHL states the US rule as published 95 years before the current year ([BHL](https://about.biodiversitylibrary.org/help/copyright-and-reuse/)). On that basis works published in 1931 should clear on 2027-01-01. Calculate the cutoff from the date rather than hardcoding it.
- Sites that challenge scripts should stay guided. Working around the challenge is not an option.

### Gaps
- Commercial-reuse terms were not confirmed for ANNO, CDNC, IDNC, NYS, Welsh, Swiss, Singapore, Brazil or Iceland. Each needs a browser visit.
- Papers Past's own copyright page could not be read, so the DigitalNZ rights fields are the only evidence here.
- Archives in India, China, Korea, Africa and most of Latin America were not checked. Japan's NDL Search API returned 503; its help page says for-profit use can require an application ([NDL](https://ndlsearch.ndl.go.jp/en/help/api)).

## Which book and magazine sources have APIs?

### Takeaway
Internet Archive is the strongest: keyless and broad. Open Library and HathiTrust answer keyless lookups, Google Books and BHL need keys, and Project Gutenberg wants scripts to use its catalog files, not its website.

### Cited Findings

| Source | Holds | Rights and verdict | Connection | Gotchas |
|---|---|---|---|---|
| **Internet Archive texts** | 1,543,304 texts carry `NOT_IN_COPYRIGHT` ([live](https://archive.org/advancedsearch.php?q=mediatype%3Atexts+AND+possible-copyright-status%3ANOT_IN_COPYRIGHT&fl%5B%5D=identifier&rows=1&output=json)) | **Use** when the date and rights fields support it; otherwise **Check first** | Search JSON and `archive.org/metadata/{id}`, keyless. Fields: `possible-copyright-status`, `licenseurl`, `year`, `date` | Many items have no rights field. The site's terms page needs JavaScript and was not read |
| **IA trade catalogs** | 1,679 texts with subject "trade catalogs", 1,358 dated 1850-1930 ([live](https://archive.org/advancedsearch.php?q=subject%3A%22trade+catalogs%22+AND+date%3A%5B1850-01-01+TO+1930-12-31%5D&fl%5B%5D=identifier,date&rows=1&output=json)) | **Use** for US catalogs past the cutoff; later ones **Check first** | Same API, `subject:"trade catalogs"` | Very good fit for everyday objects |
| **IA Building Technology Heritage Library** | 17,355 catalogs and building documents ([live](https://archive.org/advancedsearch.php?q=collection%3Abuildingtechnologyheritagelibrary&fl%5B%5D=identifier,title,rights,licenseurl&rows=1&output=json)) | **Check first** | `collection:buildingtechnologyheritagelibrary` | A 1947 desk catalog had no rights field ([record](https://archive.org/metadata/metaldeskstables00gene/metadata)) |
| **IA Popular Science** | 1,186 items, first result from 1872 ([live](https://archive.org/advancedsearch.php?q=collection%3Apub_popular-science&fl%5B%5D=identifier,title,rights&rows=1&output=json)) | **Use** for old enough US issues; later ones need a renewal check | `collection:pub_popular-science` | No rights field returned |
| **Open Library** | Book records with links to IA scans ([live](https://openlibrary.org/search.json?q=toboggan&limit=1)) | Finding aid; judge the IA scan | Keyless JSON. `ebook_access: public` marks open books | 1 request a second, or 3 with a User-Agent and contact email. Not for high-traffic commercial services ([docs](https://openlibrary.org/developers/api)) |
| **HathiTrust** (guided today) | Rights code per volume | **Check first.** `usRightsString` and `rightsCode` are machine-readable | Keyless lookup by OCLC number, not a keyword search ([live](https://catalog.hathitrust.org/api/volumes/brief/oclc/424023.json)) | A search summary of HathiTrust pages says Google-digitized page images are for non-commercial use, while transcribed text is unrestricted. The [policy](https://hathitrust.org/access_use) returned 403, so UNVERIFIED. Prefer an IA copy |
| **Google Books** | Full-view filter `filter=full` | **Research only** as an API source; judge scans separately | API key needed for public data ([docs](https://developers.google.com/books/docs/v1/using)); keyless call returned 429 | You may not charge users of the app without permission ([terms](https://developers.google.com/books/terms)) |
| **Project Gutenberg** | Ebook texts | **Use** in the US. Most are US public domain, and commercial use is allowed; US only ([permissions](https://www.gutenberg.org/policy/permission.html)) | Download the catalog file (`pg_catalog.csv` answered); catalog data is public domain ([robot policy](https://www.gutenberg.org/policy/robot_access.html)) | Automated use of the website gets the IP blocked. Don't script its search pages |
| **Standard Ebooks** | Cleaned-up classics | **Use.** Its own work is dedicated to the public domain ([about](https://standardebooks.org/about)) | New-release RSS/Atom is open; the full OPDS feed is a Patrons Circle benefit ([feeds](https://standardebooks.org/feeds)) | Text, not period page scans. The full feed counts as paid |
| **Wikisource** | Transcribed texts; "toboggan" found 341 pages ([live](https://en.wikisource.org/w/api.php?action=query&list=search&srsearch=toboggan&format=json&srlimit=1)) | **Check first**, per page | MediaWiki API, keyless | Per-work license tags not tested |
| **Biodiversity Heritage Library** | Natural history books and journals | **Use** when status is "Public domain" / `NOT_IN_COPYRIGHT`; skip CC BY-NC-SA works. Metadata is CC0 ([BHL](https://about.biodiversitylibrary.org/help/copyright-and-reuse/)) | API v3 ([docs](https://www.biodiversitylibrary.org/docs/api3.html), not opened); keyless call returned 401. Free key by form, per a search summary | Good for fish, plants, animals and Great Lakes nature topics |

### Inferences
- For magazines, search IA first, then run the renewal check in the records section before showing a later issue.
- A missing rights field on IA should route to "Check first", never "Use".

### Gaps
- Gutendex (an unofficial Gutenberg API) timed out once and then returned only a redirect; not confirmed working.
- Internet Archive's terms and rate limits were not read.
- No single "trade magazine" collection was found on IA: the guessed name `tradejournals` returned zero items. Search by title instead.

## Which scholarly sources are free and scriptable?

### Takeaway
Crossref and DOAJ are the simplest keyless choices. OpenAlex is the broadest but now runs on a daily budget. These mostly find articles to read: treat papers as research only unless the paper itself carries a license that allows commercial use.

### Cited Findings

| Source | Status on 2026-12-30 | Limits and terms | Verdict |
|---|---|---|---|
| **Crossref** | Live, keyless ([call](https://api.crossref.org/works?query=snowboard+history&rows=1)) | Searches: 1 a second public, 3 a second with a contact email ([docs](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/)) | Research only |
| **OpenAlex** | Live; 8,115 works for "snowboard history" ([call](https://api.openalex.org/works?search=snowboard%20history&per-page=1)) | Keyless calls share a $0.10 daily budget per network; a free key gives $1 a day. That search cost $0.001. Data is CC0 with no commercial limit ([auth](https://help.openalex.org/api/authentication/), [pricing](https://help.openalex.org/access/pricing/)) | Research only; metadata reusable |
| **DOAJ** | Live, keyless ([call](https://doaj.org/api/search/articles/snowboard%20history?pageSize=1)) | API, OAI-PMH and full dump listed in its [terms](https://doaj.org/terms/) | Research only; check each article's license |
| **CORE** | Live, keyless; 2,061 hits for "snowboard" ([call](https://api.core.ac.uk/v3/search/works?q=snowboard&limit=1)) | Five single requests per 10 seconds ([API page](https://core.ac.uk/services/api)). Individuals may use it free "in your own personal capacity", with acknowledgment ([terms](https://core.ac.uk/terms)) | Research only; a commercial channel may need a license |
| **Semantic Scholar** | Live, keyless, returns open PDF links and license codes ([call](https://api.semanticscholar.org/graph/v1/paper/search?query=snowboard+history&limit=1&fields=title,openAccessPdf)) | Own license agreement; rate limits must not be circumvented ([license](https://www.semanticscholar.org/product/api/license)) | Research only |
| **Unpaywall** | Live by DOI; needs an `email` parameter ([call](https://api.unpaywall.org/v2/10.1038/nature12373?email=test@example.org)) | Reply marks some fields "deprecated" | Research only; finds a free copy |
| **JSTOR Early Journal Content** | 452,031 items on Internet Archive ([live](https://archive.org/advancedsearch.php?q=collection%3Ajstor_ejc&fl%5B%5D=identifier,title,rights,licenseurl,possible-copyright-status&rows=1&output=json)) | US content over 95 years old, other over 143. JSTOR grants reuse for non-commercial purposes and bars automated downloading from its site ([terms](https://about.jstor.org/terms/)) | **Research only.** Search the IA copy (`collection:jstor_ejc`), not JSTOR |

### Inferences
- Useful chain: Crossref or OpenAlex to find a paper, then Unpaywall by DOI for a free copy.
- An old JSTOR article may be public domain in itself, but showing JSTOR's scan conflicts with its non-commercial wording. Look for the same journal volume from another scanner.

### Gaps
- Semantic Scholar's rules on commercial use were not settled from the parts read.
- Internet Archive Scholar redirected and was not tested further.

## Which record sources are free?

### Takeaway
GovInfo and the Caselaw Access Project are the best scriptable records. The renewal data is the most valuable surprise: it can help clear US magazines and books published before 1964 that were never renewed.

### Cited Findings

**Copyright status tools**
- **Penn Online Books, periodical renewals:** per-magazine pages list first renewals. For Popular Mechanics, the first renewed issue is March 1932, with no contribution renewals found; the listing is complete only through 1936. The data is CC0 with a JSON version ([Penn](https://onlinebooks.library.upenn.edu/webbin/cinfo/popularmechanics)).
- **Rule and scans:** works published before 1964, first published in the US and not renewed in time are now public domain; foreign works may be exempt from renewal. Penn links scans of the Catalog of Copyright Entries for 1891-1978 ([Penn](https://onlinebooks.library.upenn.edu/cce/)).
- **NYPL renewal files:** tab-delimited renewals for 1950-1991 on GitHub, no key ([NYPL](https://raw.githubusercontent.com/NYPL/cce-renewals/master/README.md)).
- **NYPL registrations project:** estimates about 25% of roughly 642,000 books registered in 1923-1963 were renewed ([NYPL](https://raw.githubusercontent.com/NYPL/catalog_of_copyright_entries_project/master/README.md)).
- **Copyright Office Public Records System:** covers 1898-1945 and 1978 to present; card catalog images cover 1870-1977 ([Copyright Office](https://www.copyright.gov/public-records/)). The JSON service behind it answered keyless, with 697 hits for "frisbee" ([live](https://api.publicrecords.copyright.gov/search_service_external/simple_search_dsl?page_number=1&query=frisbee&records_per_page=1)). Published API terms were not found.
- **Catalog of Copyright Entries on IA:** 669 items in `collection:copyrightrecords` ([live](https://archive.org/advancedsearch.php?q=collection%3Acopyrightrecords&fl%5B%5D=identifier,title&rows=1&output=json)).
- NYPL's search site and Stanford's renewal database returned bot checks, so use the files.

**Government and court records**

| Source | Holds | Rights and verdict | Connection | Limits and gotchas |
|---|---|---|---|---|
| **GovInfo** (US) | 185,654 Serial Set packages, 26,775 hearings, 143,174 reports, 6,071 Congressional Record issues, 340 bound volumes ([live](https://api.govinfo.gov/collections?api_key=DEMO_KEY)) | **Use** for federal works; third-party material inside stays protected ([policy](https://www.govinfo.gov/about/policies)) | REST with a free api.data.gov key. Search is a POST to `/search` with `collection:SERIALSET` | `DEMO_KEY` showed a limit of 10 requests. Official reports can hold period maps and plates |
| **Caselaw Access Project** (US) | State and federal decisions; Michigan reports from 1847 ([live](https://static.case.law/mich/1/CasesMetadata.json)) | Text **Use**: full-text and bulk limits expired March 2024 ([Harvard](https://lil.law.harvard.edu/blog/2024/03/26/transitions-for-the-caselaw-access-project)). No license named on that page | Static JSON and zips at static.case.law, keyless | No search or API any more. Find cases elsewhere, then fetch |
| **CourtListener / RECAP** (US) | Opinions and filings | Opinions generally public domain; exhibits may not be ([terms](https://wiki.free.law/c/terms/courtlistener/courtlistenercom-terms-of-service-and-policies)). **Check first** | API v4 needs a free account; keyless search returned 401 | 5 a minute, 50 an hour, 125 a day ([docs](https://wiki.free.law/c/courtlistener/help/api/rest/v4/rest-api-v47)) |
| **Congress.gov** (US) | Bills and legislative data | Not checked | Answered with `DEMO_KEY` ([live](https://api.congress.gov/v3/bill?api_key=DEMO_KEY&limit=1&format=json)) | Mostly modern; GovInfo is better for history |
| **FRASER** (St. Louis Fed) | Economic history documents | **Research only.** Commercial use needs consent; robots and scraping barred. The Bank says it doesn't own most of the documents ([terms](https://fraser.stlouisfed.org/terms-of-use)) | API needs a key | Our script got no answer. Find the same federal report on GovInfo or IA to show it |
| **Historical Statistics of the US to 1970** (Census) | Prices, population, production | **Use** as a federal work, going by the GovInfo policy above; page live ([Census](https://www.census.gov/library/publications/1975/compendia/hist_stats_colonial-1970.html)) | Download page | Rights statement on this page not read |
| **World Bank data** (worldwide) | Country statistics | **Check first**; license not read | Keyless JSON ([live](https://api.worldbank.org/v2/country/us/indicator/SP.POP.TOTL?format=json&per_page=1)) | That series has 66 yearly values, ending 2025 |
| **FRED** (US) | Economic series | Terms not read | Key required ([live 400](https://api.stlouisfed.org/fred/series?series_id=GNPCA&file_type=json)) | |
| **Old Bailey Online** (UK) | London criminal trials; full text and page image links | **Research only.** Search summary reports non-commercial terms; official page did not load | Keyless JSON ([live](https://www.dhi.ac.uk/api/data/oldbailey_record?text=toy&size=1)) | A good crime and daily-life source |
| **Historic Hansard** (UK) | Parliamentary debates | **Check first**; copyright page returned 403 | Web pages ([live](https://api.parliament.uk/historic-hansard/sittings/1950)) | |

### Inferences
- Suggested check for a US work published before 1964: confirm US first publication, search Penn, then NYPL, then the Copyright Office, and save each result with the asset. An empty search is evidence, not proof; renewals can sit under another title or owner.
- The Copyright Office service may change without notice, because no public API documentation was found.
- A 1932 or later Popular Mechanics page needs care: renewals start with March 1932.

### Gaps
- No source here proves non-renewal automatically. Photos and stories inside a magazine can have their own renewals.
- State and local court records outside CAP and CourtListener were not checked.

## How do Wikidata, Wikipedia and GDELT help find facts, dates, people and leads?

### Takeaway
Wikidata and Wikipedia are good first steps for dates, names and outside links. GDELT only points to news coverage. None of the three should be the cited source for a script fact.

### Cited Findings
- **Wikidata:** all data is CC0, with a SPARQL endpoint for narrow queries ([data access](https://www.wikidata.org/wiki/Wikidata:Data_access)). Keyless search found the Snurfer as item Q1387273, "predecessor of the snowboard" ([live](https://www.wikidata.org/w/api.php?action=wbsearchentities&search=Snurfer&language=en&format=json)).
- **Wikipedia external links:** the API lists the outside links on a page. The Snurfer article returned a Smithsonian archives link ([live](https://en.wikipedia.org/w/api.php?action=query&prop=extlinks&titles=Snurfer&format=json&ellimit=5)).
- **Wikipedia "On this day":** a keyless feed gives dated events for any day, useful for anniversaries ([live](https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/12/25)).
- **GDELT:** the DOC API refused both tries with 429 and a limit of one request every 5 seconds ([call](https://api.gdeltproject.org/api/v2/doc/doc?query=snowboard%20history&mode=artlist&maxrecords=2&format=json)). The Context API answered with a news article ([live](https://api.gdeltproject.org/api/v2/context/context?query=snowboard&format=json&maxrecords=1)). GDELT is steering users with API errors to a temporary n-grams dataset ([GDELT](https://blog.gdeltproject.org/data-tools/)).

### Inferences
- Lead chain: Wikidata for the item and dates, Wikipedia for outside links, then open the primary source and cite that.
- GDELT results are news articles, so they are **Research only** and never a source of clips or page images. It is a low priority.

### Gaps
- Wikipedia's text license and Wikimedia rate limits were not opened. Treat the text as research only until checked.
- GDELT's reliability and start date were not confirmed.

