#!/usr/bin/env python3
"""Asset collector: turn a chosen concept into searches, search archives, build the picture board, save picks, keep the history.

Run `python3 collect.py -h` for the commands. SKILL.md says when to use each one.
"""
import argparse
import csv
import datetime
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata
import urllib.parse
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archives as ar  # noqa: E402
import board  # noqa: E402
import sheet  # noqa: E402
import tags  # noqa: E402

DEFAULT_ROOT = "~/Desktop/Yesterdays Everything/Playlists Assets"
SHOTS = {"wide": "Wide", "aerial-map": "Aerial or map", "people": "People at work", "details": "Close details",
         "documents": "Documents", "then-now": "Then and now", "film": "Film", "shorts": "Shorts"}
EXTRAS = {"graphics": "Vector graphics", "sounds": "Sound effects"}  # searched every run, but not part of the readiness count
ALL = {**SHOTS, **EXTRAS}
USES = ["Thumbnail", "Shorts", "Full-screen video", "Slow zoom", "On-screen document", "Banner", "Small insert", "Graphic overlay",
        "Sound effect"]
REASONS = ["wrong era", "wrong place", "too generic", "bad quality", "already seen", "other"]
RECENT_DAYS = 30
MOST = 60  # finds in one run. Guided finds added later don't count
KEEP = 3  # places held for each shot type that has nothing yet
KEEP_ASSET = 2  # places held for each thing on the concept's asset list that has nothing yet
ASSET_TYPES = ["Photo", "Map", "Drawing or print", "Patent", "Newspaper", "Advertisement", "Document", "Book", "Film", "Vector graphic", "Sound"]
TYPES = {b"\xff\xd8\xff": ".jpg", b"\x89PNG": ".png", b"GIF8": ".gif", b"II*\x00": ".tif", b"MM\x00*": ".tif",
         b"%PDF": ".pdf", b"\x1aE\xdf\xa3": ".webm", b"OggS": ".ogv", b"\x00\x00\x01\xba": ".mpg",
         b"ID3": ".mp3", b"\xff\xfb": ".mp3", b"\xff\xf3": ".mp3", b"\xff\xf2": ".mp3", b"fLaC": ".flac"}


def file_type(data, kind=""):
    """The right ending for a file, from its contents, or None if it isn't something to save."""
    ext = next((x for sig, x in TYPES.items() if data.startswith(sig)), None)
    if data[4:8] == b"ftyp":
        return ".m4a" if kind == "sound" else ".mp4"
    if data[:4] == b"RIFF":
        return {b"WEBP": ".webp", b"WAVE": ".wav"}.get(data[8:12])
    if kind == "graphic" and b"<svg" in data[:5000].lower() and b"<html" not in data[:5000].lower():
        return ".svg"
    return ".ogg" if ext == ".ogv" and kind == "sound" else ext


def now():
    return datetime.datetime.now().replace(microsecond=0)


def slug(value, words=8):
    plain = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    return "-".join(re.findall(r"[a-z0-9]+", plain)[:words]) or "untitled"


def norm(term):
    return " ".join(sorted(re.findall(r"\w+", term.lower())))


def stop(message):
    raise SystemExit(message)


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    os.replace(temp, path)


def read_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


class Store:
    """Everything the skill remembers, in one folder beside the playlists."""

    def __init__(self, root):
        self.root = os.path.abspath(os.path.expanduser(root))
        if not os.path.isdir(self.root):
            stop(f"Can't find the assets folder: {self.root}\nPass its location with --root.")
        self.dir = os.path.join(self.root, "Search history")
        self.path = os.path.join(self.dir, "history.json")
        self.wait_for_turn()
        self.data = read_json(self.path, {"searches": [], "items": {}, "runs": [], "permissions": [], "alert_year": None})

    def wait_for_turn(self):
        """One command at a time, so saving picks during a search can't lose either one's history."""
        try:
            import fcntl
            os.makedirs(self.dir, exist_ok=True)
            self.lock = open(os.path.join(self.dir, ".lock"), "w")
            try:
                fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print("Another search or save is still running. Waiting for it to finish.", flush=True)
                fcntl.flock(self.lock, fcntl.LOCK_EX)
        except (ImportError, OSError):
            pass  # some folders don't support locks

    def save(self):
        write_json(self.path, self.data)

    def run_dir(self, run_id):
        if not re.fullmatch(r"[a-z0-9-]+", run_id):
            stop(f"Not a run name: {run_id}")
        return os.path.join(self.dir, "runs", run_id)

    def run(self, run_id):
        if run_id == "latest":
            if not self.data["runs"]:
                stop("No runs yet.")
            run_id = self.data["runs"][-1]
        data = read_json(os.path.join(self.run_dir(run_id), "run.json"))
        return data or stop(f"No run called {run_id}")

    def save_run(self, run):
        write_json(os.path.join(self.run_dir(run["id"]), "run.json"), run)

    def last_search(self, key):
        return next((s for s in reversed(self.data["searches"]) if s["key"] == key), None)


def filters_text(plan, term):
    f = plan.get("filters") or {}
    years = term.get("years", f.get("years"))
    return years, f"years {years[0]}-{years[1]}" if years else "any year"


def search_key(term, archive, filters, want):
    return "|".join([norm(term), archive, filters, {"image": "still"}.get(want, want)])


def days_since(stamp):
    return (now() - datetime.datetime.fromisoformat(stamp)).days


def term_archives(term):
    want = term["shot"] if term["shot"] in ("film", "graphics", "sounds") else "image"
    names = term.get("archives") or {"film": ["prelinger", "newsreels", "loc", "nara"], "graphics": ["commons", "pixabay"],
                                     "sounds": ["commons", "nara"], "image": ["loc", "commons", "smithsonian", "dpla", "nara"]}[want]
    for n in names:
        if n not in ar.SEARCHES:
            stop(f"Unknown archive '{n}'. Choose from: {', '.join(ar.SEARCHES)}")
    able = [n for n in names if want in ar.HOLDS[n]]
    return able or stop(f"None of these archives has {ALL[term['shot']].lower()}: {', '.join(names)}"), want


def read_plan(path):
    plan = read_json(path) or stop(f"Can't find {path}")
    for need in ("episode", "slug", "playlist", "concept", "terms"):
        if not plan.get(need):
            stop(f"The plan is missing '{need}'. See references/plan-format.md")
    if not plan["concept"].get("slug"):
        stop("The plan has no linked concept. Make it with: collect.py plan <concept link> <plan file>")
    if plan["slug"] != slug(plan["slug"], 20) or os.path.basename(plan["playlist"]) != plan["playlist"] or plan["playlist"].startswith("."):
        stop("The plan's slug must be lowercase words with hyphens, and its playlist must be one folder name.")
    for t in plan["terms"]:
        if t.get("shot") not in ALL or not t.get("term"):
            stop(f"Every term needs words and a shot from: {', '.join(ALL)}. Problem: {t}")
        if "pixabay" in (t.get("archives") or []) and t["shot"] != "graphics" and plan.get("filler", True) is not True:
            stop("The user turned filler off for this plan, and Pixabay is filler. Take it out of the terms.")
    return plan


def playlists(store):
    """The user's own playlist folders. Search history belongs to this skill."""
    return sorted(n for n in os.listdir(store.root) if os.path.isdir(os.path.join(store.root, n)) and n != "Search history" and n[0] not in "._")


def need_playlist(store, plan):
    names = playlists(store)
    if plan["playlist"] not in names:
        stop(f"There's no playlist folder called '{plan['playlist']}'. Choose from: {', '.join(names) or 'none yet, so ask the user to add one'}")


def cmd_playlists(store, a):
    print("\n".join(f"{i}. {n}" for i, n in enumerate(playlists(store), 1)) or "No playlist folders yet.")


def concept_data():
    """The folder concept-collector keeps. This script only reads it."""
    project = os.environ.get("YE_PROJECT") or os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "..", "..")
    return os.path.join(os.path.abspath(project), "concept-data")


def find_concept(link):
    """The concept a link points to. Takes any page of it on the Concept Collection site, its file path or its short name."""
    home = os.path.join(concept_data(), "concepts")
    parts = [x for x in urllib.parse.unquote(urllib.parse.urlparse(link.strip()).path).split("/") if x]
    found, others = [], []
    for state in ("active", "saved", "used"):
        folder = os.path.join(home, state)
        for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            concept = read_json(os.path.join(folder, name, "concept.json"))
            if not concept:
                continue
            assets = read_json(os.path.join(folder, name, "asset-search.json"), [])
            site = concept["site"].split("/")
            if concept["slug"] in parts or any(parts[i:i + len(site)] == site for i in range(len(parts))):
                found.append((concept, assets))
            elif assets:
                others.append(concept["slug"])
    if len(found) != 1:
        stop(f"{'More than one' if found else 'No'} concept matches {link!r}. Concepts with an asset list: {', '.join([c['slug'] for c, _ in found] + others) or 'none yet'}")
    concept, assets = found[0]
    if not (concept.get("approvals") or {}).get("concept"):
        stop(f"\"{concept['title']}\" hasn't been approved yet. Finish it with the concept-collector skill first.")
    if not assets:
        stop(f"\"{concept['title']}\" has no asset list yet. The concept-collector skill makes it with the script.")
    return concept, assets


def playlist_folder(store, playlist):
    """The user's folder for a concept's playlist, matched by its name or one of its other names."""
    known = next((p for p in read_json(os.path.join(concept_data(), "playlists.json"), []) if p["id"] == playlist), {})
    names = {slug(n, 20): n for n in playlists(store)}
    for name in (known.get("name"), playlist, *known.get("otherNames", [])):
        if name and slug(name, 20) in names:
            return names[slug(name, 20)]
    stop(f"There's no playlist folder called '{known.get('name') or playlist}'. The user can add it in {store.root}. Folders there now: {', '.join(names.values()) or 'none'}")


def year_range(words):
    """"1966-1980", "1966" or "1920s" as a first and last year, or None."""
    years = [(int(y), int(y) + 9 if s else int(y)) for y, s in re.findall(r"\b(\d{4})(s?)\b", str(words or ""))]
    return [min(a for a, _ in years), max(b for _, b in years)] if years else None


def cmd_plan(store, a):
    """Turn a chosen concept's asset list into a search plan. Only the shot types are left to fill in."""
    concept, assets = find_concept(a.link)
    folder = playlist_folder(store, concept["playlist"])
    sections = concept.get("sections") or {}
    facts = {f["id"]: f["text"] for f in sections.get("facts") or []}
    plan = {"episode": concept["title"], "slug": concept["slug"], "playlist": folder, "filters": {"avoid": []},
            "concept": {"slug": concept["slug"], "site": concept["site"], "story": (sections.get("summary") or {}).get("story", "")},
            "assets": [x["term"] for x in assets],
            "terms": [{"term": x["term"], "backup": x.get("backup", ""), "asset": x["term"], "shot": "", "keyword": x["term"], "added": "",
                       "years": year_range(x.get("years")), "core": True, "shows": x.get("shows", ""), "fact": facts.get(x.get("fact"), ""),
                       "places": x.get("places") or [], "old_names": x.get("oldNames") or [], "avoid": x.get("avoid") or []} for x in assets]}
    write_json(os.path.abspath(a.out), plan)
    print(f"{concept['title']} ({folder}): {len(assets)} on its asset list.\nPlan: {os.path.abspath(a.out)}\nGive every term a shot, then add terms for the empty shot types.")


def missing_assets(plan):
    """Things on the concept's asset list that no term looks for."""
    return [x for x in plan.get("assets") or [] if x not in {t.get("asset") for t in plan["terms"]}]


def asset_note(source):
    """What a find is for, from the concept's asset list."""
    return {k: source[k] for k in ("asset", "shows", "fact", "avoid") if source.get(k)}


def missing_shots(plan):
    return [s for s in ALL if s not in {t["shot"] for t in plan["terms"]}]


# --- Commands ---------------------------------------------------------------

def cmd_check(store, a):
    """Before a search: which terms ran lately, and which found nothing."""
    plan = read_plan(a.plan)
    need_playlist(store, plan)
    lines = []
    for t in plan["terms"]:
        _, filters = filters_text(plan, t)
        names, want = term_archives(t)
        for n in names:
            old = store.last_search(search_key(t["term"], n, filters, want))
            if old and days_since(old["at"]) < RECENT_DAYS:
                lines.append(f"REPEAT   {t['term']!r} in {n}: ran {days_since(old['at'])} days ago, found {old['found']}. Replace it.")
            elif old and not old["found"]:
                lines.append(f"DEAD END {t['term']!r} in {n}: found nothing last time. Try a shorter term.")
    if not any(t.get("core") is True for t in plan["terms"]):
        lines.append('NO CORE  mark the terms closest to the asset list with "core": true, so they run first.')
    lines += [f"MISSING  {x!r} is on the concept's asset list, but no term looks for it." for x in missing_assets(plan)]
    for s in missing_shots(plan):
        lines.append(f"MISSING  no term for {ALL[s]}. Every run covers all eight shot types, graphics and sounds.")
    print("\n".join(lines) or "All terms are new and every type is covered.")


def suggest_uses(it, shot):
    """A first guess from kind, shape and size. Claude adds Thumbnail after looking at the picture."""
    if it["kind"] == "video":
        return ["Full-screen video"]
    if it["kind"] in ("sound", "graphic"):
        return ["Sound effect" if it["kind"] == "sound" else "Graphic overlay"]
    w, h, uses = it["width"], it["height"], []
    if shot == "documents" or it["kind"] == "document" or re.search(r"\b(map|chart|patent|plan)\b", it["title"], re.I):
        uses.append("On-screen document")
    if w and h:
        ratio = w / h
        if ratio < 0.85:
            uses.append("Shorts")
        elif ratio >= 1.2 and w >= 1280 and "On-screen document" not in uses:
            uses.append("Full-screen video")
        if ratio >= 2 and w >= 2000:
            uses.append("Banner")
        if max(w, h) >= 3000:
            uses.append("Slow zoom")
        if max(w, h) < 1280:
            uses.append("Small insert")
    return uses or ["Small insert"]


def asset_type(it):
    """A first guess at what the asset is. A review can correct it."""
    if it["kind"] in ("video", "graphic", "sound"):
        return {"video": "Film", "graphic": "Vector graphic", "sound": "Sound"}[it["kind"]]
    if it["archive"] == "newspapers":
        return "Newspaper"
    for name, words in (("Patent", r"patents?"), ("Map", r"maps?|bird'?s[- ]eye|chart"), ("Advertisement", r"advertisements?|broadside"),
                        ("Drawing or print", r"lithographs?|drawings?|engravings?|cartoon")):
        if re.search(rf"\b({words})\b", it["title"], re.I):
            return name
    return "Document" if it["kind"] == "document" else "Photo"


def look_hash(data):
    """A fingerprint that survives resizing. Needs Pillow; without it the check is skipped."""
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(data)).convert("L").resize((9, 8))
        px = list(img.tobytes())
        return f"{sum((px[r * 9 + c] > px[r * 9 + c + 1]) << (r * 8 + c) for r in range(8) for c in range(8)):016x}"
    except Exception:  # an unreadable picture just goes unchecked
        return None


def alike(a, b):
    return bool(a and b) and bin(int(a, 16) ^ int(b, 16)).count("1") <= 4


def shrink(data):
    """A small JPG copy for the board, made with Pillow or the Mac's own sips. None if neither can."""
    try:
        from PIL import Image
        img = Image.open(io.BytesIO(data)).convert("RGB")
        img.thumbnail((800, 800))
        out = io.BytesIO()
        img.save(out, "JPEG", quality=82)
        return out.getvalue()
    except Exception:  # no Pillow, or it can't read this one
        pass
    try:
        with tempfile.TemporaryDirectory() as folder:
            big, small = os.path.join(folder, "big"), os.path.join(folder, "small.jpg")
            with open(big, "wb") as f:
                f.write(data)
            subprocess.run(["sips", "-Z", "800", "-s", "format", "jpeg", big, "--out", small], capture_output=True, timeout=60, check=True)
            with open(small, "rb") as f:
                return f.read()
    except (OSError, subprocess.SubprocessError):
        return None


def get_thumb(run_dir, n, url):
    if not url:
        return None, None
    try:
        data = ar.fetch(url, group="thumb", gap=0.15, timeout=25, binary=True)
    except ar.ArchiveError:
        return None, None
    ext = file_type(data)
    if len(data) > 400_000:  # some archives have no small copy, so make one
        small = shrink(data)
        if small:
            data, ext = small, ".jpg"
    if ext not in (".jpg", ".png", ".gif", ".webp") or len(data) > 1_500_000:
        return None, None
    name = f"thumbs/{n:03}{ext}"
    os.makedirs(os.path.join(run_dir, "thumbs"), exist_ok=True)
    with open(os.path.join(run_dir, name), "wb") as f:
        f.write(data)
    return name, look_hash(data)


def add_result(store, run, it, how, removed):
    """Put one result on the board, or count why it was left off. Returns the board row if new."""
    known = store.data["items"].get(it["uid"])
    row = next((r for r in run["results"] if r["uid"] == it["uid"]), None)
    if row:
        row["found_by"].append(how)
        return None
    avoid = [w for w in (run["filters"].get("avoid") or []) if re.search(rf"\b{re.escape(w)}\b", it["title"], re.I)]
    if avoid:
        removed["on your avoid list"] += 1
        return None
    if it["status"] == "skip":
        removed["rights: " + it["why"]] += 1
        store.data["items"].setdefault(it["uid"], {**brief_item(it), "state": "skipped", "first": run["at"]})
        return None
    state = (known or {}).get("state", "new")
    if state == "new" and known:
        state = "seen"
    row = {"n": len(run["results"]) + 1, **it, "shot": how["shot"], "found_by": [how], "state": state,
           "saved_as": (known or {}).get("saved_as"), "uses": suggest_uses(it, how["shot"]), "alike": None,
           "type": (known or {}).get("type") or asset_type(it), "keywords": (known or {}).get("keywords") or []}
    row["thumb_file"], row["look"] = get_thumb(store.run_dir(run["id"]), row["n"], it["thumb"])
    if row["look"]:
        twin = next((r for r in run["results"] if alike(r.get("look"), row["look"])), None)
        old = None if twin else next((v for u, v in store.data["items"].items()
                                      if u != it["uid"] and v.get("state") == "saved" and alike(v.get("look"), row["look"])), None)
        row["alike"] = f"No. {twin['n']}" if twin else (old or {}).get("saved_as")
    run["results"].append(row)
    store.data["items"][it["uid"]] = {**(known or {}), **brief_item(it), "look": row["look"],
                                      "state": known["state"] if known else "seen", "first": (known or {}).get("first", run["at"])}
    return row


def brief_item(it):
    return {k: it[k] for k in ("title", "url", "year", "archive", "why", "status")}


def search_order(terms):
    """The terms from the concept's asset list, then one for each shot type, then the rest."""
    core = [t for t in terms if t.get("core") is True]
    first, seen = [], {t["shot"] for t in core}
    for t in terms:
        if t.get("core") is not True and t["shot"] not in seen:
            seen.add(t["shot"])
            first.append(t)
    return core + first + [t for t in terms if not any(t is x for x in core + first)]


def cmd_search(store, a):
    plan = read_plan(a.plan)
    need_playlist(store, plan)
    if missing_shots(plan) and not a.partial:
        stop("Every run covers all eight shot types, graphics and sounds. Missing: " + ", ".join(ALL[s] for s in missing_shots(plan)))
    if missing_assets(plan) and not a.partial:
        stop("Every run covers the concept's whole asset list. Missing: " + ", ".join(missing_assets(plan)))
    at = now()
    base = f"{at:%Y-%m-%d}-{plan['slug']}"
    n, run_id = 1, base
    while os.path.exists(store.run_dir(run_id)):
        n, run_id = n + 1, f"{base}-{n + 1}"
    run = {"id": run_id, "at": at.isoformat(), "episode": plan["episode"], "slug": plan["slug"], "playlist": plan["playlist"],
           "concept": plan["concept"], "filters": plan.get("filters") or {},
           "assets": {t["asset"]: asset_note(t) for t in plan["terms"] if t.get("asset")},
           "results": [], "searches": [], "problems": []}
    down, waiting, left = Counter(), search_order(plan["terms"]), []
    while waiting:
        t = waiting.pop(0)
        years, filters = filters_text(plan, t)
        names, want = term_archives(t)
        for name in names:
            have = {r["shot"] for r in run["results"]}
            got = {h.get("asset") for r in run["results"] for h in r["found_by"]}
            due = [x for x in waiting if x.get("asset") and x["asset"] not in got and x["asset"] != t.get("asset")]
            held = KEEP_ASSET * len({x["asset"] for x in due}) + KEEP * len({x["shot"] for x in waiting} - have - {t["shot"]} - {x["shot"] for x in due})
            room = a.max - len(run["results"]) - held
            if room < 1:
                left.append(f"{t['term']} in {name}")
                continue
            tries = [t["term"]] + ([t["backup"]] if t.get("backup") else [])
            for words in tries:
                key = search_key(words, name, filters, want)
                old = store.last_search(key)
                if old and days_since(old["at"]) < RECENT_DAYS and not a.again:
                    print(f"skipped  {words!r} in {name}: ran {days_since(old['at'])} days ago")
                    run["searches"].append({"term": words, "archive": name, "shot": t["shot"], "skipped": True})
                    if old["usable"]:
                        break
                    continue
                if down[name] >= 2:
                    break
                try:
                    found = ar.SEARCHES[name](words, min(a.limit, room), years=years, want=want)[:room]
                except ar.NoKey as e:
                    down[name] = 2
                    run["problems"].append(str(e))
                    print(f"NO KEY   {e}")
                    break
                except (ar.ArchiveError, KeyError, TypeError, ValueError, AttributeError) as e:
                    down[name] += 1
                    run["problems"].append(f"{name}: {words!r} failed ({str(e) or type(e).__name__})")
                    print(f"FAILED   {words!r} in {name}: {e}")
                    break
                down[name] = 0
                removed, new, seen, usable = Counter(), 0, 0, 0
                for pos, it in enumerate(found, 1):
                    how = {"term": words, "keyword": t.get("keyword", t["term"]), "added": t.get("added", ""),
                           "filters": filters, "archive": name, "shot": t["shot"], "position": pos, "date": run["at"][:10], **asset_note(t)}
                    before = it["uid"] in store.data["items"]
                    dup = any(r["uid"] == it["uid"] for r in run["results"])
                    row = add_result(store, run, it, how, removed)
                    usable += it["status"] != "skip"
                    if dup:
                        removed["duplicate in this run"] += 1
                    elif row:
                        new += not before
                        seen += before
                rec = {"key": key, "at": run["at"], "run": run_id, "term": words, "keyword": t.get("keyword", t["term"]),
                       "added": t.get("added", ""), "archive": name, "filters": filters, "shot": t["shot"],
                       "found": len(found), "usable": usable, "new": new, "seen": seen, "removed": dict(removed)}
                store.data["searches"].append(rec)
                run["searches"].append(rec)
                print(f"found {len(found):3} usable {usable:3} new {new:3}  {words!r} in {name}")
                if usable:
                    break
    for shot, label in ALL.items():
        if not any(r["shot"] == shot for r in run["results"]):
            tried = sorted({s["term"] for s in run["searches"] if s["shot"] == shot})
            run["problems"].append(f"{label}: nothing found. Tried {', '.join(tried) or 'no terms'}")
    if left:
        run["problems"].append(f"Not searched, because the run reached its limit of {a.max}: {'; '.join(left)}")
    store.data["runs"].append(run_id)
    finish(store, run)
    print(f"\n{len(run['results'])} on the board. Run name: {run_id}")
    for p in run["problems"]:
        print("NOTE " + p)
    print(readiness(run)["line"])


def finish(store, run):
    store.save_run(run)
    store.save()
    out = os.path.join(store.run_dir(run["id"]), "board.html")
    board.write(out, run, stats(store, run), readiness(run), ALL, USES, REASONS, store.root)
    write_csv(store)
    print("Board: " + out)
    write_sheet(store)


def write_sheet(store):
    """One card for each asset ever found, from the run that saved it, or else the latest run that found it."""
    rows = {}
    for run_id in store.data["runs"]:
        run = store.run(run_id)
        for r in run["results"]:
            old, known = rows.get(r["uid"]), store.data["items"].get(r["uid"], {})
            credit, source = credits(r)
            row = {**r, "type": r.get("type") or asset_type(r), "run": run_id, "episode": run["episode"], "playlist": run["playlist"], "credit": credit, "source": source,
                   "state": known.get("state", r["state"]), "saved_as": known.get("saved_as"), "bytes": known.get("bytes"),
                   "saved_on": known.get("saved_on"), "passed_for": known.get("passed_for") if known.get("state") == "passed" else None, "also_on": []}
            if old:
                keep, other = (old, row) if known.get("run") == old["run"] else (row, old)
                keep["also_on"] = [*old["also_on"], *row["also_on"], f"No. {other['n']} on {other['run']}"]
                row = keep
            rows[r["uid"]] = row
    out = os.path.join(store.root, "Contact sheet.html")
    sheet.write(out, list(rows.values()), stats(store), store.root, ALL, USES, f"{now():%B %-d, %Y}")
    print("Contact sheet: " + out)


def cmd_sheet(store, a):
    write_sheet(store)


def cmd_add(store, a):
    """Add something found by guided search, after its own page was opened."""
    run = store.run(a.run)
    f = read_json(a.item) or stop(f"Can't find {a.item}")
    for need in ("title", "url", "collection", "rights", "archive", "shot", "term"):
        if not str(f.get(need) or "").strip():
            stop(f"Missing '{need}'. Copy the rights wording from the item's own page.")
    if f["shot"] not in ALL or f.get("kind", "image") not in ("image", "video", "document", "graphic", "sound"):
        stop("The shot or kind isn't one the skill uses.")
    if f.get("asset") and f["asset"] not in (run.get("assets") or {}):
        stop(f"'{f['asset']}' isn't on this run's asset list: {', '.join(run.get('assets') or {}) or 'it has none'}")
    it = ar.item(slug(f["archive"]), hashlib.sha256(f["url"].encode()).hexdigest()[:12],
                 **{k: f.get(k) for k in ("title", "creator", "date", "collection", "url", "thumb", "file", "width", "height", "rights")},
                 kind=f.get("kind", "image"))
    removed = Counter()
    how = {"term": f["term"], "keyword": f.get("keyword", f["term"]), "added": f.get("added", ""), "filters": "guided search",
           "archive": f["archive"], "shot": f["shot"], "position": f.get("position") or "", "date": now().isoformat()[:10],
           **((run.get("assets") or {}).get(f.get("asset")) or {})}
    before = it["uid"] in store.data["items"]
    row = add_result(store, run, it, how, removed)
    rec = {"key": search_key(f["term"], slug(f["archive"]), "guided search", {"video": "film", "graphic": "graphics", "sound": "sounds"}.get(it["kind"], "image")), "at": now().isoformat(),
           "run": run["id"], **{k: how[k] for k in ("term", "keyword", "added", "archive", "filters", "shot")}, "found": 1,
           "usable": int(it["status"] != "skip"), "new": int(bool(row) and not before), "seen": int(bool(row) and before), "removed": dict(removed)}
    store.data["searches"].append(rec)
    run["searches"].append(rec)
    finish(store, run)
    print(f"Added as No. {row['n']}, marked {row['status']}: {row['why']}" if row else f"Not added: {dict(removed) or 'already on the board'}")
    print(readiness(run)["line"])


def pick_rows(run, numbers):
    rows = {r["n"]: r for r in run["results"]}
    missing = [n for n in numbers if n not in rows]
    if missing:
        stop(f"Not on this board: {missing}")
    return [rows[n] for n in numbers]


def cmd_use(store, a):
    run = store.run(a.run)
    for change in a.changes:
        n, _, names = change.partition("=")
        asked = [re.sub(r"\W+", " ", x).strip().lower() for x in names.split(",")]
        uses = [u for u in USES if re.sub(r"\W+", " ", u).lower() in asked]
        if not n.isdigit() or not uses or len(uses) != len(set(asked)):
            stop(f"Write it like 12=Thumbnail,Shorts. Uses: {', '.join(USES)}")
        pick_rows(run, [int(n)])[0]["uses"] = uses
    finish(store, run)


def cmd_review(store, a):
    """Mark how each find fits the story, what type it is and what it shows, after looking at it."""
    run, marks = store.run(a.run), read_json(a.marks) or stop(f"Can't find {a.marks}")
    rows = {str(r["n"]): r for r in run["results"]}
    for n, m in marks.items():  # check them all first, so a bad one changes nothing
        if n not in rows:
            stop(f"Not on this board: {n}")
        if not isinstance(m, dict) or m.get("fit") not in board.FITS or not str(m.get("why") or "").strip():
            stop(f"No. {n} needs a fit ({', '.join(board.FITS)}) and a short why.")
        if m.get("type") and m["type"] not in ASSET_TYPES:
            stop(f"No. {n}: the type must be one of {', '.join(ASSET_TYPES)}.")
        if not isinstance(m.get("keywords", []), list) or not all(isinstance(k, str) for k in m.get("keywords", [])):
            stop(f"No. {n}: keywords must be a list of words.")
    log_path = os.path.join(store.root, run["playlist"], "rights.json")
    log, changed = read_json(log_path, []), False
    for n, m in marks.items():
        row = rows[n]
        words = {k.strip().lower(): k.strip() for k in reversed(m.get("keywords", [])) if k.strip()}
        row.update(fit=m["fit"], fit_why=m["why"].strip(), type=m.get("type") or row.get("type") or asset_type(row),
                   keywords=list(reversed(list(words.values()))) or row.get("keywords") or [])
        known = store.data["items"].setdefault(row["uid"], {**brief_item(row), "state": row["state"], "first": run["at"]})
        known.update(type=row["type"], keywords=row["keywords"])
        for entry in log:
            if known.get("saved_as") == f"{run['playlist']}/{entry['file']}":
                entry.update(asset_type=row["type"], keywords=row["keywords"])
                changed = True
    if changed:
        write_json(log_path, log)
    finish(store, run)
    print(", ".join(f"{sum(r.get('fit') == k for r in rows.values())} {v.lower()}" for k, v in board.FITS.items()))
    todo = [n for n, r in rows.items() if not r.get("fit")]
    if todo:
        print("Not reviewed yet: " + ", ".join(todo))
    print(readiness(run)["line"])


def folder_for(row):
    if row["kind"] in ("video", "graphic", "sound"):
        return {"video": "Videos", "graphic": "Graphics", "sound": "Sounds"}[row["kind"]]
    return "Documents" if row["kind"] == "document" or row["shot"] == "documents" else "Images"


def source_file(row):
    if row["archive"] in ar.FILM_ONLY:
        return ar.film_file(row["uid"].split(":", 1)[1])
    if row["archive"] == "nasa":
        return ar.nasa_file(row["uid"].split(":", 1)[1])
    if row["archive"] == "dvids":
        return ar.dvids_file(row["uid"].split(":", 1)[1])
    return row["file"] or stop(f"No. {row['n']} has no file link. Open {row['url']}, download it, then run: save <run> {row['n']} --from <the file>")


def credits(row):
    if row["title"].startswith("Filler:"):  # never call a modern stock clip an archive photo
        parts = [row["title"], row["creator"], row["collection"], row["rights"][:160], row["url"]]
        return "Illustration only, " + row["collection"], ". ".join(p.rstrip(".") for p in parts if p)
    word = {"video": "Archive film", "document": "Archive document", "graphic": "Graphic", "sound": "Sound"}.get(row["kind"], "Archive photo")
    holder = re.sub(r",.*", "", row["collection"]) or row["archive"]
    credit = f"{word}, {holder}"
    if re.search(r"\bcc[ -]by", row["rights"], re.I) and row["creator"]:
        credit += f", {row['creator']}"
    parts = [row["title"], row["creator"], row["date"], row["collection"], row["rights"][:160], row["url"]]
    return credit, ". ".join(p.rstrip(".") for p in parts if p)


def cmd_save(store, a):
    run = store.run(a.run)
    failed = 0
    if a.source and (len(a.numbers) != 1 or not os.path.isfile(os.path.expanduser(a.source))):
        stop("--from takes one number and one file that exists.")
    for row in pick_rows(run, a.numbers):
        known = store.data["items"].get(row["uid"], {})
        if known.get("saved_as"):
            print(f"No. {row['n']}: already saved as {known['saved_as']}")
            row["state"], row["saved_as"] = "saved", known["saved_as"]
            continue
        if row["status"] == "check" and row["n"] not in a.confirmed:
            print(f"No. {row['n']}: check first. {row['why']}. Rights wording: {row['rights'] or 'none given'}. {row['url']}")
            failed += 1
            continue
        try:
            if a.source:
                with open(os.path.expanduser(a.source), "rb") as f:
                    data = f.read()
            else:
                data = ar.fetch(source_file(row), group="file", gap=1, timeout=1500, binary=True)
        except (ar.ArchiveError, SystemExit) as e:
            print(f"No. {row['n']}: not saved. {e}")
            failed += 1
            continue
        ext = file_type(data, row["kind"])
        if not ext:
            print(f"No. {row['n']}: not saved. The archive sent something that isn't a picture, film, sound, graphic or PDF.")
            failed += 1
            continue
        digest = hashlib.sha256(data).hexdigest()  # of the archive's own file, before any tags go in
        twin = next((v for v in store.data["items"].values() if v.get("sha256") == digest), None)
        if twin:
            print(f"No. {row['n']}: the same file is already saved as {twin['saved_as']}")
            continue
        credit, source = credits(row)
        words, tagged = row.get("keywords") or [], False
        if words:
            raw, data = data, tags.embed(data, {"title": row["title"], "keywords": words, "description": source, "creator": row["creator"],
                                                "rights": row["rights"], "source": row["url"]})
            tagged = data != raw
        folder = os.path.join(store.root, run["playlist"], folder_for(row))
        os.makedirs(folder, exist_ok=True)
        stem, k = f"{run['slug']}-{row['shot']}-{slug(row['title'])}", 1
        name = stem + ext
        while os.path.exists(os.path.join(folder, name)):
            k += 1
            name = f"{stem}-{k}{ext}"
        with open(os.path.join(folder, name), "xb") as f:
            f.write(data)
        rel = f"{run['playlist']}/{folder_for(row)}/{name}"
        wide, high = ar.measure(data)
        if wide:
            row["width"], row["height"] = wide, high
        log_path = os.path.join(store.root, run["playlist"], "rights.json")
        log = read_json(log_path, [])
        how = row["found_by"][0]
        log.append({
            "file": f"{folder_for(row)}/{name}", "title": row["title"], "creator": row["creator"], "date": row["date"],
            "collection": row["collection"], "source_url": row["url"], "rights_statement": row["rights"], "rights_basis": row["why"],
            "date_retrieved": now().isoformat()[:10], "ai_generated": False, "confirmed_by_user": row["status"] == "check",
            "episode": run["episode"], "concept": (run.get("concept") or {}).get("slug") or "",
            "asset": next((h["asset"] for h in row["found_by"] if h.get("asset")), ""),
            "asset_type": row.get("type") or asset_type(row), "keywords": words, "keywords_in_file": tagged,
            "shot": ALL[row["shot"]], "suggested_uses": row["uses"], "on_screen_credit": credit,
            "description_source": source, "width": row["width"], "height": row["height"], "bytes": len(data), "found_by": how, "also_found_by": row["found_by"][1:]})
        write_json(log_path, log)
        row["state"], row["saved_as"] = "saved", rel
        store.data["items"][row["uid"]] = {**known, "state": "saved", "saved_as": rel, "sha256": digest, "look": row.get("look"),
                                           "run": run["id"], "bytes": len(data), "saved_on": now().isoformat()[:10]}
        store.save()  # after each file, so a stopped run never forgets what it saved
        print(f"No. {row['n']}: saved {rel} ({len(data) / 1e6:.1f} MB)" + (" with keywords inside" if tagged else ""))
    finish(store, run)
    print(readiness(run)["line"])
    if failed:
        print(f"{failed} not saved. See above.")


def cmd_pass(store, a):
    run = store.run(a.run)
    for p in a.passes:
        n, _, why = p.partition("=")
        why = why.replace("-", " ").strip().lower() or "other"
        if not n.isdigit() or why not in REASONS:
            stop(f"Write it like 5=wrong-era. Reasons: {', '.join(REASONS)}")
        row = pick_rows(run, [int(n)])[0]
        if row["state"] == "saved":
            stop(f"No. {n} is already saved, so it can't be passed on.")
        row["state"], row["passed_for"] = "passed", why
        store.data["items"][row["uid"]].update(state="passed", passed_for=why)
    finish(store, run)


def cmd_permission(store, a):
    f = read_json(a.item) or stop(f"Can't find {a.item}")
    for need in ("title", "url", "collection", "contact", "why"):
        if not str(f.get(need) or "").strip():
            stop(f"Missing '{need}'. Write 'not listed' for a contact you couldn't find.")
    if any(p["url"] == f["url"] for p in store.data["permissions"]):
        stop("Already on the permission list.")
    store.data["permissions"].append({**f, "added": now().isoformat()[:10], "status": "not asked"})
    store.save()
    lines = ["# Permission list", "", "You send these requests. Nothing is sent for you."]
    for p in store.data["permissions"]:
        lines += ["", f"## {p['title']}", "", f"- Collection: {p['collection']}", f"- Link: {p['url']}", f"- For: {p.get('episode', '')}",
                  f"- Why it's worth asking: {p['why']}", f"- Contact: {p['contact']}", f"- Fee: {p.get('fee') or 'not listed'}",
                  f"- Status: {p['status']}", "", "Draft request:", "",
                  f"> Hello, I make Yesterday's Everything, a history channel on YouTube. I'd like to use \"{p['title']}\" ({p['url']}) "
                  f"in an episode{' about ' + p['episode'] if p.get('episode') else ''}. The channel plans to earn money from ads. "
                  "Could you tell me if that's allowed, what it costs, how to credit it, and how to get the largest file? Thank you."]
    out = os.path.join(store.dir, "permission-list.md")
    with open(out, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print("Permission list: " + out)


def cmd_alert(store, a):
    """Once a year: items passed over only because they were too recent."""
    cut = ar.public_domain_before()
    last = store.data.get("alert_year")
    if last == cut and not a.again:
        print(f"Already checked this year. Work published before {cut} is public domain in the US.")
        return
    opened = [v for v in store.data["items"].values()
              if v.get("year") and v.get("state") != "saved" and v.get("status") != "use" and (last or cut - 1) <= v["year"] < cut]
    store.data["alert_year"] = cut
    store.save()
    print(f"Work published before {cut} is now public domain in the US.")
    for v in opened:
        print(f"- {v['title']} ({v['year']}) {v['url']}")
    print("Confirm each one was published that year. The date a photo was taken isn't enough." if opened
          else "Nothing you skipped before has just opened up.")


def readiness(run):
    good = [r for r in run["results"] if r["state"] != "passed" and r.get("fit") != "off" and not r["title"].startswith("Filler:")]  # filler never stands in for the real thing
    filled = {s: [r for r in good if r["shot"] == s] for s in SHOTS}
    full = [s for s in SHOTS if filled[s]]
    thumb = [r["n"] for r in good if "Thumbnail" in r["uses"]]
    if len(full) >= 6 and thumb:
        call = "Ready"
    elif len(full) >= 4 or thumb:
        call = "Needs another search"
    else:
        call = "Move it later"
    listed = list(run.get("assets") or {})
    got = {h.get("asset") for r in good for h in r["found_by"]} if listed else set()
    gaps = [x for x in listed if x not in got]
    about = f"Asset list: {len(listed) - len(gaps)} of {len(listed)} found in this run." + (f" Still missing: {', '.join(gaps)}." if gaps else "") if listed else ""
    return {"call": call, "assets": about, "filled": len(full), "empty": [SHOTS[s] for s in SHOTS if not filled[s]], "thumbs": thumb,
            "line": f"Readiness: {call}. {len(full)} of 8 shot types filled. Thumbnail images: "
                    + (", ".join(f"No. {n}" for n in thumb) or "none marked yet") + (f"\n{about}" if about else "")}


def tally(searches, field, picks):
    rows = defaultdict(lambda: Counter())
    for s in searches:
        if s.get("skipped") or not s.get(field):
            continue
        for k in ("found", "usable", "new", "seen"):
            rows[s[field]][k] += s[k]
        rows[s[field]]["searches"] += 1
    for how in picks:
        if how.get(field):
            rows[how[field]]["picked"] += 1
    return sorted(({"name": k, **{c: v[c] for c in ("searches", "found", "usable", "new", "seen", "picked")}} for k, v in rows.items()),
                  key=lambda r: (-r["picked"], -r["usable"], r["name"]))


def all_picks(store):
    out = []
    for run_id in store.data["runs"]:
        for r in store.run(run_id)["results"]:
            # A pick reused by a later run counts once, for the run that saved it.
            if r.get("saved_as") and store.data["items"].get(r["uid"], {}).get("run") == run_id:
                out.append((run_id, r))
    return out


def stats(store, run=None):
    picks = [(i, r) for i, r in all_picks(store) if not run or i == run["id"]]
    if run and run["id"] not in store.data["runs"]:
        picks = []
    searches = run["searches"] if run else store.data["searches"]
    hows = [r["found_by"][0] for _, r in picks]
    removed = Counter()
    for s in searches:
        removed.update(s.get("removed") or {})
    passed = Counter(r.get("passed_for") for r in run["results"] if r.get("passed_for")) if run else \
        Counter(v["passed_for"] for v in store.data["items"].values() if v.get("passed_for"))
    return {"terms": tally(searches, "term", hows), "keywords": tally(searches, "keyword", hows), "added": tally(searches, "added", hows),
            "archives": tally(searches, "archive", hows), "filters": tally(searches, "filters", hows), "removed": removed.most_common(), "passed": passed.most_common(),
            "runs": len(store.data["runs"]), "picks": len(picks)}


def write_csv(store):
    """The running spreadsheet: one row for each asset, one for each search."""
    os.makedirs(store.dir, exist_ok=True)

    def cell(v):  # a leading = + - @ would run as a formula in a spreadsheet
        v = "" if v is None else str(v)
        return "'" + v if v[:1] in "=+-@" else v

    with open(os.path.join(store.dir, "assets.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["run", "date", "episode", "playlist", "no", "title", "state", "passed for", "rights mark", "shot type", "suggested uses",
                    "search term", "keyword", "added word", "filters", "archive", "result position", "also found by", "saved as", "link",
                    "asset type", "relevance", "why it fits or not", "keywords"])
        for run_id in store.data["runs"]:
            run = store.run(run_id)
            for r in run["results"]:
                h = r["found_by"][0]
                w.writerow(map(cell, [run_id, run["at"][:10], run["episode"], run["playlist"], r["n"], r["title"], r["state"], r.get("passed_for"),
                                      r["status"], ALL[r["shot"]], ", ".join(r["uses"]), h["term"], h["keyword"], h["added"], h["filters"],
                                      h["archive"], h["position"], "; ".join(f"{x['term']} ({x['archive']})" for x in r["found_by"][1:]),
                                      r.get("saved_as"), r["url"], r.get("type") or asset_type(r), board.FITS.get(r.get("fit"), ""),
                                      r.get("fit_why"), ", ".join(r.get("keywords") or [])]))
    picked = Counter((i, r["found_by"][0]["term"], r["found_by"][0]["archive"]) for i, r in all_picks(store))
    with open(os.path.join(store.dir, "searches.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["run", "date", "search term", "keyword", "added word", "archive", "filters", "shot type", "found", "usable", "new",
                    "already seen", "picked", "removed"])
        for s in store.data["searches"]:
            w.writerow(map(cell, [s["run"], s["at"][:10], s["term"], s["keyword"], s["added"], s["archive"], s["filters"], ALL[s["shot"]],
                                  s["found"], s["usable"], s["new"], s["seen"], picked[(s["run"], s["term"], s["archive"])],
                                  "; ".join(f"{k}: {v}" for k, v in s["removed"].items())]))


def cmd_stats(store, a):
    """What worked before, for building suggestions."""
    s = stats(store)
    print(f"{s['runs']} runs, {s['picks']} picks." + (" The sample is small, so treat this as a hint." if s["runs"] < 5 else ""))
    for name in ("archives", "added", "keywords", "filters", "terms"):
        print(f"\n{name.upper()} (picked / usable / found)")
        for r in s[name][:12]:
            print(f"  {r['name']}: {r['picked']} / {r['usable']} / {r['found']}")
    print("\nFOUND NOTHING: " + (", ".join(sorted({x["term"] for x in store.data["searches"] if not x["found"]})) or "none"))
    print("PASSED ON FOR: " + (", ".join(f"{k} ({v})" for k, v in s["passed"]) or "none"))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--root", default=os.environ.get("YE_ASSETS", DEFAULT_ROOT), help="the Playlists Assets folder")
    sub = p.add_subparsers(dest="cmd", required=True)

    def add(name, fn, about, *args):
        s = sub.add_parser(name, help=about)
        s.set_defaults(fn=fn)
        for names, kw in args:
            s.add_argument(*names, **kw)

    run = (("run",), {"help": "a run name, or 'latest'"})
    add("playlists", cmd_playlists, "list the playlist folders")
    add("plan", cmd_plan, "turn a chosen concept's asset list into a search plan", (("link",), {"help": "a page of the concept on the Concept Collection site, or its short name"}),
        (("out",), {"help": "where to write the plan"}))
    add("stats", cmd_stats, "what past searches found")
    add("alert", cmd_alert, "what just became public domain", (("--again",), {"action": "store_true"}))
    add("check", cmd_check, "find repeats in a plan before searching", (("plan",), {}))
    add("search", cmd_search, "run a plan and build the board", (("plan",), {}), (("--limit",), {"type": int, "default": 6}),
        (("--max",), {"type": int, "default": MOST, "help": f"the most finds in one run, {MOST} unless set"}),
        (("--again",), {"action": "store_true", "help": "run searches from the last 30 days again"}),
        (("--partial",), {"action": "store_true", "help": "a follow-up search that covers only some shot types"}))
    add("add", cmd_add, "add a guided search find to a board", run, (("item",), {}))
    add("review", cmd_review, "mark how each find fits the story, its type and its keywords", run, (("marks",), {}))
    add("use", cmd_use, "set suggested uses, like 12=Thumbnail,Shorts", run, (("changes",), {"nargs": "+"}))
    add("save", cmd_save, "save picks by number", run, (("numbers",), {"type": int, "nargs": "+"}),
        (("--confirmed",), {"type": int, "nargs": "+", "default": [], "help": "'check first' numbers the user has approved"}),
        (("--from",), {"dest": "source", "help": "a file the user already downloaded, for one number"}))
    add("pass", cmd_pass, "record passes, like 5=wrong-era", run, (("passes",), {"nargs": "+"}))
    add("permission", cmd_permission, "add to the permission list", (("item",), {}))
    add("sheet", cmd_sheet, "rebuild the contact sheet")
    a = p.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(line_buffering=True)  # so a long search shows its progress
    a.fn(Store(a.root), a)


if __name__ == "__main__":
    main()
