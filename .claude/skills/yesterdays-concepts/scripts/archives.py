"""Archive searches and the rights check. Standard library only, plus the curl command."""
import datetime
import html
import json
import os
import re
import subprocess
import time
import urllib.parse

AGENT = "archive-asset-collector/1.0"
_last = {}


class ArchiveError(Exception):
    pass


def fetch(url, group="", gap=0.0, timeout=60, binary=False):
    """GET with curl. `gap` is the least number of seconds between calls in one group."""
    wait = _last.get(group, 0) + gap - time.time()
    if gap and wait > 0:
        time.sleep(wait)
    _last[group] = time.time()
    done = subprocess.run(
        ["curl", "-sSL", "--proto", "=https,http", "--max-time", str(timeout), "-A", AGENT,
         "-w", "\n%{http_code}", "--", url],
        capture_output=True)
    if done.returncode:
        raise ArchiveError(done.stderr.decode("utf-8", "replace").strip()[:200] or "no answer")
    body, _, code = done.stdout.rpartition(b"\n")
    if code != b"200":
        raise ArchiveError(f"HTTP {code.decode()}")
    return body if binary else body.decode("utf-8", "replace")


def fetch_json(url, **kw):
    try:
        return json.loads(fetch(url, **kw))
    except json.JSONDecodeError:
        raise ArchiveError("the archive sent a page instead of results, so it may be busy or blocking")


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
]
USE = r"public\s?domain|\bcc0\b|no known (copyright )?restriction|no known copyright|publicdomain/(mark|zero)|\bpd-|u\.?s\.? government work"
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
        "creator": text(f.get("creator"))[:200], "date": text(f.get("date"))[:80], "year": year,
        "collection": text(f.get("collection"))[:200], "url": https(f.get("url")), "thumb": https(f.get("thumb")),
        "file": https(f.get("file")), "width": int(f.get("width") or 0), "height": int(f.get("height") or 0),
        "kind": kind, "rights": text(f.get("rights"))[:1200], "status": status, "why": why,
    }


# --- Automatic archives -----------------------------------------------------

LOC_GAP = 3.3  # keeps under 20 a minute


def loc_file(resources):
    """The largest picture or film listed on a Library of Congress item page."""
    best = ("", 0, 0, "image")
    for res in resources or []:
        for group in res.get("files") or []:
            for f in group if isinstance(group, list) else [group]:
                mime, url = f.get("mimetype") or "", f.get("url") or ""
                if not url:
                    continue
                w, h = int(f.get("width") or 0), int(f.get("height") or 0)
                if mime.startswith("video/mp4"):
                    return url, w, h, "video"
                if mime in ("image/jpeg", "image/tiff", "image/png", "image/gif") and w * h >= best[1] * best[2]:
                    # Same size in two formats: a JPEG opens everywhere.
                    if w * h > best[1] * best[2] or mime == "image/jpeg" or not best[0]:
                        best = (url, w, h, "image")
    return best


def loc_item(row):
    """Search results leave out the rights line, so read the item's own page."""
    page = fetch_json(query(https(row["id"]).split("?")[0], fo="json"), group="loc", gap=LOC_GAP)
    rec = page.get("item") or {}
    url, w, h, kind = loc_file(page.get("resources"))
    images = [i for i in (row.get("image_url") or rec.get("image_url") or []) if isinstance(i, str)]
    rights = rec.get("rights_information") or rec.get("rights_advisory") or rec.get("rights") or row.get("rights")
    return item(
        "loc", https(row["id"]).rstrip("/").split("/")[-1], title=row.get("title") or rec.get("title"),
        creator=rec.get("contributor_names") or row.get("contributor"), date=row.get("date") or rec.get("date"),
        collection="Library of Congress, " + (text(rec.get("repository") or row.get("partof"))[:120] or "general collections"),
        url=row["id"], thumb=images[0] if images else "", file=url or (images[-1] if images else ""),
        width=w, height=h, kind=kind, rights=rights)


def search_loc(term, limit, years=None, film=False):
    dates = f"{years[0]}/{years[1]}" if years else None
    base = "https://www.loc.gov/film-and-videos/" if film else "https://www.loc.gov/photos/"
    urls = [base] if film else [base, "https://www.loc.gov/maps/"] if re.search(r"\b(map|chart|plan|bird)", term, re.I) else [base]
    rows = []
    for u in urls:
        data = fetch_json(query(u, q=term, fo="json", c=limit, at="results", dates=dates), group="loc", gap=LOC_GAP)
        rows += [r for r in data.get("results") or [] if "/item/" in str(r.get("id"))]
    return [loc_item(r) for r in rows[:limit]]


def search_newspapers(term, limit, years=None, film=False):
    data = fetch_json(query(
        "https://www.loc.gov/collections/chronicling-america/", q=term, fo="json", c=limit, at="results",
        dates=f"{years[0]}/{years[1]}" if years else None), group="loc", gap=LOC_GAP)
    out = []
    for r in (data.get("results") or [])[:limit]:
        images = [i for i in r.get("image_url") or [] if isinstance(i, str)]
        year = year_of(r.get("date"))
        free = year and year < public_domain_before()
        out.append(item(
            "newspapers", re.sub(r"^https?://www\.loc\.gov/", "", str(r.get("id"))).strip("/"),
            title=r.get("title"), date=r.get("date"), collection="Library of Congress, Chronicling America",
            url=r.get("url") or r.get("id"), thumb=images[0] if images else "", file=images[-1] if images else "", kind="document",
            rights=f"Newspaper page published {r.get('date')}",
            verdict=("use", f"published before {public_domain_before()}, so public domain in the US") if free
            else ("check", "published too recently to be public domain by date")))
    return out


def search_nasa(term, limit, years=None, film=False):
    data = fetch_json(query(
        "https://images-api.nasa.gov/search", q=term, media_type="video" if film else "image",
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
            file="" if film else big.get("href"), width=big.get("width"), height=big.get("height"),
            kind="video" if film else "image", rights="",
            verdict=("check", "NASA work is usually free to use, but confirm no contractor or person's rights apply")))
    return out


def search_smithsonian(term, limit, years=None, film=False):
    if film:
        return []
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


def search_commons(term, limit, years=None, film=False):
    data = fetch_json(query(
        "https://commons.wikimedia.org/w/api.php", action="query", format="json", generator="search",
        gsrsearch=f"{term} filetype:{'video' if film else 'bitmap'}", gsrnamespace=6, gsrlimit=limit,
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
            height=i.get("height"), kind="video" if film else "image", rights=rights))
    return out


def search_archive_org(collection, term, limit, years):
    safe = re.sub(r'[^\w\s.\'-]', " ", term)
    q = f"collection:{collection} AND ({safe}) AND mediatype:movies"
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


def search_prelinger(term, limit, years=None, film=True):
    return [ia_item("prelinger", d, "Prelinger Archives, Internet Archive",
                    None if d.get("licenseurl") else ("skip", "no license on its page"))
            for d in search_archive_org("prelinger", term, limit, years)]


def search_newsreels(term, limit, years=None, film=True):
    return [ia_item("newsreels", d, "Universal Newsreels, Internet Archive",
                    ("check", "Universal gave the copyright to the US government, but confirm this reel holds no one else's material"))
            for d in search_archive_org("universal_newsreels", term, limit, years)]


SEARCHES = {
    "loc": search_loc, "newspapers": search_newspapers, "nasa": search_nasa, "smithsonian": search_smithsonian,
    "commons": search_commons, "prelinger": search_prelinger, "newsreels": search_newsreels,
}
FILM_ONLY = {"prelinger", "newsreels"}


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
    for want in ("~orig.", "~large.", ".mp4", ".jpg"):
        for u in urls:
            if want in u and not u.endswith((".json", ".srt", ".vtt", ".tif")):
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
