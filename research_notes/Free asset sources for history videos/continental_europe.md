# Continental Europe and the Nordic countries

Checked 2026-12-30. "Live" means a small keyless request was made that day and answered. "Snippet" means only a search-result excerpt was read, not the page. Anything not opened is marked UNVERIFIED. Verdicts treat the channel as commercial.

**Connect first, in this order**
1. **Deutsche Digitale Bibliothek (DDB) API v2** (Germany). Keyless, live, 1.12 million image records tagged Public Domain Mark or CC0, exact license filter. The strongest new find.
2. **K-samsök / SOCH** (Sweden). Keyless, live, exact license filter, direct image links up to 1200 px in the response.
3. **nb.no catalog API** (Norway). Keyless, live, 813,021 picture records under a public-domain filter that checked out, IIIF images.
4. **Europeana** (all Europe). Widest reach and a one-parameter filter, but needs a free personal key that Robyn must request. `reusability=open` includes CC BY and CC BY-SA.
5. **Wikimedia Commons categories for Nationaal Archief, Deutsche Fotothek, Bundesarchiv, Fortepan, ETH-Bibliothek and the Swedish Heritage Board.** No new connector needed: asset-collector already searches Commons, so add category filters.

**Do not connect for on-screen use:** Gallica/BnF direct (€75 before VAT per still image), Bundesarchiv's own image database (fees, and YouTube counts as social media), Italian state collections (authorisation and fees).

## How does the Europeana API work today, and which parameter limits results to items open for commercial reuse?

### Takeaway
Use the Search API with `reusability=open` and a free key sent in the `X-Api-Key` header. "Open" mixes public domain/CC0 with CC BY and CC BY-SA, so the script must still read each record's rights URL to choose "Use" or "Check first".

### Cited Findings
- Endpoint `https://api.europeana.eu/record/v2/search.json` is live. Without a key it returned HTTP 401, "Invalid API key provided!" — [live test](https://api.europeana.eu/record/v2/search.json?query=sled&reusability=open&rows=1)
- `reusability` filters by copyright status; values are `open`, `restricted`, `permission`. `media=true` keeps records with a resolvable full media URL, `thumbnail=true` keeps those with a thumbnail, `qf` adds filters and can repeat, `rows` max is 100 (default 12), `cursor=*` starts deep paging, HTTP 429 means the usage limit was hit — [Search API docs](https://europeana.atlassian.net/wiki/spaces/EF/pages/2385739812/Search+API+Documentation)
- Since 28 May 2025 keys come in two kinds. Anyone can get a Personal key from the account area of the site, one active key per account. Project keys need approval (about 1 to 5 working days) and a prior Personal key — [Accessing the APIs](https://europeana.atlassian.net/wiki/spaces/EF/pages/2462351393/Accessing+the+APIs)
- `X-Api-Key` header is preferred. The old `wskey=` URL parameter is deprecated, with a grace period — [same page](https://europeana.atlassian.net/wiki/spaces/EF/pages/2462351393/Accessing+the+APIs)
- Personal-key rate limits were "progressively reduced until April 2026". The page gives no number — [same page](https://europeana.atlassian.net/wiki/spaces/EF/pages/2462351393/Accessing+the+APIs)

### Inferences
- Verdict: **Use** for records whose rights URL is Public Domain Mark or CC0; **Check first** for CC BY / CC BY-SA.
- Suggested request: `query=<term>&reusability=open&media=true&qf=TYPE:IMAGE&rows=50`. `qf=TYPE:IMAGE` and filtering by `qf=RIGHTS:` are from general knowledge of the API, not confirmed on the pages read (the fetched page was cut off).
- Europeana is an aggregator, so the holding institution's own terms can be stricter than the label. Skip BnF and Italian state items even if tagged open (see last section).

### Gaps
- Exact rate limit, exact definition of "open" in Europeana's own docs, and whether API terms say anything about commercial use were not found.
- No real search was run because no key was used.

## What do the national libraries, archives and aggregators allow commercially?

### Takeaway
Germany's DDB, Sweden, Norway, the Dutch Nationaal Archief and the Czech Moravian Library have open APIs with machine-readable rights. Spain and Austria allow commercial use of qualifying scans but are harder to script. Several others are guided-only.

### Cited Findings

#### Germany
**Deutsche Digitale Bibliothek (DDB)** | https://www.deutsche-digitale-bibliothek.de | aggregator of German museums, archives, libraries | photos, prints, posters, maps, objects, documents
- Verdict: **Use** with the PDM/CC0 filter; **Check first** for CC BY / CC BY-SA; skip the rest.
- API v2 needs no key; new v1 keys are no longer issued — [DDB wiki, snippet](https://wiki.deutsche-digitale-bibliothek.de/x/GYBBEg). Keyless access confirmed live. The old v1 path `/search` returned 403.
- Search (Solr): `https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select?q=Fahrrad&wt=json` returned 17,188 hits — [live test](https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select?q=Fahrrad&rows=1&wt=json)
- Images only: `fq=type_fct:mediatype_002`. Free only: `fq=license:("http://creativecommons.org/publicdomain/mark/1.0/" OR "http://creativecommons.org/publicdomain/zero/1.0/")`. Both together gave 773 bicycle images (live).
- 6,522,828 image records in all: 641,987 Public Domain Mark, 481,838 CC0, 686,807 CC BY-SA 4.0, 343,723 CC BY 4.0. Large blocks are NC/ND or in copyright (live facet).
- **Do not use `license_group:rights_001` as the filter.** It looks like the free group but also held 2,059 CC BY-NC and 1,962 CC BY-NC-SA image records (live facet). Filter on `license`.
- Image links: `/2/items/{id}/binaries` returned each file's own license in `kind` and an image URL on the holding institution's server (live). Read `kind` again there, because the file is what gets used.
- Gotchas: German search terms; the sample file was a "preview" JPEG, so full size may mean visiting the holder. Terms page returned 403 to the test client, so API terms are UNVERIFIED. Metadata is CC0 — [DDB, snippet](https://www.deutsche-digitale-bibliothek.de/content/news/2013-11-04-001)

**Deutsche Fotothek / SLUB Dresden** | https://www.deutschefotothek.de | photos, maps, drawings
- 62,644 files directly in the Commons category (live count). Commons describes the 250,000-image SLUB release as CC BY-SA 3.0 — [Commons page, snippet](https://commons.wikimedia.org/wiki/Commons:Deutsche_Fotothek/de)
- Verdict: **Check first**, through Commons or DDB. Fotothek's own terms were not found. SLUB's OAI address returned 503 on the day.

**Bundesarchiv** | see the last section. Verdict: **Skip** direct; **Check first** for the older Commons files (86,168 in the category, live count), CC BY-SA 3.0 DE — [Commons:Bundesarchiv, snippet](https://commons.wikimedia.org/wiki/Commons:Bundesarchiv)

#### Sweden
**K-samsök / SOCH** (Swedish National Heritage Board) | https://www.raa.se/in-english/digital-services/about-soch/ | national aggregator, also Sweden's feed to Europeana | photos, objects, sites
- Verdict: **Use** for `pdmark` and `cc0`; **Check first** for `by`, `by-sa`.
- Keyless and live. "bicycle" plus photo plus Public Domain Mark gave 9,760 records: `https://kulturarvsdata.se/ksamsok/api?method=search&version=1.1&hitsPerPage=20&query=text=cykel and itemType=foto and mediaLicense="http://kulturarvsdata.se/resurser/license#pdmark"` (URL-encode spaces, quotes and `#`). Adding CC0 with `or` gave 9,968.
- `method=facet&index=mediaLicense` lists license counts (live).
- Records carry thumbnail, 600 px and 1200 px image links, and a `byline` for credit (live).
- The license list is defined at — [SOCH license vocabulary](https://kulturarvsdata.se/resurser/License)
- Gotchas: XML, Swedish terms; 1200 px suits stills in a 1080p video but not deep zooms. Many images are served from DigitaltMuseum. No rate limit or API terms found.
- The Heritage Board also has 185,593 files in its Commons category (live count) and is on Flickr Commons — [k-blogg](https://k-blogg.se/2009/03/17/the-swedish-national-heritage-board-joins-flickr-commons/)

#### Norway
**National Library of Norway (nb.no)** | https://www.nb.no | books, newspapers, photos, posters, maps, film, sound
- Verdict: **Use** for records marked public domain; most others are in copyright.
- Keyless and live: `https://api.nb.no/catalog/v1/items?q=sykkel&size=50&filter=mediatype:bilder&filter=contentClasses:publicdomain`. All 193 results carried `"license":"publicdomain"`. Without the filter, 49 of the first 50 were `copyrighted`.
- 813,021 picture records pass that filter (live).
- `filter=license:publicdomain` returns zero, so use `contentClasses`.
- Each record links a IIIF manifest and image service. Rights fields: `accessInfo.license`, `accessInfo.isPublicDomain`, `accessInfo.viewability` (live).
- Its Flickr uploads are stated to be public domain — [Flickr profile, snippet](https://flickr.com/people/48220291@N04)
- Gotchas: nb.no's own reuse and API terms could not be found (guessed pages returned 404). `viewability: ALL` means viewable, not free to use.

**DigitaltMuseum (Norway and Sweden)** | https://digitaltmuseum.org | museum photos and objects
- Rights are per object, shown as an icon by the photo; users must follow each license — [terms of use](https://dok.digitaltmuseum.org/en/terms-of-use)
- API is Solr with an `artifact.ingress.license` field. The docs say a key is needed and offer `demo` for testing — [API docs](https://api.dimu.org/doc/public_api.html)
- Live calls copied from the docs with `api.key=demo` redirected (302) to the docs page, so the demo key appears not to work now. A real key would have to be requested.
- Verdict: **Check first** per object. K-samsök already reaches many of its Swedish items.

#### Finland
**Finna** | https://finna.fi | national aggregator
- Metadata is CC0; images carry individual CC licenses or rights statements, some NC — [Finna bulletin, snippet](https://blogs.helsinki.fi/natlibfi-bulletin/?p=790), [terms, snippet](https://mpkk.finna.fi/Content/terms?lng=en-gb)
- Rights filter: the National Library's own script uses `~usage_rights_ext_str_mv:"0/B BY/"` for CC BY and requests the `imageRights` field — [NatLibFi script](https://huggingface.co/datasets/NatLibFi/Finna-HKM-images/blob/main/collect-hkm.py). The public domain/CC0 value (probably `0/A Free/`) is UNVERIFIED.
- **`api.finna.fi` returned 403 with a Cloudflare bot check** to a plain script request. It was not worked around.
- Verdict: **Check first**; guided for now. Reach Finnish items through Europeana, or ask Finna about script access.

#### Netherlands
**Nationaal Archief** | https://www.nationaalarchief.nl | photos (including Anefo press photos), maps, documents
- Images with a download button and marked Public Domain or CC0 may be reused without restriction; no button means copyright — [terms of use](https://nationaalarchief.nl/en/research/terms-of-use-for-scans-of-documents-maps-and-photos)
- Over 400,000 photos are CC0 — [open data page](https://www.nationaalarchief.nl/onderzoeken/open-data). About 430,000 of roughly 1.1 million digitised — [data.overheid.nl](https://data.overheid.nl/en/dataset/nationaal-archief-foto-s)
- 431,733 files sit in its Commons category (live count), so Commons is the easy route.
- An OAI-PMH server answers at `https://service.archief.nl/gaf/oai/!open_oai.OAIHandler` (live, formats `oai_dc` and `oai_ead`). Its sets look like archive inventories and one test set was empty, while data.overheid.nl says the photo OAI feed is coming back "soon". Don't rely on it for photos.
- Verdict: **Use**, via Commons. Credit photographer and archive.

**KB / Delpher** | https://www.delpher.nl | newspapers, books, magazines
- Permission isn't needed for material over 140 years old, or where all creators died over 70 years ago; bulk copying does need it — [KB terms](https://www.kb.nl/en/contact/copyright)
- The newspaper APIs (OAI-PMH, SRU) are supplied only after legal access is granted by email — [KB dataset page, snippet](https://www.kb.nl/en/research-find/datasets/delpher-newspapers). KB has also added limits on commercial AI companies — [KB news, snippet](https://www.kb.nl/en/news/kb-restricts-access-to-collections-for-training-commercial-ai)
- Verdict: **Check first** for old pages, guided only.

**Open Archives (openarchieven.nl)** | genealogy records for the Netherlands and Belgium
- Keyless and live: `https://api.openarch.nl/1.1/records/search.json?name=...`. Limit is 4 requests a second per IP — [API spec](https://api.openarchieven.nl/openapi.yaml)
- Verdict: **Research only**. It returns names, dates and links to scans, not cleared pictures.

#### Czech Republic
**Moravian Library digital library (Kramerius)** | https://www.digitalniknihovna.cz/mzk | books, graphics, maps, periodicals
- "Public" documents are public-domain works; "private" are in copyright — [MZK](https://www.mzk.cz/en/catalogues-databases/databases/multi-disciplinary-databases/digital-library-mzk)
- Keyless and live: `https://api.kramerius.mzk.cz/search/api/client/v7.0/search?q=titles.search:kolo&fq=licenses:public&fl=pid,title.search,model,date.str`. 85,269 items are `licenses:public`, including 19,378 graphics, 10,905 maps and 2,386 pieces of sheet music.
- `licenses:public` and `accessibility:public` are both filterable; records carry no CC license URL.
- Verdict: **Check first** until MZK's commercial reuse wording is read. Best for old maps and prints. Czech search terms.

#### Austria
**Austrian National Library (ÖNB Digital, ANNO, AKON)** | https://onb.ac.at | 3.5 million digital objects, 27 million newspaper pages, 75,000 historical postcards — [ÖNB Digital FAQ](https://www.onb.ac.at/en/digital-offers/faq-oenb-digital)
- ÖNB claims no copyright of its own and "expressly agrees to the subsequent use" of content at the resolution on the web, including blogs and social media. Users must clear third-party rights themselves — [Use page](https://www.onb.ac.at/en/use)
- **Google-made scans are non-commercial only** for a limited period, shown with each item — [same page](https://www.onb.ac.at/en/use)
- Verdict: **Use** for clearly old, non-Google items (newspapers, postcards) after an age check; **Skip** Google scans still in their restricted period.
- Connect: guided. A guessed IIIF address failed, and no API terms were confirmed.

#### Switzerland
- **ETH-Bibliothek image archive** | http://ba.e-pics.ethz.ch | uploads public domain and CC BY-SA images to Commons, with a license on each file — [ETH user page](https://commons.wikimedia.org/wiki/User:ETH-Bibliothek/en). Verdict: **Use** for public domain, **Check first** for CC BY-SA, via Commons.
- **e-rara and e-manuscripta** | old printed books, maps, manuscripts | OAI-PMH live at `https://www.e-rara.ch/oai` and `https://www.e-manuscripta.ch/oai`. The terms pages were behind a browser check, so commercial terms are UNVERIFIED. Verdict: **Check first**.
- **Memobase** | https://memobase.ch | Swiss audiovisual heritage | site is behind a bot check and no API answered. Terms UNVERIFIED. Verdict: **Research only** for now.

#### Spain
**Biblioteca Digital Hispánica and Hemeroteca Digital (BNE)** | https://bdh.bne.es | books, prints, maps, posters, newspapers
- Public use of public-domain images is free with no prior permission, whatever the use, under CC BY 4.0 "or equivalent". Credit line required: "Imágenes procedentes de los fondos de la Biblioteca Nacional de España" — [BNE reproduction rules](https://www.bne.es/sites/default/files/repositorio-archivos/procedimiento_normas_reproduccion.pdf)
- The change was described at the time as allowing any purpose, commercial included — [Xataka, 2020](https://www.xataka.com/legislacion-y-derechos/bne-libera-25-millones-digitalizaciones-obras-dominio-publico-se-podran-usar-gratis-incluso-para-fines-comerciales)
- Verdict: **Check first** only because attribution is required; otherwise good. Both BNE sites returned 403 to scripts, so guided, or through Europeana.

#### Hungary
**Fortepan** | https://fortepan.hu | over 200,000 everyday-life photos, high resolution
- Free to download; credit "FORTEPAN / NAME OF DONOR". The footer says CC BY-SA 3.0, though the text calls it "copyright-free" — [About us](https://fortepan.hu/en/about-us/)
- 66,428 files in its Commons category (live count). No API found.
- Verdict: **Check first** (CC BY-SA). An excellent fit for ordinary-life topics.

#### Belgium
**KBR (Royal Library)** | https://www.kbr.be | newspapers, prints, maps
- Items with a download button are mostly CC0; some are CC BY-NC or BY-NC-ND. Everything else needs KBR's consent — [KBR copyright page](https://www.kbr.be/en/digitisation/digital-collections-what-about-copyrights/)
- The same page, as read, says commercial use of digital reproductions needs permission, which sits oddly beside CC0. Verdict: **Check first**, guided: only items showing CC0.

#### Luxembourg
- National Library newspaper datasets covering 1841 to 1881 are CC0, as bulk downloads — [data.public.lu, snippet](https://data.public.lu/en/datasets/digitised-luxembourg-historical-newspapers-journaux-historiques-luxembourgeois-numerises/). Verdict: **Use** for those datasets; other eluxemburgensia pages are unverified. Low priority.

#### Denmark
- Royal Danish Library metadata is CC0 and shared by OAI-PMH — [GitHub README, snippet](https://github.com/Det-Kongelige-Bibliotek/access-digital-objects/blob/b36a6d77a44cf6262252d3e36dd6b1c7d165b557/README.md). Areas are aerial photos, digital collections and texts — [API page](https://api.kb.dk/data/documentation)
- No image reuse rule for commercial use was found. Its copyright page covers only its own licensing deal and teaching use — [copyright page](https://kb.dk/en/copyright-and-use-our-materials/images-and-copyright-our-pages). Verdict: **Check first**, per item.

#### Poland, Portugal, Estonia, Latvia, Lithuania
- **Polona (Poland)** | almost four million digital items; the library's FAQ says only that copying must follow copyright law — [National Library FAQ](https://www.bn.org.pl/faq-en). The commonly quoted API path returned 404. Verdict: **Check first**, guided; reach via Europeana.
- **Biblioteca Nacional Digital (Portugal)** | a library presentation says public-domain works carry the Public Domain Mark — [BNP PDF, snippet](https://bndigital.bnportugal.gov.pt/resources/documents/documentacao-tecnica/2019_3_Reutilizacao_informacao_sector_publico_patrimonio_cultural_mic_hp.pdf). Current commercial terms not found. Verdict: **Check first**, guided.
- **DIGAR (Estonia)** | books, newspapers, maps, photos, postcards; items labelled Public Domain or CC0 are treated as free of copyright, and map metadata is available by OAI-PMH, TSV and JSON — [Digilab, snippet](https://digilab.rara.ee/en/datasets/datasets-overview/). Verdict: **Check first**, a promising later add.
- **Latvia and Lithuania (ePaveldas)** | no terms or API found. Verdict: unrated.

### Inferences
- DDB, K-samsök and nb.no share one connector pattern: one keyless GET, one license filter, then a second rights check on the item.
- Search terms must be translated (bicycle = Fahrrad, cykel, sykkel, kolo). Send local-language terms or results will look thin.
- European public domain is not automatically US public domain. A photo first published in 1931 or later can still be under US copyright. Flag items dated 1931 onward for a check, even with a Public Domain Mark. This is general copyright knowledge, not something researched here.
- A CC0 dedication from an institution covers only rights it holds, so it helps with, but doesn't settle, people's privacy or trademarks.
- Bot checks at Gallica, Finna, Memobase and the e-rara wiki signal that scripts aren't welcome there by default. Treat them as guided sources.

### Gaps
- Not opened: DDB, Finna, BNE legal notice, e-rara and Memobase terms (blocked); nb.no terms (not located).
- Rate limits were found only for Open Archives. Use about one request a second elsewhere.
- Not researched: Iceland, Greece, Croatia, Slovenia, Slovakia, Romania, Bulgaria, Dutch city archives, Norwegian and Swedish national archives, Poland's National Digital Archives.

## Which sources charge fees or restrict commercial use of public-domain scans?

### Takeaway
BnF/Gallica charges €75 before VAT per still image for web or audiovisual use, even when the work is public domain. The Bundesarchiv charges for photos on social media where the platform itself is commercial, so an unmonetized YouTube video is probably covered. Italy requires authorisation, and generally fees, for commercial use of images of state collections.

### Cited Findings

**Gallica / BnF (France): Skip for on-screen use, Research only**
- Commercial use of BnF reproductions, "du domaine public ou non", needs authorisation and a fee. It includes audiovisual productions, paid products and promotional or commercial supports — [BnF](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction)
- Still images: €75 before 20% VAT per image for web and mobile, and €75 for audiovisual. Discounts are 10% for 10 to 19 images and 20% for 20 to 29; 30 or more is negotiated — [same page](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction)
- Sound for web or podcast is €115 a minute worldwide. Video is priced per minute, from €120 for physical media only and €600 or more for all-media use — [same page](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction)
- Non-commercial and academic use is free with a source credit — [same page](https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction)
- The November 2026 sales terms say the fee applies across all BnF collections — [CGV 2026](https://www.bnf.fr/sites/default/files/2026-10/CGV_2026.pdf)
- Gallica's search API (`/SRU`) and its terms page both returned 403, the API with a Cloudflare bot check — [live test](https://gallica.bnf.fr/SRU?operation=searchRetrieve&version=1.2&query=dc.title%20all%20%22bicyclette%22)

**Bundesarchiv (Germany): Skip direct**
- Use per image or poster is charged; non-commercial use is free — [fee ordinance](https://www.bild.bundesarchiv.de/dba/en/content/kosten)
- Non-commercial websites may use photos with credit, but **social media is excluded**. It is decided case by case, and "what matters is the commercial acting of the platform operator" — [Bundesarchiv FAQ](https://www.bild.bundesarchiv.de/dba/en/content/hilfe)
- Prices dated 1 July 2026: worldwide use in a film on an internet streaming portal is €120 for one year and €500 unlimited, per image — [price list](https://www.bundesarchiv.de/assets/bundesarchiv/en/Downloads/entgeltverzeichnis_bild_en.pdf)
- The Wikimedia partnership that began in 2008 has ended. Images already on Commons stay; new uploads by third parties are not allowed — [Bundesarchiv FAQ](https://www.bild.bundesarchiv.de/dba/en/content/hilfe)

**Italy: Skip state-collection images**
- Decree 161/2023 set minimum fees for commercial use of reproductions of state-held heritage, public-domain works included — [Europeana Pro, snippet](https://pro.europeana.eu/index.php/post/is-the-public-domain-under-threat-in-italy)
- Decree 108/2024 narrowed the mandatory fees to Ministry of Culture institutions and freed several uses, such as scientific and educational publications and journalism. The authorisation rule stayed — [Communia](https://communia-association.org/?p=6895)
- In June 2025 the Stuttgart Higher Regional Court held that the Italian code applies only inside Italy, in the Ravensburger *Vitruvian Man* case. It did not rule on whether the code fits EU law — [Communia](https://communia-association.org/2025/07/10/higher-regional-court-of-stuttgart-confirms-territoriality-of-italian-cultural-heritage-code/)
- No 2025 or 2026 change to the decrees turned up, and state archives still cite Decree 108 — [Pesaro State Archive, snippet](https://aspesaro.cultura.gov.it/en/services/photoreproduction)

**Smaller restrictions**
- ÖNB: Google scans are non-commercial for a set period — [ÖNB](https://www.onb.ac.at/en/use)
- KBR: consent needed unless the item shows an open license — [KBR](https://www.kbr.be/en/digitisation/digital-collections-what-about-copyrights/)
- DDB: 3,628 image records are marked "No Copyright, Non-Commercial Use Only" (NoC-NC), a contract limit on public-domain works (live facet). Skip these despite the "No Copyright" wording.

### Inferences
- An ad-supported YouTube video would likely fall under BnF's "production audiovisuelle" or web rate, but BnF never names YouTube.
- Gallica images also sit on Commons: 7,824,419 files in "Files from Gallica" (live count). Commons generally treats faithful scans of public-domain works as public domain. BnF's fee is a public-sector reuse claim, not a copyright claim, so whether it binds a US creator who took the file from Commons is unsettled. Safest rule: mark files whose source is Gallica or BnF **Check first**, prefer another copy, and leave the call to Robyn.
- The Stuttgart ruling helps outside Italy but doesn't remove the risk: YouTube videos are viewable in Italy, and the ruling binds neither Italian nor US courts. Prefer copies of Italian works held elsewhere.
- Bundesarchiv files already on Commons under CC BY-SA 3.0 DE should remain usable on those terms, since CC licenses aren't revocable (general knowledge). Give the full credit: archive, image number, photographer, license.

### Gaps
- Whether BnF treats a small, unmonetized YouTube channel as commercial. Only BnF can answer.
- Whether Ravensburger was appealed to Germany's Federal Court of Justice; nothing found.
- Fees at Portuguese, Polish, Danish and Baltic libraries were not established.
