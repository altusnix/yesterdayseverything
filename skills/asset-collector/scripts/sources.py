"""The newer archive connectors. references/source-profiles.json has each one's documentation, fields and rights values.

Each search takes the plan's words, and the fields and filters its profile lists, under the names the archive uses.
They keep only public domain, CC0 and "no known restrictions" items, because the channel's image rule allows nothing else from a new archive.
"""
import html
import io
import json
import os
import re
import time
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile

import archives as ar
import net
from archives import ArchiveError, fail, item, joined, phrase, query, text

OPEN_ONLY = ("skip", "it needs a license credit, and the channel's rules take only public domain, CC0 or no known restrictions")


def strict(rights, year=None, kind=""):
    """The usual check, but a Creative Commons license isn't enough."""
    mark = ar.judge(rights, year, kind=kind)
    return OPEN_ONLY if mark[0] == "check" and re.search(ar.LICENSED, text(rights), re.I) else mark


def params(*groups):
    out = {}
    for g in groups:
        out.update(g or {})
    return out


def fits_years(date, years):
    year = ar.year_of(date)
    return not (years and year) or years[0] <= year <= years[1]


def iiif_size(service):
    """Width and height from a IIIF picture's own details page, or 0, 0."""
    try:
        info = ar.fetch_json(service.rstrip("/") + "/info.json", gap=0.3)
        return int(info.get("width") or 0), int(info.get("height") or 0)
    except (ArchiveError, ValueError, AttributeError):
        return 0, 0


def manifest_picture(url):
    """The first picture in a IIIF manifest, as large as it's served. Reads versions 2 and 3."""
    page = ar.fetch_json(url, gap=1)
    try:
        if page.get("sequences"):
            pic = page["sequences"][0]["canvases"][0]["images"][0]["resource"]
        else:
            pic = page["items"][0]["items"][0]["items"][0]["body"]
    except (KeyError, IndexError, TypeError):
        fail("no picture in its manifest")
    pic = pic[0] if isinstance(pic, list) else pic
    service = pic.get("service") or {}
    service = service[0] if isinstance(service, list) and service else service
    base = (service.get("@id") or service.get("id")) if isinstance(service, dict) else None
    if not base:
        return ar.https(pic.get("@id") or pic.get("id")) or fail("no picture in its manifest")
    three = "ImageService3" in str(service.get("type")) or "/image/3" in str(service)
    return f"{ar.https(base).rstrip('/')}/full/{'max' if three else 'full'}/0/default.jpg"


# --- Internet Archive books, catalogs and postcards ---------------------------

IA_LIBRARIES = {"usda-nurseryandseedcatalog", "buildingtechnologyheritagelibrary", "newberrypostcards"}  # a library sets the label, not whoever uploaded it


def search_internet_archive(term, limit, years=None, want="image", fields=None, filters=None):
    """Scanned books, trade catalogs, magazines and postcards. Never film."""
    filters = filters or {}
    kinds = [k for k in ar.every(filters.get("mediatype") or ["texts", "image"]) if k in ("texts", "image")]
    safe = re.sub(r"[^\w\s.'-]", " ", term)
    q = joined([f"({safe})", f"mediatype:({' OR '.join(kinds)})", ar.lucene({k: v for k, v in {**(fields or {}), **filters}.items() if k != "mediatype"})])
    if years:
        q += f" AND date:[{years[0]}-01-01 TO {years[1]}-12-31]"
    out = []
    for d in ar.ask_archive_org(q, limit, ("mediatype", "collection", "possible-copyright-status", "publisher", "access-restricted-item")):
        if str(d.get("access-restricted-item")).lower() == "true":
            continue  # lending copies, which can't be downloaded
        words = [d.get("rights"), d.get("licenseurl"), d.get("possible-copyright-status")]
        year = ar.year_of(d.get("date") or d.get("year"))
        status, why = strict(words, year)
        clear = re.search(r"not[ _]in[ _]copyright|public domain", text(words), re.I)
        if status != "skip":
            if clear and year and year < ar.public_domain_before():
                status, why = "use", f"the library says it's out of copyright, and it's dated {year}"
            elif status == "use" and not set(ar.every(d.get("collection") or [])) & IA_LIBRARIES:
                status, why = "check", "whoever uploaded it chose the label, so confirm it"
            elif clear:
                status, why = "check", "the library says it's out of copyright, but its date doesn't prove that"
        out.append(item(
            "internet-archive", d["identifier"], title=d.get("title"), creator=d.get("creator") or d.get("publisher"), date=d.get("date") or d.get("year"),
            collection="Internet Archive" + (", " + text(d.get("publisher"))[:80] if d.get("publisher") else ""), url="https://archive.org/details/" + d["identifier"],
            thumb="https://archive.org/services/img/" + d["identifier"], kind="document" if d.get("mediatype") == "texts" else "image", rights=words, verdict=(status, why)))
    return out


def internet_archive_file(identifier):
    """The whole scan as a PDF for a book, or the largest picture."""
    page = ar.fetch_json("https://archive.org/metadata/" + urllib.parse.quote(identifier), gap=1)
    texts = (page.get("metadata") or {}).get("mediatype") == "texts"
    files = [f for f in page.get("files") or [] if str(f.get("name", "")).lower().endswith((".pdf",) if texts else (".jpg", ".jpeg", ".png", ".tif", ".tiff")) and f.get("private") != "true"]
    if not files:
        fail("no file to download on its page")
    big = max(files, key=lambda f: (f.get("source") == "original", int(f.get("size") or 0)))
    return f"https://archive.org/download/{urllib.parse.quote(identifier)}/{urllib.parse.quote(big['name'])}"


# --- Museums -------------------------------------------------------------------

def search_met(term, limit, years=None, want="image", fields=None, filters=None):
    found = ar.fetch_json(query("https://collectionapi.metmuseum.org/public/collection/v1.1/search", **params(
        filters, fields, {"hasImages": "true", "isPublicDomain": "true", "dateBegin": years and years[0], "dateEnd": years and years[1], "limit": limit, "q": term})), gap=0.5)
    out = []
    for key in (found.get("objectIDs") or [])[:limit]:
        d = ar.fetch_json(f"https://collectionapi.metmuseum.org/public/collection/v1/objects/{int(key)}", gap=0.5)
        if not d.get("isPublicDomain") or not d.get("primaryImage"):
            continue
        out.append(item("met", key, title=d.get("title"), creator=d.get("artistDisplayName") or d.get("culture"), date=d.get("objectDate"),
                        collection=d.get("repository") or "Metropolitan Museum of Art", url=d.get("objectURL"), thumb=d.get("primaryImageSmall"),
                        file=d.get("primaryImage"), rights="Public domain, CC0 (The Met Open Access)"))
    return out


def search_cleveland(term, limit, years=None, want="image", fields=None, filters=None):
    data = ar.fetch_json(query("https://openaccess-api.clevelandart.org/api/artworks/", **params(
        fields, filters, {"q": term, "has_image": 1, "limit": limit, "created_after": years and years[0], "created_before": years and years[1]})) + "&cc0=1", gap=1)
    out = []
    for d in data.get("data") or []:
        pics = d.get("images") or {}
        big = pics.get("full") or pics.get("print") or pics.get("web") or {}
        out.append(item("cleveland", d["id"], title=d.get("title"), creator=[c.get("description") for c in d.get("creators") or []][:1] or d.get("culture"),
                        date=d.get("creation_date"), collection="The Cleveland Museum of Art", url=d.get("url"), thumb=(pics.get("web") or {}).get("url"),
                        file=big.get("url"), width=big.get("width"), height=big.get("height"), rights=[d.get("share_license_status"), d.get("copyright")]))
    return out


def search_artic(term, limit, years=None, want="image", fields=None, filters=None):
    must = [{"term": {"is_public_domain": True}}, *({"match": {k: v}} for k, vs in {**(fields or {}), **(filters or {})}.items() for v in ar.every(vs))]
    if years:
        must += [{"range": {"date_end": {"gte": years[0]}}}, {"range": {"date_start": {"lte": years[1]}}}]
    ask = {"q": term, "query": {"bool": {"must": must}}, "limit": limit,
           "fields": "id,title,image_id,artist_display,date_display,date_end,is_public_domain,credit_line,thumbnail"}
    data = ar.fetch_json(query("https://api.artic.edu/api/v1/artworks/search", params=json.dumps(ask, separators=(",", ":"))), gap=1)
    out = []
    for d in data.get("data") or []:
        if not d.get("is_public_domain") or not d.get("image_id"):
            continue
        size, base = d.get("thumbnail") or {}, f"https://www.artic.edu/iiif/2/{d['image_id']}/full/"
        wide, high = int(size.get("width") or 0), int(size.get("height") or 0)
        scale = min(1, 1686 / wide) if wide else 0  # the largest size it serves
        out.append(item("artic", d["id"], title=d.get("title"), creator=text(d.get("artist_display")), date=d.get("date_display") or d.get("date_end"),
                        collection="The Art Institute of Chicago", url=f"https://www.artic.edu/artworks/{d['id']}", thumb=base + "843,/0/default.jpg",
                        file=base + (f"{min(wide, 1686)}," if wide else "843,") + "/0/default.jpg", width=wide * scale, height=high * scale, rights="Public domain, CC0"))
    return out


def search_smk(term, limit, years=None, want="image", fields=None, filters=None):
    data = ar.fetch_json(query("https://api.smk.dk/api/v1/art/search/", **params(
        fields, {"keys": term, "filters": "[has_image:true],[public_domain:true]", "offset": 0, "rows": limit * (3 if years else 1), "lang": "en"})), gap=1)
    out = []
    for d in data.get("items") or []:
        made = (d.get("production_date") or [{}])[0]
        if not d.get("public_domain") or not fits_years(made.get("start"), years):
            continue
        out.append(item("smk", d.get("object_number"), title=[t.get("title") for t in d.get("titles") or []][:1] or [n.get("name") for n in d.get("object_names") or []][:1],
                        creator=[p.get("creator") for p in d.get("production") or []][:2], date=made.get("period") or str(made.get("start") or "")[:10],
                        collection="SMK, National Gallery of Denmark", url=urllib.parse.quote(str(d.get("frontend_url") or ""), safe="/:"), thumb=d.get("image_thumbnail"), file=d.get("image_native"),
                        width=d.get("image_width"), height=d.get("image_height"), rights=d.get("rights")))
    return out[:limit]


def search_wellcome(term, limit, years=None, want="image", fields=None, filters=None):
    data = ar.fetch_json(query("https://api.wellcomecollection.org/catalogue/v2/images", **params(
        fields, filters, {"query": term, "locations.license": "pdm,cc-0", "pageSize": limit, "include": "source.contributors",
                          "source.production.dates.from": years and f"{years[0]}-01-01", "source.production.dates.to": years and f"{years[1]}-12-31"})), gap=1)
    out = []
    for d in data.get("results") or []:
        place, about = d.get("thumbnail") or {}, d.get("source") or {}
        base = re.sub(r"/info\.json$", "", str(place.get("url")))
        wide, high = iiif_size(base)
        out.append(item("wellcome", d["id"], title=about.get("title"), creator=[(c.get("agent") or {}).get("label") for c in about.get("contributors") or []][:2],
                        collection="Wellcome Collection", url=f"https://wellcomecollection.org/works/{about.get('id')}/images?id={d['id']}",
                        thumb=base + "/full/!800,800/0/default.jpg", file=base + "/full/full/0/default.jpg", width=wide, height=high,
                        rights=[(place.get("license") or {}).get(k) for k in ("label", "url")]))
    return out


# --- Maps ----------------------------------------------------------------------

def search_usgs_topo(term, limit, years=None, want="image", fields=None, filters=None):
    """Old topographic maps. Words are matched to the map's name, like Muskegon."""
    term = re.sub(r"\s*\b(maps?|topographic|topo|usgs)\b\s*", " ", term, flags=re.I).strip() or term
    data = ar.fetch_json(query("https://tnmaccess.nationalmap.gov/api/v1/products", **params(
        {"datasets": "Historical Topographic Maps"}, filters,
        {"q": term, "max": limit, "start": years and f"{years[0]}-01-01", "end": years and f"{years[1]}-12-31", "dateType": "Publication" if years else None})), gap=1)
    out = []
    for d in (data.get("items") or [])[:limit]:
        out.append(item("usgs-topo", d.get("sourceId"), title=d.get("title"), creator="U.S. Geological Survey", date=d.get("publicationDate"),
                        collection="USGS Historical Topographic Map Collection", url=d.get("metaUrl"), thumb=d.get("previewGraphicURL"),
                        file=(d.get("urls") or {}).get("GeoPDF") or d.get("downloadURL"), kind="document", rights="USGS: public domain. Credit the U.S. Geological Survey"))
    return out


# --- Libraries that share their records but have no search ----------------------

FRESH = 30 * 24 * 3600  # read a collection's records again after a month
MOST_PAGES = 25  # in one go. The next search carries on from there
DC = "{http://purl.org/dc/elements/1.1/}"
OAI = "{http://www.openarchives.org/OAI/2.0/}"
SETS = {  # name: (address of its records, set, who holds it, site terms)
    "indiana-photographs": ("https://indianamemory.contentdm.oclc.org/oai/oai.php", "p16066coll13", "Indiana State Library, Indiana Memory"),
    "indiana-broadsides": ("https://indianamemory.contentdm.oclc.org/oai/oai.php", "p16066coll39", "Indiana State Library, Indiana Memory"),
    "indiana-trade-catalogs": ("https://indianamemory.contentdm.oclc.org/oai/oai.php", "p16066coll6", "Indiana State Library, Indiana Memory"),
    "nist-historic-images": ("https://nistdigitalarchives.contentdm.oclc.org/oai/oai.php", "p16009coll19", "NIST Digital Archives"),
    "nist-silver-bridge": ("https://nistdigitalarchives.contentdm.oclc.org/oai/oai.php", "p16009coll1", "NIST Digital Archives"),
    "army-corps-photographs": ("https://usace.contentdm.oclc.org/oai/oai.php", "p15141coll5", "US Army Corps of Engineers Digital Library"),
    "michigan-presque-isle": ("https://cdm16110.contentdm.oclc.org/oai/oai.php", "presqueisle", "Library of Michigan"),
    "cleveland-photographs": ("https://cplorg.contentdm.oclc.org/oai/oai.php", "p4014coll18", "Cleveland Public Library"),
    "milwaukee-photographs": ("https://content.mpl.org/oai/oai.php", "HstoricPho", "Milwaukee Public Library"),
    "milwaukee-waterways": ("https://content.mpl.org/oai/oai.php", "MilwWaterwa", "Milwaukee Public Library"),
    "newberry-railroad": ("https://collections.carli.illinois.edu/oai/oai.php", "nby_rrlife", "Newberry Library"),
    "newberry-teich-postcards": ("https://collections.carli.illinois.edu/oai/oai.php", "nby_teich", "Newberry Library"),
    "bentley-image-bank": ("https://quod.lib.umich.edu/cgi/o/oai/oai", "dlps:bhl", "Bentley Historical Library, University of Michigan"),
    "clark-maps": ("https://quod.lib.umich.edu/cgi/o/oai/oai", "dlps:clark1ic", "Clark Library, University of Michigan"),
    "michigan-cookbooks": ("https://d.lib.msu.edu/oai", "cookmi", "Michigan State University Libraries"),
}


def oai_record(base, record, holder):
    """One library record as a small row, or None if it's deleted or its rights rule it out."""
    head, about = record.find(OAI + "header"), record.find(OAI + "metadata")
    if head is None or head.get("status") == "deleted" or about is None:
        return None
    got = {}
    for e in about.iter():
        if e.tag.startswith(DC) and (e.text or "").strip():
            kind = e.get("{http://www.w3.org/2001/XMLSchema-instance}type")
            got.setdefault(f"identifier.{kind}" if kind and e.tag == DC + "identifier" else e.tag[len(DC):], []).append(text(e.text))
    dates = [d for d in got.get("date") or [] if ar.year_of(d)]
    # A library often lists the scan's date too, so the earliest year is the one that counts.
    date = min(dates, key=ar.year_of, default="")
    status, _ = strict(got.get("rights"), ar.year_of(date))
    if status == "skip" or not got.get("rights"):
        return None
    key = head.findtext(OAI + "identifier", "").split(":", 2)[-1]
    row = {"key": key, "title": text(got.get("title"))[:240], "creator": text(got.get("creator"))[:200], "date": date, "rights": text(got.get("rights"))[:1200],
           "words": text([got.get(k) for k in ("subject", "coverage", "description")])[:1500], "holder": holder, "url": "", "thumb": "", "file": "", "service": "", "manifest": ""}
    parts = urllib.parse.urlsplit(base)
    site = f"{parts.scheme}://{parts.netloc}"
    links = [i for i in got.get("identifier") or [] if i.startswith("http")]
    if base.endswith("/oai/oai.php"):  # CONTENTdm: collection/number
        alias, _, number = key.partition("/")
        row["url"], row["service"] = f"{site}/digital/collection/{alias}/id/{number}", f"{site}/iiif/2/{alias}:{number}"
    else:
        row["url"] = next((i for i in links if "ark:" in i or "name.umdl" in i), links[0] if links else "")
        row["thumb"], row["manifest"] = text(got.get("identifier.thumbnail")), text(got.get("identifier.iiif"))
    return row


_index = {}


def library_index(name):
    """One collection's usable records, kept on this Mac for a month. A library with no search only offers the whole list."""
    path = net.folder and os.path.join(net.folder, "library-index", name + ".json")
    known = _index.get(name) if not path else None
    if path and os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            known = json.load(f)
    if known and known["done"] and time.time() - known["at"] < FRESH:
        return known["records"]
    if not known or known["done"]:
        known = {"at": time.time(), "done": False, "token": "", "read": 0, "records": []}
    base, group, holder = SETS[name]
    for _ in range(MOST_PAGES):
        ask = query(base, verb="ListRecords", resumptionToken=known["token"]) if known["token"] else query(base, verb="ListRecords", metadataPrefix="oai_dc", set=group)
        try:
            page = ET.fromstring(ar.fetch(ask, gap=2, timeout=120))
        except ET.ParseError:
            fail("the library sent something that isn't its record list")
        problem = page.find(OAI + "error")
        if problem is not None and problem.get("code") != "noRecordsMatch":
            known.update(token="", records=[], read=0)  # an old bookmark has run out, so start again next time
            save_index(path, name, known)
            fail(text(problem.text) or str(problem.get("code")))
        rows = page.iter(OAI + "record")
        for r in rows:
            known["read"] += 1
            row = oai_record(base, r, holder)
            if row:
                known["records"].append(row)
        known["token"] = (page.findtext(f"{OAI}ListRecords/{OAI}resumptionToken") or "").strip()
        known["done"] = not known["token"]
        save_index(path, name, known)  # after each page, so a stop loses nothing
        if known["done"]:
            break
    return known["records"]


def save_index(path, name, known):
    _index[name] = known
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path + ".tmp", "w", encoding="utf-8") as f:
            json.dump(known, f, ensure_ascii=False)
        os.replace(path + ".tmp", path)


def search_libraries(term, limit, years=None, want="image", fields=None, filters=None):
    """Great Lakes and federal libraries. The script reads their record lists once a month and searches its own copy."""
    names = ar.every((filters or {}).get("set") or list(SETS))
    words = [w for w in re.findall(r"\w+", term.lower()) if w not in ("the", "a", "of", "in", "and")]
    asked = {k: [w for v in ar.every(vs) for w in re.findall(r"\w+", v.lower())] for k, vs in (fields or {}).items()}
    hits, problems = [], []
    for name in names:
        try:
            rows = library_index(name)
        except net.Blocked as e:
            problems.append(e)
            continue
        except ArchiveError as e:
            problems.append(e)
            continue
        for r in rows:
            title, more = r["title"].lower(), f"{r['title']} {r['words']} {r['creator']}".lower()
            where = {"title": title, "creator": r["creator"].lower(), "description": r["words"].lower()}
            if not fits_years(r["date"], years) or not all(re.search(rf"\b{re.escape(w.rstrip('s'))}", more) for w in words):
                continue
            if not all(re.search(rf"\b{re.escape(w)}", where[k]) for k, ws in asked.items() for w in ws):
                continue
            hits.append((-sum(w.rstrip("s") in title for w in words), len(hits), name, r))
    if problems and not hits:
        raise problems[0]
    out = []
    for _, _, name, r in sorted(hits, key=lambda h: h[:2])[:limit]:
        wide, high = iiif_size(r["service"]) if r["service"] else (0, 0)
        out.append(item("libraries", f"{name}/{r['key']}", title=r["title"], creator=r["creator"], date=r["date"], collection=r["holder"], url=r["url"],
                        thumb=f"{r['service']}/full/!800,800/0/default.jpg" if r["service"] else r["thumb"], file=f"{r['service']}/full/full/0/default.jpg" if r["service"] else "",
                        width=wide, height=high, manifest=r["manifest"], rights=r["rights"]))
    return out


# --- US state and medical libraries ---------------------------------------------

def search_digital_commonwealth(term, limit, years=None, want="image", fields=None, filters=None):
    ask = {"q": term, "per_page": limit * (3 if years else 1), "f[reuse_allowed_ssi][]": "no restrictions", **{f"f[{k}][]": v for k, v in (filters or {}).items()}}
    data = ar.fetch_json(query("https://www.digitalcommonwealth.org/search.json", **ask), gap=5)
    out = []
    for row in data.get("data") or []:
        d = row.get("attributes") or {}
        date = str(d.get("date_start_dtsi") or "")[:10]
        if not fits_years(date, years):
            continue
        pic = d.get("exemplary_image_ssi")
        base = f"https://iiif.digitalcommonwealth.org/iiif/2/{urllib.parse.quote(pic)}" if pic and d.get("hosting_status_ssi") == "hosted" else ""
        wide, high = iiif_size(base) if base and len(out) < limit else (0, 0)
        rights = [d.get("rights_ss"), d.get("license_ss"), d.get("rightsstatement_uri_ss")]
        out.append(item("digital-commonwealth", row.get("id"), title=d.get("title_info_primary_tsi"), creator=(d.get("name_tsim") or [])[:2], date=text(d.get("date_tsim")) or date,
                        collection=text(d.get("institution_name_ssi")) or "Digital Commonwealth", url=f"https://www.digitalcommonwealth.org/search/{row.get('id')}",
                        thumb=base and base + "/full/!800,800/0/default.jpg", file=base and base + "/full/full/0/default.jpg", width=wide, height=high,
                        rights=rights, verdict=strict(rights)))
    return out[:limit]


def search_digital_georgia(term, limit, years=None, want="image", fields=None, filters=None):
    ask = {"q": term, "per_page": limit, "api_version": 2, "f[rights_facet][]": "http://rightsstatements.org/vocab/NoC-US/1.0/", **(fields or {}),
           **{f"f[{k}][]": v for k, v in (filters or {}).items()}}
    if years:
        ask.update({"range[year_facet][begin]": years[0], "range[year_facet][end]": years[1]})
    data = ar.fetch_json(query("https://dlg.usg.edu/records.json", **ask), gap=1)
    out = []
    for d in ((data.get("response") or {}).get("docs") or [])[:limit]:
        film = any(re.search("moving|sound", str(t), re.I) for t in d.get("dcterms_type") or [])
        if film:
            continue
        file = ""
        if d.get("iiif_manifest_url_ss"):
            try:
                file = manifest_picture(d["iiif_manifest_url_ss"])
            except ArchiveError:
                pass
        base = re.sub(r"/full/(full|max)/0/default\.jpg$", "", file)
        wide, high = iiif_size(base) if base != file else (0, 0)
        out.append(item("digital-georgia", d.get("id"), title=d.get("title"), creator=d.get("dcterms_creator"), date=(d.get("dc_date") or [""])[0],
                        collection=text(d.get("dcterms_provenance")) or "Digital Library of Georgia", url=(d.get("edm_is_shown_at") or [""])[0],
                        thumb=f"{base}/full/!800,800/0/default.jpg" if base != file else "", file=file, width=wide, height=high,
                        kind="document" if "Text" in (d.get("dcterms_type") or []) else "image", rights=[d.get("dc_right"), d.get("dlg_local_right")]))
    return out


def search_nlm(term, limit, years=None, want="image", fields=None, filters=None):
    """The National Library of Medicine: medical pictures, posters and books. Never film."""
    kinds = params({"dc:format": "Still image"}, filters)
    q = joined([f"({term})", *(f"{k}:{phrase(v)}" for k, vs in {**(fields or {}), **kinds}.items() for v in ar.every(vs)), 'dc:rights:"public domain"'])
    try:
        page = ET.fromstring(ar.fetch(query("https://wsearch.nlm.nih.gov/ws/query", db="digitalCollections", term=q, retmax=limit * (3 if years else 1)), gap=1))
    except ET.ParseError:
        fail("the library sent something that isn't its result list")
    out = []
    for d in page.iter("document"):
        got = {}
        for c in d.iter("content"):
            got.setdefault(c.get("name", "").replace(".", ":").split(":")[-1], []).append(text(html.unescape(c.text or "")))
        if re.search(r"motion picture|moving|video|film", text([got.get("format"), got.get("type")]), re.I) or not fits_years(got.get("date"), years):
            continue
        out.append(item("nlm", d.get("url", "").rstrip("/").split("/")[-1], title=(got.get("title") or [""])[0], creator=(got.get("creator") or [])[:2], date=(got.get("date") or [""])[0],
                        collection="National Library of Medicine", url=d.get("url"), kind="document" if "Text" in (got.get("format") or []) else "image", rights=got.get("rights")))
    return out[:limit]


# --- Other countries -------------------------------------------------------------

def search_japan(term, limit, years=None, want="image", fields=None, filters=None):
    found = []
    for right in ar.every((filters or {}).get("f-rights") or ["pdm", "cc0"]):  # one license at a time, which is how its guide shows it
        data = ar.fetch_json(query("https://jpsearch.go.jp/api/item/search/jps-cross", **params(
            {"f-contents": "image"}, filters, {"keyword": term, "f-rights": right, "size": limit * (3 if years else 1), "from": 0})), gap=2)
        found += data.get("list") or []
    out = []
    for d in found:
        c = d.get("common") or {}
        date = text(c.get("temporal") or c.get("date"))
        if not fits_years(date, years):
            continue
        thumbs = c.get("thumbnailUrl") or []
        right = {"pdm": "Public Domain Mark", "cc0": "CC0"}.get(c.get("contentsRightsType"), text(c.get("contentsRightsType")))
        out.append(item("japan-search", d.get("id"), title=[c.get("title"), c.get("titleEn")], creator=c.get("contributor"), date=date,
                        collection=f"Japan Search, {text(c.get('provider')) or text(c.get('database'))}", url=c.get("linkUrl") or f"https://jpsearch.go.jp/item/{d.get('id')}",
                        thumb=thumbs[0] if isinstance(thumbs, list) and thumbs else thumbs if isinstance(thumbs, str) else "", manifest=c.get("iiifUrl"), rights=right))
    return out[:limit]


PRES = "{http://kulturarvsdata.se/presentation#}"
SOCH_LICENSE = {"pdmark": "Public Domain Mark", "cc0": "CC0"}


def search_sweden(term, limit, years=None, want="image", fields=None, filters=None):
    """Swedish museums and archives, through K-samsök. Swedish words work best."""
    asked = {"itemType": "foto", **(fields or {}), **(filters or {})}
    licenses = ar.every(asked.pop("mediaLicense", ["pdmark", "cc0"]))
    found = []
    for name in licenses:
        q = joined([f"text={phrase(term)}", *(f"{k}={phrase(v)}" for k, vs in asked.items() for v in ar.every(vs)),
                    f'mediaLicense="http://kulturarvsdata.se/resurser/license#{name}"', years and f"create_fromTime<={years[1]} AND create_toTime>={years[0]}"])
        try:
            page = ET.fromstring(ar.fetch(query("https://kulturarvsdata.se/ksamsok/api", method="search", version="1.1", hitsPerPage=limit, startRecord=1, query=q), gap=1))
        except ET.ParseError:
            fail("K-samsök sent something that isn't its result list")
        if page.findtext("error"):
            fail(page.findtext("error"))
        found += page.iter("record")
    out = []
    for r in found:
        p = next(r.iter(PRES + "item"), None)
        pic = next(r.iter(PRES + "image"), None)
        if p is None or pic is None:
            continue
        files = {s.get("type"): s.text for s in pic.iter(PRES + "src")}
        license_ = text(pic.findtext(PRES + "mediaLicense")).split("#")[-1].lower()
        made = [text(c.findtext(PRES + "timeLabel")) for c in p.iter(PRES + "context") if c.findtext(PRES + "timeLabel")]
        about, label = text(p.findtext(PRES + "description")), text(p.findtext(PRES + "itemLabel"))
        out.append(item("sweden", text(p.findtext(PRES + "entityUri")).replace("http://kulturarvsdata.se/", ""), title=f"{label}: {about}" if about and about != label else label or about,
                        creator=pic.findtext(PRES + "byline"), date=(made or [""])[0], collection=f"{text(p.findtext(PRES + 'organization'))}, Sweden",
                        url=p.findtext(PRES + "entityUri"), thumb=files.get("lowres") or files.get("thumbnail"), file=files.get("highres") or files.get("lowres"),
                        rights=SOCH_LICENSE.get(license_, license_)))
    return out[:limit]


def search_norway(term, limit, years=None, want="image", fields=None, filters=None):
    """Pictures from the National Library of Norway. Norwegian words work best."""
    narrow = ["mediatype:bilder", "contentClasses:publicdomain", *(f"{k}:{v}" for k, vs in {**(fields or {}), **(filters or {})}.items() for v in ar.every(vs))]
    data = ar.fetch_json(query("https://api.nb.no/catalog/v1/items", q=term, size=limit * (3 if years else 1), searchType="FIELD_RESTRICTED_SEARCH", filter=narrow), gap=1)
    out = []
    for d in (data.get("_embedded") or {}).get("items") or []:
        about, access = d.get("metadata") or {}, d.get("accessInfo") or {}
        date = text((about.get("originInfo") or {}).get("issued") or (about.get("originInfo") or {}).get("created"))
        if not access.get("isPublicDomain") or not fits_years(date, years):
            continue
        urn = (about.get("identifiers") or {}).get("urn")
        base = f"https://www.nb.no/services/image/resolver/{urn}" if urn else ""
        wide, high = iiif_size(base) if base and len(out) < limit else (0, 0)
        out.append(item("norway", d.get("id"), title=about.get("title"), creator=about.get("creators"), date=date, collection="National Library of Norway",
                        url=f"https://www.nb.no/items/{urn}" if urn else "", thumb=base and base + "/full/0,800/0/native.jpg", file=base and base + "/full/full/0/native.jpg",
                        width=wide, height=high, rights="Public domain" if access.get("license") == "publicdomain" else access.get("license")))
    return out[:limit]


# --- Sounds, graphics and textures ------------------------------------------------

def search_gbif(term, limit, years=None, want="sounds", fields=None, filters=None):
    """Modern field recordings of animals and birds. Only CC0."""
    data = ar.fetch_json(query("https://api.gbif.org/v1/occurrence/search", **params(
        fields, filters, {"q": term, "mediaType": "Sound", "license": "CC0_1_0", "limit": limit, "year": years and f"{years[0]},{years[1]}"})), gap=1)
    out = []
    for d in data.get("results") or []:
        m = next((m for m in d.get("media") or [] if m.get("type") == "Sound" and m.get("identifier")), None)
        if not m:
            continue
        rights = m.get("license") or ""  # the recording's own license, not the record's
        name = " ".join(x for x in (d.get("vernacularName"), d.get("scientificName")) if x)
        out.append(item("gbif", d.get("key"), title=f"{name}, modern field recording", creator=m.get("rightsHolder") or m.get("creator") or d.get("recordedBy"), date=str(d.get("eventDate") or "")[:10],
                        collection=f"GBIF, {d.get('datasetName') or d.get('institutionCode') or 'field recordings'}", url=m.get("references") or f"https://www.gbif.org/occurrence/{d.get('key')}",
                        file=m["identifier"], kind="sound", rights=rights, verdict=strict(rights)))
    return out


FREE_ICONS = {"CC0-1.0": "use", "Unlicense": "use", "MIT": "check", "Apache-2.0": "check", "ISC": "check", "OFL-1.1": "check", "CC-BY-3.0": "check", "CC-BY-4.0": "check"}


def search_iconify(term, limit, years=None, want="graphics", fields=None, filters=None):
    """Icons from many open sets. Brand logos are left out."""
    data = ar.fetch_json(query("https://api.iconify.design/search", **params(filters, {"query": term, "limit": max(32, limit)})), gap=0.5)
    out = []
    for name in data.get("icons") or []:
        prefix, _, icon = name.partition(":")
        about = (data.get("collections") or {}).get(prefix) or {}
        right = about.get("license") or {}
        mark = FREE_ICONS.get(right.get("spdx"))
        if not mark or re.search(r"logo|brand|flag", f"{about.get('category')} {about.get('name')}", re.I):
            continue
        svg = f"https://api.iconify.design/{prefix}/{icon}.svg?height=1024"
        out.append(item("iconify", name, title=f"{icon.replace('-', ' ')} icon", creator=(about.get("author") or {}).get("name"), collection=f"Iconify, {about.get('name')}",
                        url=f"https://icon-sets.iconify.design/{prefix}/{icon}/", thumb=svg, file=svg, kind="graphic", rights=f"{right.get('title')}. {right.get('url') or ''}",
                        verdict=("use", "the icon set is CC0") if mark == "use" else ("check", f"free for commercial use under {right.get('title')}, which keeps its notice or credit")))
        if len(out) == limit:
            break
    return out


def search_ambientcg(term, limit, years=None, want="graphics", fields=None, filters=None):
    data = ar.fetch_json(query("https://ambientcg.com/api/v3/assets", **params(
        {"type": "material"}, filters, {"q": term, "limit": limit, "include": "title,url,downloads,thumbnails"})), gap=1)
    out = []
    for d in data.get("assets") or []:
        files = {f.get("attributes"): f.get("url") for f in d.get("downloads") or []}
        out.append(item("ambientcg", d["id"], title=f"{d.get('title')} texture", creator="ambientCG", collection="ambientCG", url=d.get("url"),
                        thumb=(d.get("thumbnails") or {}).get("512-JPG-FFFFFF"), file=files.get("4K-JPG") or files.get("2K-JPG") or files.get("1K-JPG"),
                        width=4096 if files.get("4K-JPG") else 0, height=4096 if files.get("4K-JPG") else 0, kind="graphic", rights="CC0 1.0 Universal"))
    return out


def search_polyhaven(term, limit, years=None, want="graphics", fields=None, filters=None):
    data = ar.fetch_json(query("https://api.polyhaven.com/search", **params({"t": "textures"}, filters, {"q": term.strip().lower(), "limit": limit})), gap=1)
    out = []
    for key in [str(d["slug"]) for d in data.get("results") or [] if d.get("slug")][:limit]:  # the search gives only names
        d = ar.fetch_json(f"https://api.polyhaven.com/info/{urllib.parse.quote(key)}", gap=1)
        size = d.get("max_resolution") or [0, 0]
        out.append(item("polyhaven", key, title=f"{d.get('name') or key} texture", creator=list(d.get("authors") or {}), collection="Poly Haven", url=f"https://polyhaven.com/a/{key}",
                        thumb=d.get("thumbnail_url"), width=size[0], height=size[1], kind="graphic", rights="CC0"))
    return out


def polyhaven_file(key):
    files = ar.fetch_json(f"https://api.polyhaven.com/files/{urllib.parse.quote(key)}", gap=1)
    sizes = files.get("Diffuse") or files.get("diffuse") or {}
    best = max((s for s in sizes if (sizes[s].get("jpg") or {}).get("url") and s != "16k"), key=lambda s: int(re.sub(r"\D", "", s) or 0), default=None)
    return sizes[best]["jpg"]["url"] if best else fail("no JPG on its page")


def unpack(data):
    """The color picture from a texture's zip file. Anything else comes back as it is."""
    if data[:4] != b"PK\x03\x04":
        return data
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            name = next(i for i in z.infolist() if re.search(r"_Color\.(jpg|png)$", i.filename) and i.file_size < 200_000_000)
            return z.read(name)
    except (zipfile.BadZipFile, StopIteration):
        return data


# --- Sources that need a free key ---------------------------------------------------

def search_govinfo(term, limit, years=None, want="image", fields=None, filters=None):
    """Congress reports, hearings and other federal documents."""
    key = ar.key_for("DATA_GOV_API_KEY", "GovInfo")
    words = joined([term, *(f"{k}:({v})" for k, vs in {**(fields or {}), **(filters or {})}.items() for v in ar.every(vs))], " ")
    ask = {"query": words, "pageSize": str(limit * (3 if years else 1)), "offsetMark": "*", "sorts": [{"field": "score", "sortOrder": "DESC"}], "historical": True}
    data = ar.fetch_json("https://api.govinfo.gov/search", gap=1, header=f"Content-Type: application/json\nX-Api-Key: {key}", body=json.dumps(ask))
    out = []
    for d in data.get("results") or []:
        if not fits_years(d.get("dateIssued"), years):
            continue
        page = "/".join(x for x in (d.get("packageId"), d.get("granuleId")) if x)
        out.append(item("govinfo", page, title=d.get("title"), creator=d.get("governmentAuthor"), date=d.get("dateIssued"), collection=f"GovInfo, {d.get('collectionCode') or 'federal documents'}",
                        url=f"https://www.govinfo.gov/app/details/{page}", kind="document", rights="US government publication. Material from outside the government stays protected",
                        verdict=("check", "federal work is free to use, but pictures and exhibits inside can belong to someone else")))
    return out[:limit]


_token = {}


def openverse_token():
    who, secret = ar.key_for("OPENVERSE_CLIENT_ID", "Openverse"), ar.key_for("OPENVERSE_CLIENT_SECRET", "Openverse")
    if _token.get("until", 0) < time.time():
        said = ar.fetch_json("https://api.openverse.org/v1/auth_tokens/token/", gap=1, header="Content-Type: application/x-www-form-urlencoded",
                             body=urllib.parse.urlencode({"grant_type": "client_credentials", "client_id": who, "client_secret": secret}))
        _token.update(value=said.get("access_token") or fail("Openverse gave no sign-in token"), until=time.time() + int(said.get("expires_in") or 3600) - 60)
    return _token["value"]


STOCK = {"stocksnap", "wordpress", "rawpixel", "nappy"}  # modern stock photos, so they're only ever filler


def search_openverse(term, limit, years=None, want="image", fields=None, filters=None):
    sound = want == "sounds"
    ask = params({"category": "illustration"} if want == "graphics" else {}, {k: ",".join(ar.every(v)) for k, v in (filters or {}).items()},
                 {"q": term[:200], "license": "cc0,pdm", "page_size": min(20, limit)})
    data = ar.fetch_json(query(f"https://api.openverse.org/v1/{'audio' if sound else 'images'}/", **ask), gap=1, header="Authorization: Bearer " + openverse_token())
    out = []
    for d in data.get("results") or []:
        if d.get("category") == "music":  # the channel's music comes from elsewhere. Sound effects often have no category, so they can't be asked for by name
            continue
        stock = d.get("source") in STOCK and want == "image"
        out.append(item("openverse", d.get("id"), title=("Filler: " if stock else "") + text(d.get("title")), creator=d.get("creator"), collection=f"{d.get('source')}, through Openverse",
                        url=d.get("foreign_landing_url"), thumb=d.get("thumbnail") if not sound else "", file=d.get("url"), width=d.get("width"), height=d.get("height"),
                        seconds=(d.get("duration") or 0) / 1000, kind=ar.KINDS[want], rights=[d.get("license"), d.get("license_url")],
                        verdict=("check", "Openverse copies its labels from other sites, so confirm the license on the source page")))
    return out


def search_europeana(term, limit, years=None, want="image", fields=None, filters=None):
    ask = params(filters, {"query": joined([f"({term})", *(f"{k}:{phrase(v)}" for k, vs in (fields or {}).items() for v in ar.every(vs))]), "reusability": "open", "media": "true", "thumbnail": "true",
                           "rows": min(100, limit * 3), "profile": "rich", "qf": ["TYPE:IMAGE", *([f"YEAR:[{years[0]} TO {years[1]}]"] if years else []), *ar.every((filters or {}).get("qf") or [])]})
    data = ar.fetch_json(query("https://api.europeana.eu/record/v2/search.json", **ask), gap=1, header="X-Api-Key: " + ar.key_for("EUROPEANA_API_KEY", "Europeana"))
    out = []
    for d in data.get("items") or []:
        rights = d.get("rights")
        out.append(item("europeana", str(d.get("id")).strip("/"), title=(d.get("title") or [""])[0], creator=(d.get("dcCreator") or [])[:1], date=(d.get("year") or [""])[0],
                        collection=f"{text((d.get('dataProvider') or [''])[0])}, through Europeana", url=(d.get("edmIsShownAt") or [d.get("guid")])[0], thumb=(d.get("edmPreview") or [""])[0],
                        file=(d.get("edmIsShownBy") or [""])[0], rights=rights, verdict=strict(rights)))
    return ([i for i in out if i["status"] != "skip"] or out)[:limit]


# --- Was a copyright renewed? ---------------------------------------------------------

NYPL = "https://raw.githubusercontent.com/NYPL/cce-renewals/master/data/"


def renewals(title, year):
    """Renewals of a title first published 1931 to 1963, from the New York Public Library's copies of the Copyright Office's lists. Evidence, not proof."""
    want = [w for w in re.findall(r"\w+", title.lower()) if w not in ("the", "a", "an", "of", "and")]
    out = []
    for y in (year + 27, year + 28, year + 29):  # renewed in the 28th year, and listed then or the year after
        if not 1950 <= y <= 1991:
            continue
        name = f"{y}-from-db.tsv" if y >= 1978 else f"{y}-14A.tsv" if y == 1950 else f"{y}-1A.tsv" if y <= 1953 else f"{y}-1.tsv"
        rows = ar.fetch(NYPL + name, gap=1, timeout=120, tries=2).split("\n")
        head = rows[0].rstrip("\r").split("\t")
        for line in rows[1:]:
            r = dict(zip(head, line.rstrip("\r").split("\t")))
            has = re.findall(r"\w+", (r.get("title") or "").lower())
            if want and all(w in has for w in want):
                out.append({"title": text(r.get("title")), "author": text(r.get("author")), "registered": r.get("odat") or "", "renewed": r.get("rdat") or "", "id": r.get("id") or "", "list": name})
    return out


NEW = {
    "internet-archive": (search_internet_archive, {"image"}), "met": (search_met, {"image"}), "cleveland": (search_cleveland, {"image"}), "artic": (search_artic, {"image"}),
    "smk": (search_smk, {"image"}), "usgs-topo": (search_usgs_topo, {"image"}), "libraries": (search_libraries, {"image"}),
    "digital-commonwealth": (search_digital_commonwealth, {"image"}), "digital-georgia": (search_digital_georgia, {"image"}), "nlm": (search_nlm, {"image"}),
    "wellcome": (search_wellcome, {"image"}), "iconify": (search_iconify, {"graphics"}), "japan-search": (search_japan, {"image"}), "sweden": (search_sweden, {"image"}),
    "norway": (search_norway, {"image"}), "gbif": (search_gbif, {"sounds"}), "ambientcg": (search_ambientcg, {"graphics"}), "polyhaven": (search_polyhaven, {"graphics"}),
    "govinfo": (search_govinfo, {"image"}), "openverse": (search_openverse, {"image", "graphics", "sounds"}), "europeana": (search_europeana, {"image"}),
}
ar.SEARCHES.update({n: s for n, (s, _) in NEW.items()})
ar.HOLDS.update({n: h for n, (_, h) in NEW.items()})
FILES = {"internet-archive": internet_archive_file, "polyhaven": polyhaven_file}  # a full file that takes a second lookup
