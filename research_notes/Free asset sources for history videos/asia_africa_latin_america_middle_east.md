# Free archives and aggregators: Asia, Africa, Latin America, the Caribbean and the Middle East

All checks were made on 2026-12-30 with anonymous, read-only requests. "Opened" means the page or API answered and was read. "Search summary only" means the page itself was not opened, so treat the claim as a lead. Verdicts assume commercial use.

**Connect first, in this order**

| # | Source | Why | Verdict |
|---|---|---|---|
| 1 | Japan Search | Keyless JSON, a working rights filter, 1.78 million items tagged for commercial use. Also covers ColBase and NDL | Use (PDM, CC0); Check first (CC BY, CC BY-SA) |
| 2 | John Carter Brown Library | Whole digital collection is CC BY 4.0, commercial use named. Keyless JSON and IIIF. Americas and Caribbean maps and prints | Check first (CC BY credit) |
| 3 | Library of Congress sub-collections (WDL, Matson) | The connector already exists; only a collection filter is needed. Matson is "No known restrictions" | Matson: Use. WDL: Check first |
| 4 | Banco de la República, Colombia | Keyless CONTENTdm API with a searchable rights field; 7,474 "Dominio público" hits | Check first |
| 5 | Digital Library of the Caribbean (UF) | Keyless JSON; large newspaper and photo holdings. No rights filter found | Check first, item by item |

National Palace Museum (Taiwan) and eMuseum (Korea) are next. NPM's site blocked or timed out on direct requests, and the Korean API needs a free key.

## What do Japan Search, NDL, ColBase and the Korean, Taiwanese, Chinese, Hong Kong, Singaporean and Indian sources allow, and which have APIs?

### Takeaway
Japan is the strongest country in this whole region: one keyless API covers three major sources with a rights filter. Taiwan and Korea have open licenses but need more setup. Singapore, Hong Kong and India are mostly research only, because their terms require permission.

### Cited Findings

**Japan Search** | https://jpsearch.go.jp | Japan, national aggregator
- Holds: books, prints, maps, photos, documents, art and archaeology from many institutions.
- Size: `f-rights=com` returned 1,782,439 items: 907,275 PDM, 457,936 CC BY, 325,483 CC BY-SA, 91,745 CC0. PDM items with `f-contents=image`: 198,507 — [live API](https://jpsearch.go.jp/api/item/search/jps-cross?size=1&f-rights=com)
- Rights: CC0 and PDM data may be freely reused. Metadata is CC0 unless the database page says otherwise. The terms on the item page override the database page. It asks (not a legal contract) for credit, a note of edits, and care with portrait and other rights — [policy](https://jpsearch.go.jp/policy)
- Verdict: **Use** for `pdm` and `cc0`; **Check first** for `ccby` and `ccbysa`; skip `incr`, `edu`, `noncom`.
- Connect: `GET https://jpsearch.go.jp/api/item/search/jps-cross?keyword=…&size=…&f-rights=pdm`. No key. Useful fields: `contentsRightsType`, `contentsUrl`, `contentsAccess`, `database`, `contributor`. Other filters: `f-contents`, `f-type`, `f-db`, `f-tempo` — [API docs](https://jpsearch.go.jp/static/developer/webapi/). SPARQL also exists — [developer page](https://jpsearch.go.jp/static/developer/ja.html)
- Rate limit: requests are capped, but the number is not published. Heavy use can be blocked, and callers are asked to space requests out — [API docs ch. 1](https://jpsearch.go.jp/static/developer/webapi/ch1_intro.html)
- Gotchas: `robots.txt` disallows the same search path for crawlers, although the developer docs publish it for API use — [robots.txt](https://jpsearch.go.jp/robots.txt). Use it for single user-driven searches, not crawling. Japanese keywords find far more than English.
- Opened: policy, API docs, robots.txt, live searches.

**ColBase** (four national museums and two institutes) | https://colbase.nich.go.jp | Japan
- Holds: 158,149 records in Japan Search, all tagged CC BY and commercial use allowed — [live API, `f-db=cobas`](https://jpsearch.go.jp/api/item/search/jps-cross?size=1&f-db=cobas). Paintings, prints, craft, clothing, archaeology.
- Rights: commercial and noncommercial use is free with source credit, no application, and editing is allowed — [Agency for Cultural Affairs article](https://www.bunka.go.jp/prmagazine/rensai/bunkazai/bunkazai_119.html). A member institute confirms secondary use needs no further permission — [Tobunken](https://www.tobunken.go.jp/joho/english/library/application/application_image.html)
- Verdict: **Check first** (credit required).
- Connect: through Japan Search with `f-db=cobas`. A sample record had a direct image URL in `contentsUrl`. No separate ColBase API was found.
- Gotcha: ColBase's own terms page is drawn by JavaScript and returned only "Loading…", so its exact wording is UNVERIFIED.

**National Diet Library Digital Collections** | https://dl.ndl.go.jp | Japan
- Holds: digitized books, magazines, maps, prints and rare materials.
- Rights: items marked インターネット公開（保護期間満了） are public domain and "may be reused freely", with no need to contact the library. The 裁定 and 許諾 statuses need the rights holder's permission — [NDL reuse page](https://www.ndl.go.jp/en/use/reproduction)
- Verdict: **Use** when the status is 保護期間満了 / PDM. Skip the rest.
- Connect: search through Japan Search with `f-db=dignl&f-rights=pdm`, then open the IIIF manifest at `https://dl.ndl.go.jp/api/iiif/{id}/manifest.json`. No key. The manifest has an "Access Restrictions" field; the sample said `PDM` and offered a 13,300 x 10,400 px map — [sample manifest](https://dl.ndl.go.jp/api/iiif/1286201/manifest.json). It also links to OAI-PMH records.

**NDL Search API** | https://ndlsearch.ndl.go.jp
- SRU, OpenSearch, OpenURL and OAI-PMH for metadata. An individual who earns from the metadata must file an application first, and **advertising revenue is named as an example**, even at a loss. Metadata licensed by the provider is exempt. The Thumbnail API has its own application rule — [API terms](https://ndlsearch.ndl.go.jp/en/help/api)
- Verdict: **Skip**; Japan Search covers the same need. Three calls to the API returned 503 on the day.

**National Palace Museum Open Data** | https://theme.npm.edu.tw/opendata/?lang=2 | Taiwan
- Holds: about 70,000 images at the 2017 launch, mostly painting, calligraphy and objects, in lower resolution — [bnext](https://www.bnext.com.tw/article/45376/taiwan-national-palace-museum-open-data) (search summary only)
- Rights: free and unlimited use without application, under Taiwan's Open Government Data License 1.0 and CC BY 4.0, credited to the museum — [NPM](https://theme.npm.edu.tw/opendata/?lang=2) (search summary only; the page timed out when opened, and digitalarchive.npm.gov.tw returned 403)
- Verdict: **Check first** (credit required).
- Connect: a free dataset of painting records is listed as a "System programming interface" under the Open Government Data License, updated 2026-12-02 — [data.gov.tw 169551](https://data.gov.tw/en/datasets/169551) (opened). Its endpoint was not tested.
- Easier route: Wikimedia Commons has 4,042 files in "Category:National Palace Museum Open Data" — [Commons API](https://commons.wikimedia.org/wiki/Category:National_Palace_Museum_Open_Data). The existing connector can reach these.

**Taiwan Cultural Memory Bank** | https://tcmb.culture.tw/zh-tw | Taiwan
- Everyday-life photos and stories. The site menu has separate public-domain (公共財專區) and CC sections plus a licensing page — [site](https://tcmb.culture.tw/zh-tw) (opened; the open-data page returned a 500 error).
- Verdict: **Check first**, by hand. API and license filter UNVERIFIED.

**National Museum of Korea and eMuseum** | https://www.emuseum.go.kr | South Korea
- Holds: about 2.8 million collection records from over 400 museums — [data.go.kr listing](https://www.data.go.kr/en/tcs/dss/selectDataSetList.do?keyword=eMuseum)
- Rights: Korea Open Government License (KOGL). Type 0 has no conditions. Type 1 needs credit and allows commercial use and edits. Type 2 bans commercial use, Type 3 bans changes, Type 4 bans both. Use only items carrying the mark — [museum policy](https://www.museum.go.kr/MUSEUM/contents/M3304000000.do)
- Verdict: Type 0 **Use**; Type 1 **Check first** (credit); Types 2, 3 and 4 **Skip**.
- Connect: REST API through data.go.kr. Free, but needs a key (search summary only; the direct listing URL returned 404). Whether the API returns the KOGL type for each image is unconfirmed. Until then, work by hand.

**Gongu Madang (공유마당)** | https://gongu.copyright.or.kr | South Korea, Korea Copyright Commission
- Holds: images, video, music, **sound effects**, texts and fonts — [site menu](https://gongu.copyright.or.kr/gongu/main/main.do)
- Rights: each item has a license. The search form filters by expired copyright (만료), donated (기증), CC type and KOGL type — [search page](https://gongu.copyright.or.kr/gongu/main/contents.do?menuNo=200093)
- Verdict: 만료 and 기증 look like **Use**, CC BY and KOGL 1 **Check first**. An unusual find because it covers audio too. Web only as far as confirmed; no API was found.

**National Library of Korea Open API** | https://www.nl.go.kr
- Needs membership, a key request and staff approval — [API guide](https://www.nl.go.kr/NL/contents/N31101010000.do). Catalog data. **Research only.**

**Shanghai Library Open Data** | https://data.library.sh.cn | China
- Linked data on people, places, genealogies, manuscripts, old films and maps, with a SPARQL server and an API key request page — [site](https://data.library.sh.cn/index). Image reuse terms were not found. **Research only.**

**Hong Kong Memory and Hong Kong government sites** | https://www.hkmemory.hk
- Copyright notice on the site: all rights reserved — [HK Memory](https://www.hkmemory.hk/tc/index.html). Hong Kong government website copies must not be for "commercial purposes" — [GovHK copyright notice](https://www.gov.hk/en/about/copyright.htm)
- Verdict: **Skip** for images, **Research only** for facts. The Government Records Service terms page returned 404.

**Singapore: NLB images and Roots**
- NLB lists 76,488 digitized images in a keyless dataset with `rights` and `access_rights` columns — [data.gov.sg API](https://data.gov.sg/api/action/datastore_search?resource_id=d_d269162117ff494b2832723e18b10e88&limit=1). In three sample batches (up to 300 rows each) the most common values were "All rights reserved", with images limited to private research and study unless the holder agrees.
- The Singapore Open Data Licence allows commercial use of the *dataset* — [licence](https://data.gov.sg/open-data-licence). That covers the list, **not the pictures it points to**.
- NLB's Open Web Service returned "Missing API Credentials" without a key — [endpoint](https://openweb.nlb.gov.sg/api/v2/Catalogue/SearchTitles?Keywords=map)
- Roots: no content may be reproduced or published without written permission from the National Heritage Board — [Roots terms](https://www.roots.gov.sg/terms-of-use)
- Verdict: **Research only** for both.

**India**
- National Archives of India (Abhilekh Patal): material may be reproduced free only after emailing for permission — [NAI website policies](https://nationalarchives.nic.in/en/website-policies) (search summary only; the site timed out). The portal says "All Rights Reserved" — [Abhilekh Patal](https://www.abhilekh-patal.in/) (opened). **Research only.**
- National Cultural Audiovisual Archives: no reproduction without permission — [copyright policy](https://www.ncaa.gov.in/repository/common/copyright). **Skip.**
- Indian Culture portal: the policy page opened but its text did not load — [link](https://www.indianculture.gov.in/copyright-policy). UNVERIFIED; treat as **Research only**.
- National Digital Library of India: site opened, terms not read — [NDLI](https://ndl.iitkgp.ac.in/). **Research only.**

**Local public-domain terms** (from Wikimedia Commons, a secondary source)

| Country | Rule |
|---|---|
| Japan | Life + 70; anonymous or organization works 70 years from publication — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Japan) |
| South Korea | Life + 70 — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/South_Korea) |
| Taiwan | Life + 50 — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Taiwan) |
| China | Life + 50 — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/China) |
| Hong Kong | Life + 50 — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Hong_Kong) |
| Singapore | Life + 70 for artistic works; photographs are treated separately — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Singapore) |
| India | Life + 60; photographs taken before 1958, 50 years from creation — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/India) |

### Inferences
- One Japan Search connector replaces three (Japan Search, ColBase, NDL). Filter on `pdm` and `cc0` by default and show `ccby` as "check first".
- NDL's advertising-revenue rule matters now, because the channel plans to earn from ads.
- Any source with a dataset license should be checked twice: once for the list, once for the pictures.

### Gaps
- ColBase's legal text, the NPM terms page and the data.gov.tw endpoint were not opened directly.
- Whether the eMuseum API returns the KOGL type per image is unknown without a key.
- National Archives of Singapore, the Hong Kong Government Records Service, Hong Kong Public Libraries and the National Library of China were not verified.

## What do Brasiliana, Biblioteca Nacional Digital, Memórica and other Mexican sources, Memoria Chilena, regional portals, Argentina, Colombia, Peru and the Digital Library of the Caribbean offer?

### Takeaway
The best open source is a US library: the John Carter Brown Library puts its whole digital collection under CC BY 4.0. Colombia's Banco de la República is the best local one, with a searchable rights field. Mexican and Brazilian portals are rich, but noncommercial terms, per-institution rules or bot blocking limit them.

### Cited Findings

**John Carter Brown Library (Americana and Luna)** | https://americana.jcblibrary.org | held in the US, covers the colonial Americas and Caribbean
- Holds: over 75,000 books, maps and images — [Americana](https://americana.jcblibrary.org/)
- Rights: "Every item in the JCB digital collections" is CC BY 4.0, "even commercially", with no prior request. The page answers the documentary question directly. Credit: "Courtesy of the John Carter Brown Library" — [permissions](https://americana.jcblibrary.org/permissions/)
- Verdict: **Check first** only because CC BY needs a credit and a note of changes. The terms are otherwise clear.
- Connect: no key. `https://jcb.lunaimaging.com/luna/servlet/as/search?q=jamaica&bs=1` returned 402 results and a IIIF collection link. `…/as/fetchMediaSearch?q=…&bs=…` returned titles and direct image URLs in several sizes — [live call](https://jcb.lunaimaging.com/luna/servlet/as/search?q=jamaica&bs=1)
- Gotchas: no rights filter is needed, but save the policy wording because the search result I read did not carry a license. No rate limit was found. Older Brown pages with stricter wording still turn up in search. Americana downloads are medium size, while Luna offers several sizes.

**Banco de la República, Biblioteca Virtual** | https://babel.banrepcultural.org | Colombia
- Holds: books, newspapers, manuscripts, maps, photos and posters.
- Rights: a per-item `rights` field. Values seen: "Dominio público", "© Derechos reservados del autor", "© Derechos reservados - Banco de la República". A search on "Dominio público" returned 7,474 hits; adding "fotografia" gave 1,202 — [live API](https://babel.banrepcultural.org/digital/bl/dmwebservices/index.php?q=dmGetCollectionList/json)
- Verdict: **Check first**. "Dominio público" items are the target; skip the rest.
- Connect: CONTENTdm web services, no key. Machine filter: `dmQuery/all/rights^Dominio público^all^and!CISOSEARCHALL^{term}^all^and/title!rights!date/…/json`. IIIF is common on CONTENTdm but was not tested here.
- Gotchas: many "fotografia" hits are texts that mention photography. Some labels have a trailing line break, so trim them. The site's general terms were not opened.

**Digital Library of the Caribbean / UF Digital Collections** | https://dloc.com | Caribbean, Florida-hosted
- Holds: a filter on `aggregationcodes=dloc1` showed about 305,500 newspaper issues, 71,200 serials, 20,000 photographs, 11,400 books, 1,500 maps, 1,350 videos and 2,900 audio items — [live API](https://api.patron.uflib.ufl.edu/exactsearch?aggregationcodes=dloc1). `hit_count` stops at 10,000.
- Connect: no key. `https://api.patron.uflib.ufl.edu/exactsearch?title=…` with fields such as `country`, `spatial_coverage`, `mediatype` and `publication_date`; citation at `/{bibid}/{vid}/citation`; also an RSS route — [API index](https://api.patron.uflib.ufl.edu/). "Canal zone" in titles gave 2,578 hits.
- Rights: no rights field appeared in the search results, and none is in the list of searchable fields.
- Verdict: **Check first**, item by item. Strong for research and for Panama Canal and Caribbean newspapers.
- Gotcha: the API seems to serve the site itself and I found no public documentation, so it could change without notice.

**Memoria Chilena / Biblioteca Nacional Digital de Chile** | https://www.memoriachilena.gob.cl | Chile
- Rights: works in the "Patrimonio Cultural Común" may be used by anyone who respects authorship and the integrity of the work. Other items are in copyright, shown under terms agreed with each owner. The item record has a "Dominio Público" field — [FAQ](https://www.memoriachilena.gob.cl/602/w3-article-123838.html)
- High-resolution copies of public-domain items are requested by email — [same page](https://www.memoriachilena.gob.cl/602/w3-article-123838.html). An older library document, archived in 2018, excluded selling by-products commercially — [archived PDF](https://www.bibliotecanacionaldigital.gob.cl/pywb/all/20180202010609mp_/http:/www.bibliotecanacionaldigital.cl/bnd/612/articles-132147_recurso_1.pdf) (search summary only)
- Verdict: **Check first**; use only records marked Dominio Público, and credit them. Web only. No API was confirmed.
- Also: Fotografía Patrimonial, the National Historical Museum's photo site, has its own terms page that I could not open — [site](https://fotografiapatrimonial.gob.cl/). UNVERIFIED.

**Memórica** | https://memoricamexico.gob.mx | Mexico, aggregator run by the national archive
- Rights: each partner picks "Derechos reservados" or a Creative Commons license — [Licencias de uso](https://memoricamexico.gob.mx/es/memorica/Licencias_de_uso). The site terms bar commercial use of digital resources "a menos que se estipule lo contrario" (unless stated otherwise) — [terms](https://memoricamexico.gob.mx/es/memorica/Terminos_y_Condiciones)
- Verdict: **Skip** by default. **Check first** only for an item marked CC BY or CC BY-SA. Web only; no API was found.

**Mediateca / Repositorio INAH** | https://repositorio.inah.gob.mx | Mexico
- Rights: CC BY-NC-ND 4.0 unless stated otherwise; other uses need INAH's authorization — [site notice](https://repositorio.inah.gob.mx/)
- Verdict: **Skip.** Note that mediateca.inah.gob.mx now redirects to repositorio.inah.gob.mx.

**Mexicana** (Secretaría de Cultura) | mexicana.cultura.gob.mx
- The address did not resolve on the day. UNVERIFIED, possibly offline.

**Brasiliana Fotográfica** | https://brasilianafotografica.bn.gov.br | Brazil
- Eleven institutions with different license rules. Requests go to the holder, and some charge for commercial use or larger files — [Zanatta, 2020](https://www.goethe.de/resources/files/pdf205/template_texto_abre_te_codigo_roberta-zanatta_ims.pdf) (search summary only)
- The site and its OAI address answered with a Cloudflare block. BNDigital (bndigital.bn.gov.br) did the same.
- Verdict: **Check first**, by hand in a browser. Not suitable for a script.

**Brasiliana Iconográfica** | https://www.brasilianaiconografica.art.br | Brazil
- Protected works may not be used commercially without written consent. The site team doesn't grant permission; ask the owner — [terms](https://www.brasilianaiconografica.art.br/termos-de-uso). **Research only.**

**Biblioteca Brasiliana Guita e José Mindlin (USP)** | https://digital.bbm.usp.br | Brazil
- 2,902 books, 578 images, 40 manuscripts and 21 maps — [collection page](https://digital.bbm.usp.br/handle/bbm/1). Reuse terms were not found. The usual OAI path returned 404. **Check first.**

**Argentina: Archivo General de la Nación**
- High-resolution photos, audio and video are a paid service — [FAQ](https://www.argentina.gob.ar/node/172850) (search summary only). No reuse license was found. **Research only.**

**Peru: BNP Digital**
- The Courret studio photos can be viewed and downloaded free, and the platform is described as offering public-domain material — [BNP](https://www.bnp.gob.pe/?p=34024) and other BNP news pages (search summary only). bibliotecadigital.bnp.gob.pe timed out. **Check first**, UNVERIFIED.

**Uruguay: Centro de Fotografía de Montevideo** | https://cdf.montevideo.gub.uy
- The footer says city content is licensed under Creative Commons but doesn't name the version — [site](https://cdf.montevideo.gub.uy/) (the server returned 403 with that text). Its 2025 book call used CC BY-NC-ND — [PDF](https://cdf.montevideo.gub.uy/system/files/llamado_ediciones_2025.pdf) (search summary only). **Check first**, by hand.

**Biblioteca Digital del Patrimonio Iberoamericano** | https://www.iberoamericadigital.net
- Timed out. UNVERIFIED.

**Local public-domain terms**
- Mexico: life + 100, photographs included; the longest term here — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Mexico)
- Colombia: life + 80 — [Commons quick guide](https://commons.wikimedia.org/wiki/Commons:International_copyright_quick_reference_guide) (search summary only)
- Uruguay: life + 70, applied retroactively, so some works went back into copyright — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Uruguay)
- Brazil: photographs, 70 years from release under Law 9.610/98 — [Zanatta, 2020](https://www.goethe.de/resources/files/pdf205/template_texto_abre_te_codigo_roberta-zanatta_ims.pdf) (search summary only)

### Inferences
- The JCB covers what Latin American portals mostly can't offer under clear terms: early maps, prints and book illustrations of sugar, rum, chocolate, tobacco and trade. It has few photographs, because its focus is the colonial period.
- For Mexican photos, US-held collections are safer than Memórica or INAH.

### Gaps
- Argentina, Peru and Brazil's national portals need a person to open the terms pages.
- The Biblioteca Nacional Mariano Moreno, Colombia's national library and Peru's Fototeca Andina were not verified.
- Chile's and Argentina's exact terms for photographs were not confirmed.

## What do African and Middle Eastern sources offer?

### Takeaway
None of the sources opened in these regions offers clear, scriptable commercial reuse. They are good for facts. For pictures, use foreign-held collections in the next section.

### Cited Findings

**Qatar Digital Library** | https://www.qdl.qa | Gulf and Middle East, with the British Library
- Rights: items are marked in copyright, public domain or Creative Commons. The ethical terms ask for **prior informed consent for commercial use** of the materials — [copyright and ethical terms](https://www.qdl.qa/en/copyright-ethical-terms-reuse) (search summary only)
- It supports the IIIF Image and Presentation APIs: replace "archive" with "iiif" in an item address and add "/manifest" — [help page](https://www.qdl.qa/en/help-using-qatar-digital-library) (search summary only)
- Direct requests, including a manifest, returned a Cloudflare 403.
- Verdict: **Check first**, by hand. Don't script it.

**National Library of Israel** | https://www.nli.org.il | Israel
- The Open Library API needs a free key; a call without one returned `API_KEY_MISSING` — [endpoint](https://api.nli.org.il/openlibrary/search?query=any,contains,Jerusalem&output_format=json)
- Items vary in their terms, and some were donated with their own conditions — [search API page](https://www.nli.org.il/en/research-and-teach/open-library/search-api) (search summary only; the page returned 403)
- Verdict: **Check first** per item. The commercial-use rule is UNVERIFIED.

**Akkasah, NYU Abu Dhabi** | https://wp.nyu.edu/akkasah/ | Middle East and North Africa photography
- Open to scholars, students and the public by appointment. No reuse license was seen — [site](https://wp.nyu.edu/akkasah/). **Research only.**

**Arabic Collections Online** | https://aco.dlib.nyu.edu | NYU and partners
- 17,698 volumes described as public-domain Arabic books — [about page](https://aco.dlib.nyu.edu/about)
- Verdict: **Check first** for page images; good for research. No API was confirmed.

**Bibliotheca Alexandrina, Digital Assets Repository** | https://dar.bibalex.org | Egypt
- The library says it believes the books it shows in full are out of copyright, but notes special cases — [disclaimer](https://dar.bibalex.org/en/static/Disclaimer.aspx). No image reuse license was found, including for Memory of Modern Egypt. **Research only.**

**Manar al-Athar, Oxford** | https://manar.arch.ox.ac.uk | sites and buildings across the Levant, Egypt and North Africa
- 92,485 images — [welcome page](https://manar.arch.ox.ac.uk/welcome.html)
- Rights: CC BY-NC-SA 2.0 UK. It then adds that books and **documentaries** with "a commercial component" may use the images, but nobody may resell them — [copyright page](https://manar.arch.ox.ac.uk/en/copyright.html)
- Verdict: **Skip** under the NC rule. A short email could settle whether an ad-supported YouTube documentary counts.

**South Africa**
- South African History Online: CC BY-NC-SA 4.0 — [site footer](https://sahistory.org.za/). **Skip** for assets, **Research only** for facts.
- University of Cape Town (Ibali): the rePhotoSA project allows noncommercial use only — [copyright page](https://ibali.uct.ac.za/s/rephotosa/page/copyright-info) (search summary only). The main site shows a bot check. **Skip.**
- DISA (disa.ukzn.ac.za) and Stellenbosch (digital.lib.sun.ac.za) timed out. The National Archives address tried (archives.gov.za) did not resolve. UNVERIFIED.

**Digital Library of the Middle East** | https://dlmenetwork.org/library
- An aggregator. The page opens, but its JSON search returned 403 — [site](https://dlmenetwork.org/library). **Research only**; rights sit with each partner.

**Local public-domain terms**
- South Africa: photographs, 50 years from publication — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/South_Africa)
- Egypt: life + 50 — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Egypt)
- Israel: life + 70 — [Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Israel)

### Inferences
- South Africa's 50-year rule for photographs helps only when the scan's host doesn't add its own terms, and the work must also be clear in the US.

### Gaps
- QDL's and NLI's current wording could not be read directly because both sites refused automated requests.
- No national archive or library in West, East or Central Africa was checked. That is a limit of this pass, not proof that none has open material.
- SALT Research (Turkey) and the Palestinian Museum Digital Archive did not return readable terms.

## Which foreign-held collections cover these regions under open terms?

### Takeaway
The Library of Congress is the best route: the user's connector already reaches it, and the Matson collection alone gives about 22,000 Middle East photos with no known restrictions. The Endangered Archives Programme fails for a channel that earns money.

### Cited Findings

**World Digital Library, at the Library of Congress** | https://www.loc.gov/collections/world-digital-library/
- 20,945 items in the live JSON — [LOC API](https://www.loc.gov/collections/world-digital-library/?fo=json&c=1&at=pagination)
- WDL moved into loc.gov in 2021. It mixes partner items with the Library's own — [about](https://www.loc.gov/collections/world-digital-library/about-this-collection/) (search summary only)
- Rights: neither of the two result records I read had a rights value, so a machine can't clear them from the search result. A catalog record says some content may be protected under international law — [LOC record](https://www.loc.gov/item/2020446966/) (search summary only)
- Verdict: **Check first**, item by item.
- Connect: the existing LOC connector plus the collection path and `fo=json`.

**G. Eric and Edith Matson Photograph Collection** | https://www.loc.gov/collections/g-eric-and-edith-matson-photographs/ | Palestine, Jordan, Egypt, Syria and nearby
- 22,061 results. The first record's rights advisory reads "No known restrictions on publication" — [LOC API](https://www.loc.gov/collections/g-eric-and-edith-matson-photographs/?fo=json&c=1)
- Verdict: **Use** when the item's `rights_advisory` says so. This field can be filtered by machine.

**Tropenmuseum on Wikimedia Commons** | Indonesia, Suriname, the Caribbean and Africa
- 51,509 files in "Category:Images from the Tropenmuseum" — [Commons](https://commons.wikimedia.org/wiki/Category:Images_from_the_Tropenmuseum) (count from the live API)
- Verdict: **Check first**; read each file's license. The existing Commons connector works with a category filter.

**KITLV at Leiden University Libraries** | https://digitalcollections.universiteitleiden.nl | Indonesia and the Caribbean
- Items reused by NUS Press are labeled CC BY, with Leiden handles — [example](https://epress.nus.edu.sg/seaways/item/rice-mill-in-minahasa-1900) (secondary source, search summary only)
- Leiden's collections site opened but its reuse page did not. **Check first**; the license on Leiden's own records is UNVERIFIED.

**Wellcome Collection** | global, medicine and daily life
- The keyless image API filters by license: a "lagos" search limited to PDM, CC0 and CC BY gave 16 images — [live call](https://api.wellcomecollection.org/catalogue/v2/images?query=lagos&locations.license=pdm,cc-0,cc-by&pageSize=1). **Use** for PDM and CC0, **Check first** for CC BY. Likely covered by another researcher.

**Endangered Archives Programme, British Library** | https://eap.bl.uk | global
- Requests for "commercial, non-academic purposes" go back to the project holder or archival partner, who must get the owners' permission — [reuse policy](https://eap.bl.uk/node/3936) (opened)
- Grant forms license the material to the British Library under CC BY-NC — [copyright form](https://eap.bl.uk/sites/default/files/2025-08/EAP%20Guide_for_Applicants%20R21%20Appendix3%20AccessPermissionCopyright.pdf) (search summary only)
- Verdict: **Skip** for assets, **Research only** for facts.

**Humphrey Winterton Collection of East African Photographs, Northwestern** | https://dc.library.northwestern.edu
- **Trap.** The keyless API labels items "No Copyright - United States", but the same record's `terms_of_use` limits use to research and says "any commercial use of the images from this site is not permitted" — [live API](https://api.dc.library.northwestern.edu/api/v2/search?query=winterton&size=1)
- Verdict: **Skip.** Any rights filter must read `terms_of_use` as well as `rights_statement`.

**American Geographical Society Library, UW-Milwaukee** | https://collections.lib.uwm.edu
- CONTENTdm API, no key: 15,187 Africa records and 51,196 Asia and Middle East records. Sample rights were "In Copyright" or the University of Wisconsin Regents — [collection list](https://collections.lib.uwm.edu/digital/bl/dmwebservices/index.php?q=dmGetCollectionList/json). **Skip** unless an item says otherwise.

### Inferences
- The cheapest gain is adding collection filters to the LOC and Commons connectors, not writing new ones.
- A rights label alone isn't enough. Winterton (terms override the label), Singapore (open list, closed pictures) and QDL (public-domain mark, consent asked) all show the same problem. The script should save both the rights label and the site's terms.
- A work that is public domain at home may still be in copyright in the US, and YouTube is US-based. Commons applies both tests — [Commons rules](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory). Old items are the safest picks from every source here.

### Gaps
- LOC rights pages returned a bot check, so the Matson wording comes from the API record, not the collection page. LOC reported slower performance on the day — [LOC notice](https://www.loc.gov/free-to-use/).
- The Abdul Hamid II albums (Ottoman Empire), Basel Mission Archives and USC's mission photographs were tried, but no usable terms were read.
