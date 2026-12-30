"""Archive searches and the rights check. Standard library only, plus the curl command."""
import datetime
import html
import itertools
import json
import os
import re
import struct
import subprocess
import time
import urllib.parse

AGENT = "archive-asset-collector/1.0"
_last = {}


class ArchiveError(Exception):
    pass


class NoKey(ArchiveError):
    """The archive needs a free key that isn't in .env yet."""


def fetch(url, group="", gap=0.0, timeout=60, binary=False, part=None, retry=True, header=""):
    """GET with curl. `gap` is the least number of seconds between calls in one group. `part` is a byte range, like (0, 999)."""
    url = urllib.parse.quote(url, safe="%/:=&?~#+!$,;'@()*[]")
    wait = _last.get(group, 0) + gap - time.time()
    if gap and wait > 0:
        time.sleep(wait)
    _last[group] = time.time()
    done = subprocess.run(
        ["curl", "-sSL", "--proto", "=https,http", "--max-time", str(timeout), "-A", AGENT,
         *(["-r", f"{part[0]}-{part[1]}"] if part else []), *(["-H", "@-"] if header else []),
         "-w", "\n%{http_code} %header{retry-after}", "--", url],
        input=header.encode(), capture_output=True)  # a key sent as a header goes in quietly, not on the command line
    if done.returncode in (52, 56, 92) and retry:  # the connection dropped partway
        time.sleep(5)
        return fetch(url, group, gap, timeout, binary, part, False, header)
    if done.returncode:
        raise ArchiveError(done.stderr.decode("utf-8", "replace").strip()[:200] or "no answer")
    body, _, tail = done.stdout.rpartition(b"\n")
    code, _, later = tail.decode("ascii", "replace").partition(" ")
    if code in ("429", "502", "503", "504") and retry:  # busy: wait as long as it asks, once
        wait = int(later) if later.strip().isdigit() else 10
        if wait <= 90:
            time.sleep(wait + 1)
            return fetch(url, group, gap, timeout, binary, part, False, header)
    if code not in ("200", "206"):
        raise ArchiveError(f"HTTP {code}" + (", too many requests. Try again later" if code == "429" else ""))
    return body if binary else body.decode("utf-8", "replace")


def fetch_json(url, **kw):
    for last in (False, True):
        try:
            data = json.loads(fetch(url, **kw))
        except json.JSONDecodeError:
            raise ArchiveError("the archive sent a page instead of results, so it may be busy or blocking")
        # Commons reports "too busy" as a normal answer. Without this it would count as finding nothing.
        problem = data.get("error") if isinstance(data, dict) else None
        if not problem:
            return data
        if last:
            raise ArchiveError(text(problem.get("info") if isinstance(problem, dict) else problem)[:160])
        time.sleep(10)


def query(base, **params):
    return base + "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None}, doseq=True)


def text(value):
    """Flatten lists and HTML from archive records into one plain line."""
    if isinstance(value, (list, tuple)):
        return "; ".join(t for t in map(text, value) if t)
    if isinstance(value, dict):
        return text(list(value.values()))
    clean = html.unescape(re.sub(r"<[^>]+>", " ", str(value if value is not None else "")))
    return re.sub(r"\s+", " ", clean).strip()


def https(url):
    url = str(url or "")
    if url.startswith("//"):
        return "https:" + url
    return re.sub(r"^http://", "https://", url)


def year_of(value):
    found = re.search(r"\b(1[5-9]\d\d|20\d\d)\b", text(value))
    return int(found.group(1)) if found else None


# --- Rights -----------------------------------------------------------------

def public_domain_before(today=None):
    """US works published before this year are public domain. 2026 gives 1931."""
    return (today or datetime.date.today()).year - 95


SKIP = [
    (r"\bnon-?commercial|\b(by-)?nc(-|\b)", "noncommercial only"),
    (r"no-?\s?deriv|\bnd\b|-nd(-|\b)", "no changes allowed"),
    (r"editorial use only", "editorial use only"),
    (r"all rights reserved", "all rights reserved"),
    (r"rightsstatements\.org/\w+/inc", "in copyright"),
]
USE = r"public\s?domain|\bcc0\b|no known (copyright )?restriction|no known copyright|publicdomain/(mark|zero)|\bpd-|u\.?s\.? government work|rightsstatements\.org/\w+/(noc-us|nkc)\b"
DOUBT = r"not (in the )?public domain|may be (restricted|protected)|might be|rights status not evaluated|unless otherwise|except"
LICENSED = r"\bcc[ -]by|creativecommons\.org/licenses/by"


def judge(rights, year=None, today=None):
    """Turn an archive's own wording into use, check or skip, with the reason."""
    words = text(rights).lower()
    for pattern, why in SKIP:
        if re.search(pattern, words):
            return "skip", why
    if re.search(USE, words) and not re.search(DOUBT, words):
        return "use", "the archive marks it free to use"
    if re.search(LICENSED, words):
        return "check", "commercial use allowed with credit"
    if re.search(r"rights? (are |is )?unknown|undetermined|copyright not evaluated", words):
        return "skip", "rights unknown"
    if not words:
        return "check", "no rights line in the search result, so open the item page"
    if year and year < public_domain_before(today):
        return "check", f"dated {year}, but confirm it was published then"
    return "check", "rights wording is unclear"


def item(archive, key, **f):
    kind = f.get("kind", "image")
    year = year_of(f.get("date"))
    status, why = f.pop("verdict", None) or judge(f.get("rights"), year)
    return {
        "uid": f"{archive}:{key}", "archive": archive, "title": text(f.get("title"))[:240] or "Untitled",
        "creator": text(f.get("creator"))[:200], "date": re.sub(r"^(\d{4})-01-01(T.*)?$", r"\1", text(f.get("date"))[:80]), "year": year,
        "collection": text(f.get("collection"))[:200], "url": https(f.get("url")), "thumb": https(f.get("thumb")),
        "file": https(f.get("file")), "width": int(f.get("width") or 0), "height": int(f.get("height") or 0),
        "seconds": round(float(f.get("seconds") or 0)), "kind": kind, "rights": text(f.get("rights"))[:1200], "status": status, "why": why,
    }


def measure(data, more=None):
    """Width and height from the first bytes of a picture, or 0, 0. `more(start, end)` reads further into the file."""
    try:
        if data[:8] == b"\x89PNG\r\n\x1a\n":
            return struct.unpack(">II", data[16:24])
        if data[:4] == b"GIF8":
            return struct.unpack("<HH", data[6:10])
        if data[:2] == b"\xff\xd8":
            at = 2
            while at < len(data):
                if data[at] != 0xFF:
                    return 0, 0
                mark = data[at + 1]
                if mark == 0xFF:
                    at += 1
                    continue
                if 0xC0 <= mark <= 0xCF and mark not in (0xC4, 0xC8, 0xCC):
                    h, w = struct.unpack(">HH", data[at + 5:at + 9])
                    return w, h
                at += 2 + struct.unpack(">H", data[at + 2:at + 4])[0]
        if data[:4] in (b"II*\x00", b"MM\x00*"):
            e = "<" if data[:2] == b"II" else ">"
            at, size = struct.unpack(e + "I", data[4:8])[0], {}
            if more and at + 2000 > len(data):  # a TIF can keep its details at the very end
                data, at = more(at, at + 1999), 0
            for i in range(struct.unpack(e + "H", data[at:at + 2])[0]):
                row = data[at + 2 + i * 12:at + 14 + i * 12]
                tag, kind = struct.unpack(e + "HH", row[:4])
                if tag in (256, 257):
                    size[tag] = struct.unpack(e + ("H" if kind == 3 else "I"), row[8:10] if kind == 3 else row[8:12])[0]
            return size.get(256, 0), size.get(257, 0)
    except (struct.error, IndexError):
        pass
    return 0, 0


# --- Automatic archives -----------------------------------------------------

KINDS = {"image": "image", "film": "video", "graphics": "graphic", "sounds": "sound"}
COMMONS_TYPES = {"image": "bitmap", "film": "video", "graphics": "drawing", "sounds": "audio"}
LOC_GAP = 3.3  # keeps under 20 a minute


def loc_file(resources):
    """The largest picture or film on a Library of Congress item page, and a medium one for the preview."""
    best, medium, master = ("", 0, 0, "image"), "", ("", 0)
    for res in resources or []:
        for group in res.get("files") or []:
            for f in group if isinstance(group, list) else [group]:
                mime, url = f.get("mimetype") or "", f.get("url") or ""
                w, h = int(f.get("width") or 0), int(f.get("height") or 0)
                if not url:
                    continue
                if mime.startswith("video/mp4"):
                    return url, w, h, "video", ""
                if mime == "image/tiff" and not w * h and int(f.get("size") or 0) > master[1]:
                    master = (url, int(f.get("size") or 0))
                if mime in ("image/jpeg", "image/tiff", "image/png", "image/gif"):
                    # Same size in two formats: a JPEG opens everywhere.
                    if w * h > best[1] * best[2] or not best[0] or (w * h == best[1] * best[2] and mime == "image/jpeg"):
                        best = (url, w, h, "image")
                    if mime == "image/jpeg" and 400 <= max(w, h) <= 1100 and not medium:
                        medium = url
        if best[0] or master[0]:
            break  # later pages of the same item, such as the backs of prints
    if master[0]:  # the archive doesn't list the size of its master scans, so read it from the file
        try:
            def read(start, end):
                return fetch(master[0], group="tile", gap=0.3, timeout=30, binary=True, part=(start, end))

            w, h = measure(read(0, 4095), read)
            if w * h > best[1] * best[2]:
                best = (master[0], w, h, "image")
        except ArchiveError:
            pass
    return (*best, medium)


def preview(images):
    """The first preview at least 400 pixels long, from links that end like #h=512&w=640."""
    images = [i for i in images or [] if isinstance(i, str) and "/text-services/" not in i and ".svg" not in i]

    def longest(url):
        return max([int(n) for n in re.findall(r"[hw]=(\d+)", url.partition("#")[2])] or [0])

    return next((i for i in images if longest(i) >= 400), images[-1] if images else "")


def loc_collection(rec, row):
    """"Library of Congress, Prints and Photographs Division", without the address or catalog names."""
    where = re.sub(r"\b(the )?library of congress\b|\bwashington, d\.?c\.?.*", "", text(rec.get("repository")), flags=re.I).strip(" ,;")
    if not where:
        parts = row.get("partof") or []
        parts = [text(p) for p in (parts if isinstance(parts, list) else [parts])]
        where = next((p.capitalize() for p in parts if not re.search(r"catalog|library of congress|high demand|prints and photo", p, re.I)), "")
    return "Library of Congress" + (", " + where[:100] if where else "")


def loc_item(row):
    """Search results leave out the rights line, so read the item's own page."""
    page = fetch_json(query(https(row["id"]).split("?")[0], fo="json"), group="loc", gap=LOC_GAP)
    rec = page.get("item") or {}
    url, w, h, kind, medium = loc_file(page.get("resources"))
    images = row.get("image_url") or rec.get("image_url")
    rights = rec.get("rights_information") or rec.get("rights_advisory") or rec.get("rights") or row.get("rights")
    return item(
        "loc", https(row["id"]).rstrip("/").split("/")[-1], title=row.get("title") or rec.get("title"),
        creator=rec.get("contributor_names") or row.get("contributor"), date=row.get("date") or rec.get("date"),
        collection=loc_collection(rec, row),
        url=row["id"], thumb=medium or preview(images), file=url or preview(images),
        width=w, height=h, kind=kind, rights=rights)


def search_loc(term, limit, years=None, want="image"):
    film, dates = want == "film", f"{years[0]}/{years[1]}" if years else None
    # Early and historic films. The wider film search is mostly recent talks and interviews with living people.
    urls = ["https://www.loc.gov/collections/national-screening-room/"] if film else ["https://www.loc.gov/photos/"]
    if not film and re.search(r"\b(map|chart|plan|bird)", term, re.I):
        urls.insert(0, "https://www.loc.gov/maps/")
        term = re.sub(r"\s*\bmaps?\b\s*", " ", term, flags=re.I).strip() or term
    rows = []
    for u in urls:
        data = fetch_json(query(u, q=term, fo="json", c=limit, at="results", dates=dates,
                                fa=None if film else "online-format:image"), group="loc", gap=LOC_GAP)
        rows.append([r for r in data.get("results") or [] if "/item/" in str(r.get("id"))
                     and "afc2001001" not in str(r.get("id"))])  # family photos of veterans, who may be living
    mixed = [r for pair in itertools.zip_longest(*rows) for r in pair if r]  # so maps and photos both get in
    return [loc_item(r) for r in mixed[:limit]]


def search_newspapers(term, limit, years=None, want="image"):
    data = fetch_json(query(
        "https://www.loc.gov/collections/chronicling-america/", q=term, fo="json", c=limit, at="results",
        dates=f"{years[0]}/{years[1]}" if years else None), group="loc", gap=LOC_GAP)
    out = []
    for r in (data.get("results") or [])[:limit]:
        thumb = preview(r.get("image_url"))
        year = year_of(r.get("date"))
        free = year and year < public_domain_before()
        size = re.search(r"/pct:([\d.]+)/.*#h=(\d+)&w=(\d+)", thumb)
        scale = 100 / float(size.group(1)) if size else 0
        out.append(item(
            "newspapers", re.sub(r"^https?://www\.loc\.gov/", "", str(r.get("id"))).strip("/"),
            title=r.get("title"), date=r.get("date"), collection="Library of Congress, Chronicling America",
            url=r.get("url") or r.get("id"), thumb=thumb, file=re.sub(r"/pct:[\d.]+/", "/pct:100/", thumb.partition("#")[0]),
            width=int(size.group(3)) * scale if size else 0, height=int(size.group(2)) * scale if size else 0, kind="document",
            rights=f"Newspaper page published {r.get('date')}",
            verdict=("use", f"published before {public_domain_before()}, so public domain in the US") if free
            else ("check", "published too recently to be public domain by date")))
    return out


def search_nasa(term, limit, years=None, want="image"):
    plain = want == "image"
    data = fetch_json(query(
        "https://images-api.nasa.gov/search", q=term, media_type={"film": "video", "sounds": "audio"}.get(want, "image"),
        year_start=years[0] if years else None, year_end=years[1] if years else None), group="nasa", gap=0.5)
    out = []
    for r in (data.get("collection", {}).get("items") or [])[:limit]:
        d = (r.get("data") or [{}])[0]
        links = [l for l in r.get("links") or [] if l.get("href")]
        big = max(links, key=lambda l: int(l.get("width") or 0), default={})
        nid = d.get("nasa_id", "")
        out.append(item(
            "nasa", nid, title=d.get("title"), creator=d.get("photographer") or d.get("secondary_creator"),
            date=(d.get("date_created") or "")[:10], collection=f"NASA {d.get('center') or ''}".strip(),
            url="https://images.nasa.gov/details/" + urllib.parse.quote(nid),
            thumb=next((l["href"] for l in links if l.get("rel") == "preview"), big.get("href")),
            file=big.get("href") if plain else "", width=big.get("width"), height=big.get("height"),
            kind=KINDS[want], rights="",
            verdict=("check", "NASA work is usually free to use, but confirm no contractor or person's rights apply")))
    return out


def search_smithsonian(term, limit, years=None, want="image"):
    key = setting("DATA_GOV_API_KEY") or "DEMO_KEY"
    data = fetch_json(query("https://api.si.edu/openaccess/api/v1.0/search", api_key=key, rows=limit * 3,
                            q=f'{term} AND online_media_type:"Images"'), group="si", gap=1)
    out = []
    for r in data.get("response", {}).get("rows") or []:
        c = r.get("content") or {}
        about, free = c.get("descriptiveNonRepeating") or {}, c.get("freetext") or {}
        dates = [d.get("content") for d in free.get("date") or []]
        if years and dates and year_of(dates) and not years[0] <= year_of(dates) <= years[1]:
            continue
        for m in (about.get("online_media") or {}).get("media") or []:
            if (m.get("usage") or {}).get("access") != "CC0" or m.get("type") != "Images":
                continue
            pics = [p for p in m.get("resources") or [] if p.get("url") and re.search("jpeg|jpg", str(p.get("label")), re.I)]
            big = max(pics, key=lambda p: int(p.get("width") or 0), default={})
            out.append(item(
                "smithsonian", m.get("idsId") or m.get("guid") or r.get("id"), title=r.get("title"),
                creator=[n.get("content") for n in free.get("name") or []][:2], date=dates[:1],
                collection=about.get("data_source"), url=about.get("record_link") or about.get("guid"),
                thumb=m.get("thumbnail"), file=big.get("url") or m.get("content"),
                width=big.get("width"), height=big.get("height"), rights="CC0"))
            break
    return out[:limit]


def search_commons(term, limit, years=None, want="image"):
    data = fetch_json(query(
        "https://commons.wikimedia.org/w/api.php", action="query", format="json", generator="search",
        gsrsearch=f"{term} filetype:{COMMONS_TYPES[want]}", gsrnamespace=6, gsrlimit=limit,
        prop="imageinfo", iiprop="url|size|mime|extmetadata", iiurlwidth=640), group="commons", gap=1)
    out = []
    pages = sorted((data.get("query", {}).get("pages") or {}).values(), key=lambda p: p.get("index", 0))
    for p in pages:
        i = (p.get("imageinfo") or [{}])[0]
        meta = {k: text(v.get("value")) for k, v in (i.get("extmetadata") or {}).items()}
        date = meta.get("DateTimeOriginal", "")
        if years and year_of(date) and not years[0] <= year_of(date) <= years[1]:
            continue
        rights = "; ".join(dict.fromkeys(filter(None, (
            meta.get("LicenseShortName"), meta.get("UsageTerms"), meta.get("LicenseUrl")))))
        out.append(item(
            "commons", p.get("pageid"), title=re.sub(r"^File:|\.\w+$", "", p.get("title", "")), creator=meta.get("Artist"),
            date=date, collection="Wikimedia Commons" + (f", {meta['Credit'][:100]}" if meta.get("Credit") else ""),
            url=i.get("descriptionurl"), thumb=i.get("thumburl"), file=i.get("url"), width=i.get("width"),
            height=i.get("height"), seconds=i.get("duration"), kind=KINDS[want], rights=rights))
    return out


def key_for(name, service):
    key = setting(name)
    if not key:
        raise NoKey(f"{service} isn't connected yet. It needs a free {name} in .env")
    return key


def search_dpla(term, limit, years=None, want="image"):
    """Records from thousands of US libraries. The full-size file usually stays on the holding library's own page."""
    data = fetch_json(query("https://api.dp.la/v2/items", **{
        "q": term, "page_size": limit, "sourceResource.type": '"moving image"' if want == "film" else "sound" if want == "sounds" else "image",
        "sourceResource.date.after": years[0] if years else None, "sourceResource.date.before": years[1] if years else None,
        "api_key": key_for("DPLA_API_KEY", "DPLA")}), group="dpla", gap=0.5)
    out = []
    for d in (data.get("docs") or [])[:limit]:
        about = d.get("sourceResource") or {}
        dates = about.get("date") or []
        dates = [x.get("displayDate") if isinstance(x, dict) else x for x in (dates if isinstance(dates, list) else [dates])]
        holder = d.get("dataProvider")
        holder = holder.get("name") if isinstance(holder, dict) else holder
        thumb = d.get("object")
        thumb = thumb.get("@id") if isinstance(thumb, dict) else thumb[0] if isinstance(thumb, list) and thumb else thumb
        files = d.get("mediaMaster") or []
        files = [files] if isinstance(files, str) else files
        out.append(item(
            "dpla", d.get("id"), title=about.get("title"), creator=about.get("creator"), date=dates[:1],
            collection=text(holder) or "Digital Public Library of America", url=text(d.get("isShownAt")) or f"https://dp.la/item/{d.get('id')}",
            thumb=thumb, file=files[0] if files else "", kind=KINDS[want],
            rights=[d.get("rights"), about.get("rights")]))
    return out


def search_dvids(term, limit, years=None, want="image"):
    """Military and Coast Guard photos and film."""
    data = fetch_json(query("https://api.dvidshub.net/search", **{
        "q": term, "type[]": {"film": "video", "graphics": "graphics"}.get(want, "image"), "max_results": limit, "sort": "score", "thumb_width": 640,
        "from_date": f"{years[0]}-01-01T00:00:00Z" if years else None, "to_date": f"{years[1]}-12-31T23:59:59Z" if years else None,
        "api_key": key_for("DVIDS_API_KEY", "DVIDS")}), group="dvids", gap=0.5)
    out = []
    for d in (data.get("results") or [])[:limit]:
        credit = text(d.get("credit"))
        out.append(item(
            "dvids", d.get("id"), title=d.get("title"), creator=credit, date=str(d.get("date") or "")[:10],
            collection=", ".join(x for x in ("DVIDS", text(d.get("unit_name"))) if x), url=d.get("url"), thumb=d.get("thumbnail"),
            width=d.get("width"), height=d.get("height"), seconds=d.get("duration"), kind=KINDS[want],
            rights="DVIDS: in the public domain unless other copyright status is indicated. Credit: " + (credit or "not listed"),
            verdict=("check", "someone outside the government supplied it, so ask them" if re.search("courtesy", credit, re.I) else
                     "public domain unless its page says otherwise. Check the page, the people shown and any logos")))
    return out


def search_pixabay(term, limit, years=None, want="image"):
    """Modern filler and graphics. Nothing here is historical, and some of it is AI-made."""
    film, vector = want == "film", want == "graphics"
    data = fetch_json(query("https://pixabay.com/api/videos/" if film else "https://pixabay.com/api/", q=term[:100], per_page=max(3, limit),
                            image_type=None if film else "vector" if vector else "photo", video_type="film" if film else None, safesearch="true",
                            key=key_for("PIXABAY_API_KEY", "Pixabay")), group="pixabay", gap=1)
    out = []
    for d in (data.get("hits") or [])[:limit]:
        sizes = [v for v in (d.get("videos") or {}).values() if v.get("url")]
        big = max(sizes, key=lambda v: int(v.get("width") or 0), default={})
        out.append(item(
            "pixabay", d.get("id"), title=("" if vector else "Filler: ") + text(d.get("tags")), creator=d.get("user"), collection="Pixabay", url=d.get("pageURL"),
            thumb=big.get("thumbnail") if film else d.get("webformatURL"), file=big.get("url") if film else d.get("largeImageURL"),
            width=big.get("width") if film else d.get("webformatWidth"), height=big.get("height") if film else d.get("webformatHeight"),
            seconds=d.get("duration"), kind=KINDS[want], rights="Pixabay Content License",
            verdict=("check", f"modern {'graphic' if vector else 'filler'}. Check it isn't AI-made and shows no logo, recognizable person or real event")))
    return out


NARA_TYPES = {"image": "Photographs and other Graphic Materials", "film": "Moving Images", "sounds": "Sound Recordings"}


def search_nara(term, limit, years=None, want="image"):
    """The National Archives: federal photos, maps, film and recordings."""
    kind = "Maps and Charts" if want == "image" and re.search(r"\b(map|chart)s?\b", term, re.I) else NARA_TYPES[want]
    data = fetch_json(query("https://catalog.archives.gov/api/v2/records/search", q=term, limit=limit * 2, availableOnline="true",
                            typeOfMaterials=kind), group="nara", gap=1,
                      header="Content-Type: application/json\nx-api-key: " + key_for("NARA_API_KEY", "The National Archives"))
    ends = {"image": r"\.(jpe?g|png|gif|tiff?)$", "film": r"\.(mp4|mov|mpe?g)$", "sounds": r"\.(mp3|wav|flac|ogg)$"}[want]
    out = []
    for hit in ((data.get("body") or {}).get("hits") or {}).get("hits") or []:
        r = (hit.get("_source") or {}).get("record") or {}
        files = [f for f in r.get("digitalObjects") or [] if re.search(ends, str(f.get("objectUrl")), re.I)]
        dates = r.get("productionDates") or [r.get("coverageStartDate") or {}]
        day = text((dates[0] or {}).get("logicalDate") or (dates[0] or {}).get("year"))[:10]
        if not files or (years and year_of(day) and not years[0] <= year_of(day) <= years[1]):
            continue
        limits = r.get("useRestriction") or {}
        status = text(limits.get("status"))
        big = max(files, key=lambda f: int(f.get("objectFileSize") or 0))
        out.append(item(
            "nara", r.get("naId"), title=r.get("title"), creator=[c.get("heading") for c in r.get("creators") or [] if isinstance(c, dict)][:1],
            date=day, collection="National Archives", url=f"https://catalog.archives.gov/id/{r.get('naId')}",
            thumb=files[0]["objectUrl"] if want == "image" else "", file=big["objectUrl"], kind=KINDS[want],
            rights=f"Use restriction: {status or 'not listed'}. {text(limits.get('note'))}",
            verdict=("use", "the National Archives lists no restriction on use") if status.lower() == "unrestricted" else
            ("check", "the National Archives says its use may be restricted")))
    return out[:limit]


def dvids_file(asset):
    """The full-size photo, or the largest MP4."""
    d = fetch_json(query("https://api.dvidshub.net/asset", id=asset, api_key=key_for("DVIDS_API_KEY", "DVIDS")), group="dvids", gap=0.5)
    d = d.get("results") or {}
    films = [f for f in d.get("files") or [] if f.get("src") and "mp4" in str(f.get("type"))]
    url = max(films, key=lambda f: int(f.get("size") or 0))["src"] if films else "" if asset.startswith("video") else d.get("image")
    return https(url) or fail("no file on its page")


def fail(message):
    raise ArchiveError(message)


def search_archive_org(collection, term, limit, years):
    safe = re.sub(r'[^\w\s.\'-]', " ", term)
    q = f"collection:{collection} AND ({safe}) AND mediatype:movies"
    if collection == "prelinger":
        q += " AND licenseurl:[* TO *]"  # films with no license can't be used anyway
    if years:
        q += f" AND date:[{years[0]}-01-01 TO {years[1]}-12-31]"
    data = fetch_json(query("https://archive.org/advancedsearch.php", **{
        "q": q, "fl[]": ["identifier", "title", "date", "year", "creator", "licenseurl", "rights"],
        "rows": limit, "output": "json"}), group="ia", gap=1)
    return data.get("response", {}).get("docs") or []


def ia_item(name, d, label, verdict=None):
    return item(
        name, d["identifier"], title=d.get("title"), creator=d.get("creator"), date=d.get("date") or d.get("year"),
        collection=label, url="https://archive.org/details/" + d["identifier"],
        thumb="https://archive.org/services/img/" + d["identifier"], kind="video",
        rights=[d.get("licenseurl"), d.get("rights")], **({"verdict": verdict} if verdict else {}))


def search_prelinger(term, limit, years=None, want="film"):
    return [ia_item("prelinger", d, "Prelinger Archives, Internet Archive",
                    None if d.get("licenseurl") else ("skip", "no license on its page"))
            for d in search_archive_org("prelinger", term, limit, years)]


def search_newsreels(term, limit, years=None, want="film"):
    return [ia_item("newsreels", d, "Universal Newsreels, Internet Archive",
                    ("check", "Universal gave the copyright to the US government, but confirm this reel holds no one else's material"))
            for d in search_archive_org("universal_newsreels", term, limit, years)]


SEARCHES = {
    "loc": search_loc, "newspapers": search_newspapers, "nasa": search_nasa, "smithsonian": search_smithsonian,
    "commons": search_commons, "prelinger": search_prelinger, "newsreels": search_newsreels,
    "dpla": search_dpla, "dvids": search_dvids, "pixabay": search_pixabay, "nara": search_nara,
}
FILM_ONLY = {"prelinger", "newsreels"}
HOLDS = {  # what each archive can search for
    "loc": {"image", "film"}, "newspapers": {"image"}, "nasa": {"image", "film", "sounds"}, "smithsonian": {"image"},
    "commons": {"image", "film", "graphics", "sounds"}, "prelinger": {"film"}, "newsreels": {"film"},
    "dpla": {"image", "film", "sounds"}, "dvids": {"image", "film", "graphics"}, "pixabay": {"image", "film", "graphics"},
    "nara": {"image", "film", "sounds"},
}


def film_file(identifier):
    """The best MP4 on an Internet Archive item page."""
    page = fetch_json("https://archive.org/metadata/" + urllib.parse.quote(identifier), group="ia", gap=1)
    films = [f for f in page.get("files") or [] if str(f.get("name", "")).lower().endswith((".mp4", ".mpeg", ".mpg", ".mov"))]
    if not films:
        raise ArchiveError("no film file on its page")
    # The biggest MP4 plays everywhere. The original can be a huge MPEG-2.
    films.sort(key=lambda f: (f["name"].lower().endswith(".mp4"), int(f.get("size") or 0)))
    return f"https://archive.org/download/{urllib.parse.quote(identifier)}/{urllib.parse.quote(films[-1]['name'])}"


def nasa_file(nasa_id):
    page = fetch_json("https://images-api.nasa.gov/asset/" + urllib.parse.quote(nasa_id), group="nasa", gap=0.5)
    urls = [i.get("href", "") for i in page.get("collection", {}).get("items") or []]
    for name in ("~orig.", "~large.", ".mp4", ".mp3", ".wav", ".jpg"):
        for u in urls:
            if name in u and not u.endswith((".json", ".srt", ".vtt", ".tif")):
                return https(u).replace(" ", "%20")
    raise ArchiveError("no file on its page")


def setting(name):
    """One value from the environment, or from a .env file in this folder. Never printed."""
    if os.environ.get(name, "").strip():
        return os.environ[name].strip()
    try:
        with open(".env", encoding="utf-8") as f:
            for line in f:
                k, eq, v = line.partition("=")
                if eq and k.strip() == name:
                    return v.strip().strip("'\"")
    except OSError:
        pass
    return ""
