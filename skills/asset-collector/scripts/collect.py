#!/usr/bin/env python3
"""Asset collector: turn a chosen concept into searches, search archives, build the picture board, save picks, keep the history.

Run `python3 collect.py -h` for the commands. SKILL.md says when to use each one.
"""
import argparse
import array
import csv
import datetime
import hashlib
import io
import json
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import urllib.parse
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archives as ar  # noqa: E402
import board  # noqa: E402
import net  # noqa: E402
import sources  # noqa: E402
import tags  # noqa: E402

DEFAULT_ROOT = "~/Desktop/Yesterdays Everything/Playlists Assets"
SHOTS = {"wide": "Wide", "aerial-map": "Aerial or map", "people": "People at work", "details": "Close details",
         "documents": "Documents", "then-now": "Then and now", "film": "Video", "shorts": "Shorts"}
EXTRAS = {"graphics": "Vector graphics", "sounds": "Sound effects"}  # searched every run, but not part of the readiness count
ALL = {**SHOTS, **EXTRAS}
USES = ["Thumbnail", "Shorts", "Full-screen video", "Slow zoom", "On-screen document", "Banner", "Small insert", "Graphic overlay",
        "Sound effect"]
REASONS = ["wrong era", "wrong place", "too generic", "bad quality", "already seen", "other"]
RECENT_DAYS = 30
with open(os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "references", "source-profiles.json"), encoding="utf-8") as _f:
    PROFILES = json.load(_f)  # what every source holds, and the fields and filters it really has
ARCHIVES = {n: p["name"] for n, p in PROFILES.items() if p["how"] == "automatic"}
with open(os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "references", "asset-types.json"), encoding="utf-8") as _f:
    TYPES_OF_ASSET = json.load(_f)  # every type the user means by "assets"
KINDS = TYPES_OF_ASSET["find"]
GUIDED = {n: p["name"] for n, p in PROFILES.items() if p["how"] == "by hand"}  # searched by Claude on the web, not by this script
GROUPS = {}  # by-hand sources of one kind, so a plan can skip them together
for _n in GUIDED:
    GROUPS.setdefault("group:" + PROFILES[_n]["group"], []).append(_n)
EXTRACTED = ["objects", "people", "places", "dates", "old_names", "makers", "patent_numbers", "events"]  # what a plan pulls out of the concept first
SEARCH_PARTS = {"words", "keywords", "fields", "filters", "good", "not", "tried"}
SHARED = {"newspapers": "loc", "prelinger": "internet-archive", "newsreels": "internet-archive"}  # sources on one site, so they wait together
WAITS = (5, 15, 30)  # minutes before each new try at a busy source
MOST = 60  # finds in one run. Guided finds and video don't count
MOST_VIDEO = 40  # video has its own room, so pictures can't crowd it out
VIDEO_SOURCES = 3  # the fewest places a full run looks for video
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
        net.remember_in(self.dir)
        self.wait_for_turn()
        self.load()

    def load(self):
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

    def nap(self, seconds, run):
        """Save, let other commands work while this one waits, then pick up whatever they changed."""
        self.save_run(run)
        self.save()
        if getattr(self, "lock", None):
            self.lock.close()
        time.sleep(seconds)
        self.wait_for_turn()
        self.load()
        return self.run(run["id"])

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


def filters_text(plan, term, name=None):
    """The years, and any fields and filters used at one source, as one label."""
    f = plan.get("filters") or {}
    years = term.get("years", f.get("years"))
    spec = (term.get("searches") or {}).get(name) or {}
    more = [f"{k}={', '.join(ar.every(v))}" for part in ("fields", "filters") for k, v in sorted((spec.get(part) or {}).items())]
    return years, "; ".join([f"years {years[0]}-{years[1]}" if years else "any year", *more])


def search_key(term, archive, filters, want):
    return "|".join([norm(term), archive, filters, {"image": "still"}.get(want, want)])


def days_since(stamp):
    return (now() - datetime.datetime.fromisoformat(stamp)).days


def term_archives(term):
    want = term["shot"] if term["shot"] in ("film", "graphics", "sounds") else "image"
    searches = term.get("searches")
    if not isinstance(searches, dict) or not searches:
        stop(f"{term['term']!r} needs searches: the words to use in each archive that suits it.")
    for n, spec in searches.items():
        if n not in ar.SEARCHES:
            stop(f"Unknown archive '{n}'. Choose from: {', '.join(ar.SEARCHES)}")
        if want not in ar.HOLDS[n]:
            stop(f"{n} has no {ALL[term['shot']].lower()}. Take it out of the searches for {term['term']!r}.")
        words = spec.get("words") if isinstance(spec, dict) else None
        if not isinstance(words, list) or not words or not all(isinstance(w, str) and w.strip() for w in words):
            stop(f"{term['term']!r} needs a list of words for {n}, best first, like {{\"words\": [\"ore boat\"], \"good\": \"...\", \"not\": \"...\"}}.")
    return list(searches), want


def tries(spec):
    """Everything to send a source, in order: the search terms, then that source's own keywords."""
    return list(dict.fromkeys([*(spec.get("words") or []), *(spec.get("keywords") or [])]))


def search_problems(term):
    """Anything in a term's searches that its sources can't do, by their own documentation."""
    out, whose = [], repr(term.get("term"))
    for n, spec in (term.get("searches") or {}).items():
        profile = PROFILES.get(n)
        if not profile or not isinstance(spec, dict):
            continue  # term_archives() names these
        out += [f"{whose} in {n}: {k!r} isn't part of a search. Use {', '.join(sorted(SEARCH_PARTS - {'tried'}))}." for k in spec if k not in SEARCH_PARTS]
        for part in ("fields", "filters"):
            asked = spec.get(part) or {}
            if not isinstance(asked, dict):
                out.append(f"{whose} in {n}: {part} must be names and values.")
                continue
            for k, v in asked.items():
                rule = profile[part].get(k)
                if rule is None:
                    out.append(f"{whose} in {n}: it has no {part[:-1]} called {k!r}. It has: {', '.join(profile[part]) or 'none'}.")
                    continue
                values = ar.every(v)
                if not values or not all(x.strip() for x in values):
                    out.append(f"{whose} in {n}: {k!r} has no value.")
                wrong = [x for x in values if rule.get("values") and x not in rule["values"]]
                if wrong:
                    out.append(f"{whose} in {n}: {k!r} can't be {', '.join(map(repr, wrong))}. It takes: {', '.join(rule['values'])}.")
                elif rule.get("pattern") and not all(re.fullmatch(rule["pattern"], x) for x in values):
                    out.append(f"{whose} in {n}: {k!r} should look like {rule['example']}.")
        keys = spec.get("keywords")
        if not spec.get("words"):
            pass  # term_archives() asks for these first
        elif not isinstance(keys, list) or not keys or not all(isinstance(w, str) and w.strip() for w in keys):
            out.append(f"{whose} in {n} needs 'keywords': a list of the subject headings, tags or catalog words {n} files it under.")
        elif {norm(w) for w in keys} <= {norm(str(w)) for w in spec.get("words") or []}:
            out.append(f"{whose} in {n}: its keywords only repeat its words. Use that source's own labels.")
        for part, about in (("good", "what a good result looks like there"), ("not", "what rules a result out")):
            if not str(spec.get(part) or "").strip():
                out.append(f"{whose} in {n} needs {part!r}: {about}.")
        old = {norm(w) for w in spec.get("tried") or []}
        out += [f"{whose} in {n}: {w!r} was already tried. Write new words." for w in tries(spec) if norm(str(w)) in old]
    return out


def same_words(plan):
    """Two sources sent the same words, keywords or description. Each source needs its own."""
    out = []
    for t in plan["terms"]:
        specs = {n: s for n, s in (t.get("searches") or {}).items() if isinstance(s, dict) and s.get("words")}
        for label, key in (("words", lambda s: (norm(str(s["words"][0])), as_text([s.get("fields"), s.get("filters")]))),  # a name can repeat when it goes to a different field
                           ("keywords", lambda s: tuple(sorted(norm(str(w)) for w in s.get("keywords") or []))),
                           ("description of a good result", lambda s: norm(str(s.get("good") or "")))):
            groups = defaultdict(list)
            for n, s in specs.items():
                if key(s):
                    groups[key(s)].append(n)
            out += [f"{t['term']!r} uses the same {label} in {len(names)} archives: {', '.join(names)}. Write them for what each one holds." for names in groups.values() if len(names) > 1]
    for label, part in (("search", "term"), ("description", "look_for")):
        groups = defaultdict(set)
        for g in plan.get("guided") or []:
            if g.get(part) and norm(str(g[part])):
                groups[norm(str(g[part]))].add(g.get("source"))
        out += [f"The guided searches in {', '.join(sorted(map(str, names)))} use the same {label}. Write one for each." for names in groups.values() if len(names) > 1]
    return out


def kind_problems(plan):
    """A full run looks for every type of asset, or says why this story has no use for it."""
    out, seen = [], set()
    for t in plan["terms"] + (plan.get("guided") or []):
        for k in ar.every(t.get("kinds") or []):
            if k not in KINDS:
                out.append(f"{t.get('term')!r} has an unknown kind {k!r}. Choose from: {', '.join(KINDS)}.")
            elif t.get("shot") and KINDS[k]["media"] != (t["shot"] if t["shot"] in ("film", "graphics", "sounds") else "image"):
                out.append(f"{t['term']!r} can't cover {k!r} with the shot {t['shot']!r}.")
            elif (k == "social leads") != (t.get("source") in KINDS["social leads"]["look_in"]) and not (k == "photos" and t.get("source") == "flickr"):
                out.append(f"{t['term']!r} can't cover {k!r}: {'use a guided search on a social site' if k == 'social leads' else 'a social post is only a lead'}.")
            else:
                seen.add(k)
    why = {k.strip(): str(v).strip() for names, v in (plan.get("skipped_kinds") or {}).items() for k in names.split(",")}
    out += [f"skipped_kinds names {k!r}, which isn't a type of asset." for k in why if k not in KINDS]
    for k, about in KINDS.items():
        if k in seen and k in why:
            out.append(f"{k} is both searched and skipped. Choose one.")
        elif k not in seen and not why.get(k):
            out.append(f"No search for {k} ({about['about'][0].lower() + about['about'][1:]}). Try {', '.join(about['look_in'])}, or say why not in skipped_kinds.")
    return out


def skipped_sources(plan):
    """Every source a plan leaves out, with the reason. One reason can cover a few names, or a whole group."""
    out = {}
    for names, why in (plan.get("skipped") or {}).items():
        for n in (x.strip() for x in names.split(",")):
            for one in GROUPS.get(n, [n]):
                if one not in out or n not in GROUPS:  # a source's own reason beats its group's
                    out[one] = why
    return out


def script_needs(plan):
    """Everything the script needs to show, by its id."""
    return {n["id"]: {"shows": n["shows"], "part": p["part"]} for p in plan.get("parts") or [] for n in p.get("needs") or []}


def unplanned(plan, partial=False):
    """What still has to be worked out before a search. A follow-up search only needs its own terms finished."""
    out, terms, guided = [], plan["terms"], plan.get("guided") or []
    for p in plan.get("parts") or []:
        for n in p.get("needs") or []:
            if not n.get("id") or not n.get("shows"):
                stop(f"Everything {p['part']!r} needs to show takes an id and a line in shows.")
    needs = script_needs(plan)
    for t in terms + guided:
        if not str(t.get("look_for") or "").strip():
            out.append(f"{t.get('term')!r} needs look_for: what a good result looks like.")
        out += [f"{t.get('term')!r} is for {x}, which isn't in parts." for x in t.get("needs") or [] if x not in needs]
    for g in guided:
        if g.get("source") not in GUIDED or not g.get("term"):
            out.append(f"A guided search needs a term and a source from: {', '.join(GUIDED)}. Problem: {g}")
    for t in terms:
        out += search_problems(t)
    if partial:
        return out
    if not plan.get("parts"):
        out.append("The plan has no parts of the script. Make it again with: collect.py plan <concept link> <plan file>")
    pulled = plan.get("extracted") or {}
    out += [f"extracted needs {x}: list them from the concept, or [\"none\"]." for x in EXTRACTED if not isinstance(pulled.get(x), list) or not pulled[x]]
    out += [f"Say what {p['part']!r} needs to show." for p in plan.get("parts") or [] if not p.get("needs")]
    covered = {x for t in terms + guided for x in t.get("needs") or []}
    out += [f"No search looks for {i}: {n['shows']} ({n['part']})." for i, n in needs.items() if i not in covered]
    used, skipped = {n for t in terms for n in t.get("searches") or {}} | {g.get("source") for g in guided}, skipped_sources(plan)
    own = {x.strip() for k in plan.get("skipped") or {} for x in k.split(",")}
    out += [f"skipped names {n!r}, which isn't a source or a group. Groups: {', '.join(GROUPS)}." for n in own if n not in GROUPS and n not in ar.SEARCHES and n not in GUIDED]
    for n in [*ar.SEARCHES, *GUIDED]:
        if n in used and n in own:
            out.append(f"{n} is both searched and skipped. Choose one.")
        elif n not in used and not str(skipped.get(n) or "").strip():
            out.append(f"{n} isn't searched. Add a search for it, or say why not in skipped.")
    return out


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
        if "pixabay" in (t.get("searches") or {}) and t["shot"] != "graphics" and plan.get("filler", True) is not True:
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


def concept_folder(slug_):
    return next((d for d in (os.path.join(concept_data(), "concepts", s, slug_) for s in ("active", "saved", "used")) if os.path.isdir(d)), None)


def as_text(value, depth=0):
    """Any part of a concept as plain lines, so nothing is left out if concept-collector adds a field."""
    pad = "  " * depth
    if isinstance(value, dict):
        return "\n".join(f"{pad}- {k}: {v}" if not isinstance(v, (dict, list)) else f"{pad}- {k}:\n{as_text(v, depth + 1)}" for k, v in value.items() if v not in (None, "", [], {}))
    if isinstance(value, list):
        return "\n".join(as_text(v, depth) if isinstance(v, (dict, list)) else f"{pad}- {v}" for v in value)
    return f"{pad}{value}"


def whole_concept(concept, assets, script):
    """The approved concept on one page: story, facts with their quotes, timeline, people, places, sources, asset list and script."""
    s = dict(concept.get("sections") or {})
    known = {x["id"]: x for x in read_json(os.path.join(concept_data(), "sources.json"), [])}
    facts = "\n".join(f"{f['id']}: {f['text']}" + "".join(f"\n  {c.get('source')}: \"{c.get('quote')}\"" for c in f.get("citations") or []) for f in s.pop("facts", None) or [])
    sources = "\n".join(f"{i}: {known.get(i, {}).get('title', '')} {known.get(i, {}).get('url', '')} {known.get(i, {}).get('note', '')}".rstrip() for i in s.pop("sources", None) or [])
    for name in ("factcheck", "youtube", "titles", "description"):  # about checking and packaging, not the story
        s.pop(name, None)
    order = [n for n in ("summary", "direction", "plan", "notes", "uniqueness", "timeline") if n in s]
    pages = [(n.capitalize(), as_text(s[n])) for n in order + [n for n in s if n not in order]]
    pages += [("Facts", facts), ("Sources", sources), ("Asset list", as_text(assets)), ("Script", script.strip())]
    return f"# {concept['title']}\n\n" + "\n\n".join(f"# {name}\n\n{text}" for name, text in pages if text) + "\n\nEnd of the concept.\n"


def cmd_plan(store, a):
    """Turn a chosen concept into a search plan, and write the whole concept out to read first."""
    concept, assets = find_concept(a.link)
    folder = playlist_folder(store, concept["playlist"])
    sections = concept.get("sections") or {}
    facts = {f["id"]: f["text"] for f in sections.get("facts") or []}
    try:
        with open(os.path.join(concept_folder(concept["slug"]), "script.md"), encoding="utf-8") as f:
            script = f.read()
    except OSError:
        script = ""
    parts = re.findall(r"^## +(.+?)\s*$", script, re.M) or stop(f"\"{concept['title']}\" has no script yet. The concept-collector skill writes it.")
    out = os.path.abspath(a.out)
    read = os.path.splitext(out)[0] + "-concept.md"
    os.makedirs(os.path.dirname(read), exist_ok=True)
    with open(read, "w", encoding="utf-8") as f:
        f.write(whole_concept(concept, assets, script))
    notes = sections.get("notes") or {}
    names = lambda *lists: list(dict.fromkeys(x if isinstance(x, str) else x.get("name") or as_text(x).strip() for many in lists for x in many or [] if x))
    timeline = [x for x in sections.get("timeline") or [] if isinstance(x, dict)]
    everything = whole_concept(concept, assets, script)
    extracted = {"objects": [], "people": names(notes.get("people")), "places": names(notes.get("places"), *(x.get("places") for x in assets)),
                 "dates": names([str(x["date"]) for x in timeline if x.get("date")], [str(x["years"]) for x in assets if x.get("years")]),
                 "old_names": names(notes.get("oldNames"), *(x.get("oldNames") for x in assets)), "makers": [],
                 "patent_numbers": list(dict.fromkeys(re.findall(r"(?:\bUS\s?|\bNo\.?\s?|\bnumber\s|\bpatent(?: no\.?)?,?\s)#?(\d{1,2},\d{3},\d{3}|\d{3},\d{3}|\d{6,8})\b", everything, re.I))),
                 "events": names([x.get("event") for x in timeline])}
    plan = {"episode": concept["title"], "slug": concept["slug"], "playlist": folder, "filters": {"avoid": []}, "read": read,
            "concept": {"slug": concept["slug"], "site": concept["site"], "playlist": concept["playlist"], "story": (sections.get("summary") or {}).get("story", "")},
            "extracted": extracted, "assets": [x["term"] for x in assets], "parts": [{"part": p, "needs": []} for p in parts], "skipped": {}, "skipped_kinds": {}, "guided": [],
            "terms": [{"term": x["term"], "backup": x.get("backup", ""), "asset": x["term"], "shot": "", "look_for": "", "needs": [], "kinds": [], "searches": {}, "keyword": x["term"], "added": "",
                       "years": year_range(x.get("years")), "core": True, "shows": x.get("shows", ""), "fact": facts.get(x.get("fact"), ""),
                       "places": x.get("places") or [], "old_names": x.get("oldNames") or [], "avoid": x.get("avoid") or []} for x in assets]}
    write_json(out, plan)
    print(f"{concept['title']} ({folder}): {len(assets)} on its asset list, {len(parts)} parts in its script.\nPlan: {out}\nRead all of this before filling in the plan: {read}")


def missing_assets(plan):
    """Things on the concept's asset list that no term looks for."""
    return [x for x in plan.get("assets") or [] if x not in {t.get("asset") for t in plan["terms"]}]


def asset_note(source):
    """What a find is for, from the concept's asset list."""
    return {k: source[k] for k in ("asset", "shows", "fact", "avoid", "look_for", "needs", "kinds", "good", "not") if source.get(k)}


def b_roll(plan):
    """Every part of the script needs moving pictures and still ones to cover it."""
    if not script_needs(plan):
        return []  # unplanned() already asks for these
    out, seen = [], {"video": set(), "image": set()}
    for t in plan["terms"]:
        if t["shot"] not in EXTRAS:
            seen["video" if t["shot"] == "film" else "image"].update(t.get("needs") or [])
    for g in plan.get("guided") or []:
        seen["video" if g["source"] == "free-footage" else "image"].update(g.get("needs") or [])
    for p in plan["parts"]:
        ids = {n["id"] for n in p.get("needs") or []}
        for kind, how in (("video", "Add a term with shot film"), ("image", "Add a picture term")):
            if ids and not ids & seen[kind]:
                out.append(f"No {kind} search for {p['part']!r}. {how}, and put one of that part's needs on it.")
    asked = {n for t in plan["terms"] if t["shot"] == "film" for n in t.get("searches") or {}}
    if len(asked) < VIDEO_SOURCES:
        out.append(f"Video is searched in {len(asked)} sources. Use {VIDEO_SOURCES} or more: {', '.join(n for n in ARCHIVES if 'film' in ar.HOLDS.get(n, ()))}.")
    return out


def missing_shots(plan):
    return [s for s in ALL if s not in {t["shot"] for t in plan["terms"]}]


# --- Commands ---------------------------------------------------------------

def cmd_check(store, a):
    """Before a search: which terms ran lately, and which found nothing."""
    plan = read_plan(a.plan)
    need_playlist(store, plan)
    lines = []
    learned = {(x["archive"], norm(x["words"])): x for x in store.data.get("learned") or []}
    for t in plan["terms"]:
        names, want = term_archives(t)
        for n, words in ((n, w) for n in names for w in tries(t["searches"][n])):
            _, filters = filters_text(plan, t, n)
            old, past = store.last_search(search_key(words, n, filters, want)), learned.get((n, norm(words)))
            if old and days_since(old["at"]) < RECENT_DAYS:
                lines.append(f"REPEAT   {words!r} in {n}: ran {days_since(old['at'])} days ago, found {old['found']}. Replace it.")
            elif old and not old["found"]:
                lines.append(f"DEAD END {words!r} in {n}: found nothing last time. Try a shorter term.")
            elif past and past["found"] and not past["worked"]:
                lines.append(f"WEAK     {words!r} in {n}: nothing it found fit the story last time. Try other words.")
            if len(words.split()) > PROFILES[n].get("max_words", 5):
                lines.append(f"LONG     {words!r} in {n}: keep it to {PROFILES[n].get('max_words', 5)} words there.")
    lines += [f"SAME     {x}" for x in same_words(plan)]
    sent = " ".join([w for t in plan["terms"] for x in t["searches"].values() for w in [*tries(x), *(y for p in ("fields", "filters") for v in (x.get(p) or {}).values() for y in ar.every(v))]]
                    + [str(g.get("term")) for g in plan.get("guided") or []])
    used, numbers = set(norm(sent).split()), [re.sub(r"\D", "", w) for w in sent.split()]
    for kind in ("patent_numbers", "makers", "old_names"):
        for x in (plan.get("extracted") or {}).get(kind) or []:
            there = any(re.sub(r"\D", "", str(x)) in n for n in numbers) if kind == "patent_numbers" else set(norm(str(x)).split()) <= used
            if str(x).lower() != "none" and not there:
                lines.append(f"UNUSED   {x} ({kind.replace('_', ' ')}) is in the concept, but no search uses it.")
    if not any(t.get("core") is True for t in plan["terms"]):
        lines.append('NO CORE  mark the terms closest to the asset list with "core": true, so they run first.')
    lines += [f"UNDONE   {x}" for x in unplanned(plan)]
    lines += [f"B-ROLL   {x}" for x in b_roll(plan)]
    lines += [f"TYPE     {x}" for x in kind_problems(plan)]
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
    """A fingerprint that survives resizing, made with Pillow or the Mac's own sips. None if neither can read it, or it's nearly blank."""
    try:
        from PIL import Image
        px = list(Image.open(io.BytesIO(data)).convert("L").resize((9, 8)).tobytes())
    except Exception:  # no Pillow, or it can't read this one
        px = tiny_gray(data)
    return look_bits(px)


def look_bits(px):
    """72 shades of gray as a fingerprint."""
    if not px or len(px) != 72:
        return None
    bits = sum((px[r * 9 + c] > px[r * 9 + c + 1]) << (r * 8 + c) for r in range(8) for c in range(8))
    return f"{bits:016x}" if max(px) - min(px) > 12 and 4 < bin(bits).count("1") < 60 else None


def alike(a, b, most=4):
    return bool(a and b) and bin(int(a, 16) ^ int(b, 16)).count("1") <= most


def media_tool(name):
    return shutil.which(name) or next((p for p in (os.path.expanduser(f"~/.local/bin/{name}"), f"/opt/homebrew/bin/{name}", f"/usr/local/bin/{name}") if os.path.exists(p)), None)


def clip_print(path, kind):
    """A fingerprint of a film's pictures or a sound's loudness, which survives a new size or format. None if it can't be made."""
    probe, tool = media_tool("ffprobe"), media_tool("ffmpeg")
    if not probe or not tool:
        return None
    try:
        long = float(subprocess.run([probe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, timeout=30, check=True).stdout)
        if kind == "sound":
            raw = subprocess.run([tool, "-v", "error", "-t", "600", "-i", path, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True, timeout=90, check=True).stdout
            wave = array.array("h", raw[:len(raw) // 2 * 2])
            step = len(wave) // 40
            return {"seconds": round(long, 2), "loud": [round(sum(map(abs, wave[i * step:(i + 1) * step])) / step) for i in range(40)]} if step else None
        frames = [look_bits(list(subprocess.run([tool, "-v", "error", "-ss", str(long * at), "-i", path, "-frames:v", "1", "-vf", "scale=9:8:flags=area,format=gray", "-f", "rawvideo", "-"],
                                               capture_output=True, timeout=30, check=True).stdout)) for at in (0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9)]
        return {"seconds": round(long, 2), "frames": frames}
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def same_clip(a, b):
    """True when two films or two sounds are the same one, whole. A short cut from a longer one doesn't count."""
    if not a or not b or abs(a["seconds"] - b["seconds"]) > max(0.5, 0.02 * max(a["seconds"], b["seconds"])):
        return False
    if a.get("frames") and b.get("frames"):
        both = [(x, y) for x, y in zip(a["frames"], b["frames"]) if x and y]
        return len(both) >= 3 and sum(alike(x, y, 8) for x, y in both) >= 0.8 * len(both)
    if a.get("loud") and b.get("loud"):
        one, two = ([v - sum(c["loud"]) / 40 for v in c["loud"]] for c in (a, b))
        size = (sum(v * v for v in one) * sum(v * v for v in two)) ** 0.5
        steady = any(max(c["loud"]) < 1.3 * max(1, min(c["loud"])) for c in (a, b))  # a steady hum looks like every other hum
        return bool(size) and not steady and sum(x * y for x, y in zip(one, two)) / size > 0.98
    return False


def looks_same(a, b):
    """Compare two saved things by what's in them. Footage beats a preview picture when both have it."""
    if a.get("clip") and b.get("clip"):
        return same_clip(a["clip"], b["clip"])
    return alike(a.get("look"), b.get("look"))


def tiny_gray(data):
    """The picture as 9 x 8 shades of gray, through sips."""
    try:
        with tempfile.TemporaryDirectory() as folder:
            big, small = os.path.join(folder, "big"), os.path.join(folder, "small")
            with open(big, "wb") as f:
                f.write(data)
            subprocess.run(["sips", "-z", "8", "9", "-s", "format", "bmp", big, "--out", small], capture_output=True, timeout=60, check=True)
            with open(small, "rb") as f:
                bmp = f.read()
        start, wide, high, deep = int.from_bytes(bmp[10:14], "little"), int.from_bytes(bmp[18:22], "little"), int.from_bytes(bmp[22:26], "little", signed=True), bmp[28] // 8
        if (wide, abs(high)) != (9, 8) or deep not in (3, 4):
            return None
        line = (9 * deep + 3) // 4 * 4
        rows = [[sum(bmp[start + r * line + c * deep:start + r * line + c * deep + 3]) // 3 for c in range(9)] for r in range(8)]
        return [v for r in (reversed(rows) if high > 0 else rows) for v in r]
    except (OSError, subprocess.SubprocessError, IndexError):
        return None


def plain_link(url):
    """A link without the parts that don't change where it goes."""
    u = urllib.parse.urlsplit(str(url or "").strip())
    return re.sub(r"^www\.", "", u.netloc.lower()) + urllib.parse.unquote(u.path).rstrip("/") + ("?" + u.query if u.query else "")


def same_thing(a, b):
    """True when two finds are the same item under two names. One page can hold several pictures, so the file decides when both are known."""
    page = plain_link(a.get("url"))
    if page and page == plain_link(b.get("url")) and page.startswith("commons.wikimedia.org/wiki/File:"):
        return True
    one, two = plain_link(a.get("file")), plain_link(b.get("file"))
    if one and two:
        return one == two
    return bool(page) and page == plain_link(b.get("url")) and "file" in a and "file" in b


def shrink(data, kind="jpeg"):
    """A small copy for the board, made with Pillow or the Mac's own sips. None if neither can."""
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
            big, small = os.path.join(folder, "big" + (".svg" if kind == "png" else "")), os.path.join(folder, "small")
            with open(big, "wb") as f:
                f.write(data)
            subprocess.run(["sips", "-Z", "800", "-s", "format", kind, big, "--out", small], capture_output=True, timeout=60, check=True)
            with open(small, "rb") as f:
                return f.read()
    except (OSError, subprocess.SubprocessError):
        return None


def get_thumb(run_dir, n, url):
    if not url:
        return None, None
    try:
        data = ar.fetch(url, gap=0.15, timeout=25, binary=True, tries=2)
    except ar.ArchiveError:
        return None, None
    ext = file_type(data) or file_type(data, "graphic")
    if ext == ".svg":  # the concept site shows only plain pictures
        data = shrink(data, "png") or data
        ext = file_type(data, "graphic")
    elif len(data) > 400_000:  # some archives have no small copy, so make one
        small = shrink(data)
        if small:
            data, ext = small, ".jpg"
    if ext not in (".jpg", ".png", ".gif", ".webp", ".svg") or len(data) > 1_500_000:
        return None, None
    name = f"thumbs/{n:03}{ext}"
    os.makedirs(os.path.join(run_dir, "thumbs"), exist_ok=True)
    with open(os.path.join(run_dir, name), "wb") as f:
        f.write(data)
    return name, look_hash(data)


def add_lead(store, run, it, how):
    """Keep a copyrighted find as something the user could ask to use. It never goes on the board."""
    leads = store.data.setdefault("leads", [])
    if it["url"] and plain_link(it["url"]) not in {plain_link(x["url"]) for x in leads + store.data["permissions"]}:
        leads.append({"title": it["title"], "url": it["url"], "collection": it["collection"], "rights": it["rights"], "episode": run["episode"],
                      "run": run["id"], "look_for": how.get("look_for", ""), "term": how["term"], "added": now().isoformat()[:10]})


def add_result(store, run, it, how, removed):
    """Put one result on the board, or count why it was left off. Returns the board row if new."""
    first = (store.data.get("aliases") or {}).get(it["uid"]) or next((r["uid"] for r in run["results"] if same_thing(r, it)), None) \
        or next((u for u, v in store.data["items"].items() if u != it["uid"] and same_thing(v, it)), None)
    if first and it["uid"] not in store.data["items"]:
        it = {**it, "source_uid": it["uid"], "uid": first}  # found before under another name, so it's the same entry
    known = store.data["items"].get(it["uid"])
    row = next((r for r in run["results"] if r["uid"] == it["uid"]), None)
    if row:
        row["found_by"].append(how)
        if row["status"] == "use" and it["status"] != "use":  # two sources disagree on the rights, so the stricter one counts
            row.update(status="check", why=f"{it['archive']} lists it differently: {it['why']}")
        return None
    avoid = [w for w in (run["filters"].get("avoid") or []) if re.search(rf"\b{re.escape(w)}\b", it["title"], re.I)]
    if avoid:
        removed["on your avoid list"] += 1
        return None
    if it["status"] == "skip":
        removed["rights: " + it["why"]] += 1
        if it["why"] == "in copyright":
            add_lead(store, run, it, how)
        store.data["items"].setdefault(it["uid"], {**brief_item(it), "state": "skipped", "first": run["at"]})
        return None
    state = (known or {}).get("state", "new")
    if state == "new" and known:
        state = "seen"
    it = {**it, "terms": it.get("terms") or PROFILES.get(it["archive"], {}).get("notes", "")}
    row = {"n": max([r["n"] for r in run["results"]], default=0) + 1, **it, "shot": how["shot"], "found_by": [how], "state": state,
           "saved_as": (known or {}).get("saved_as"), "uses": suggest_uses(it, how["shot"]), "alike": None,
           "type": (known or {}).get("type") or asset_type(it), "keywords": (known or {}).get("keywords") or []}
    row["thumb_file"], look = get_thumb(store.run_dir(run["id"]), row["n"], it["thumb"])
    row["look"] = look if it["kind"] not in ("graphic", "sound") else None  # simple icons all look alike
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
    return {k: it[k] for k in ("title", "url", "file", "year", "archive", "why", "status")}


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
    if plan.get("retry_of"):
        if plan["retry_of"] in (store.data.get("retried") or []):
            stop("These searches already had their second try.")
        a.partial = True
    if missing_shots(plan) and not a.partial:
        stop("Every run covers all eight shot types, graphics and sounds. Missing: " + ", ".join(ALL[s] for s in missing_shots(plan)))
    if missing_assets(plan) and not a.partial:
        stop("Every run covers the concept's whole asset list. Missing: " + ", ".join(missing_assets(plan)))
    undone = unplanned(plan, a.partial) + same_words(plan) + ([] if a.partial else b_roll(plan) + kind_problems(plan))
    if undone:
        stop("Finish the plan before searching:\n" + "\n".join(undone))
    for t in plan["terms"]:
        term_archives(t)  # so a mistake stops the run before it starts
    needs = script_needs(plan)
    at = now()
    base = f"{at:%Y-%m-%d}-{plan['slug']}"
    n, run_id = 1, base
    while os.path.exists(store.run_dir(run_id)):
        n, run_id = n + 1, f"{base}-{n + 1}"
    run = {"id": run_id, "at": at.isoformat(), "episode": plan["episode"], "slug": plan["slug"], "playlist": plan["playlist"],
           "concept": plan["concept"], "filters": plan.get("filters") or {},
           "assets": {t["asset"]: asset_note(t) for t in plan["terms"] if t.get("asset")},
           "needs": {i: n for i, n in needs.items() if any(i in (t.get("needs") or []) for t in plan["terms"] + (plan.get("guided") or []))},
           "guided": plan.get("guided") or [], "skipped": plan.get("skipped") or {},
           "kinds": [k for k in KINDS if k != "social leads" and any(k in ar.every(t.get("kinds") or []) for t in plan["terms"] + (plan.get("guided") or []))],
           "results": [], "searches": [], "problems": [], "status": "unfinished", "options": {"limit": a.limit, "max": a.max, "again": a.again},
           "todo": [{"t": i, "archive": x, "word": 0} for i, t in enumerate(search_order(plan["terms"])) for x in t["searches"]], "left": [], "no_key": []}
    if plan.get("retry_of"):
        run["retry_of"] = plan["retry_of"]
    write_json(os.path.join(store.run_dir(run_id), "plan.json"), plan)  # so a stopped run can carry on by itself
    store.save_run(run)
    store.data["runs"].append(run_id)
    if plan.get("retry_of"):
        store.data.setdefault("retried", []).append(plan["retry_of"])
    store.save()
    print(f"Run name: {run_id}. If it stops early, carry on with: collect.py resume {run_id}")
    work(store, run, plan)


def cmd_resume(store, a):
    """Carry on with a run that was cut off, or whose sources were busy, blocked or failed."""
    run = store.run(a.run)
    if not run.get("todo"):
        stop(f"{run['id']} has nothing left to search.")
    plan = read_plan(os.path.join(store.run_dir(run["id"]), "plan.json"))
    need_playlist(store, plan)
    for job in run["todo"]:
        job.pop("why", None)
    print(f"Carrying on with {run['id']}: {len(run['todo'])} searches left.")
    work(store, run, plan)


def set_aside(run, group, why, names=None):
    """Leave a source's searches for a later resume."""
    for job in run["todo"]:
        if not job.get("why") and (job["archive"] in names if names else SHARED.get(job["archive"], job["archive"]) == group):
            job["why"] = why


def work(store, run, plan):
    """Run every search still on the run's list. Saves after each one. A busy source goes to the back of the queue."""
    terms, options = search_order(plan["terms"]), run["options"]
    holds, turns, down = {}, Counter(), Counter()
    group = lambda job: SHARED.get(job["archive"], job["archive"])
    while True:
        waiting = [x for x in run["todo"] if not x.get("why")]
        if not waiting:
            break
        job = next((x for x in waiting if holds.get(group(x), 0) <= time.time()), None)
        if job is None:
            first = min(holds[group(x)] for x in waiting)
            print(f"WAITING  every source left is busy. Next try at {net.clock(first)}. {len(run['results'])} finds are saved so far.")
            run = store.nap(max(1, first - time.time()), run)
            continue
        t, name = terms[job["t"]], job["archive"]
        years, filters = filters_text(plan, t, name)
        want, spec = term_archives(t)[1], t["searches"][name]
        after = {x["t"]: terms[x["t"]] for x in waiting if x["t"] != job["t"]}.values()
        video = sum(r["shot"] == "film" for r in run["results"])
        have = {r["shot"] for r in run["results"]} | {"film"}  # video has its own room
        got = {h.get("asset") for r in run["results"] for h in r["found_by"]}
        due = [x for x in after if x["shot"] != "film" and x.get("asset") and x["asset"] not in got and x["asset"] != t.get("asset")]
        held = KEEP_ASSET * len({x["asset"] for x in due}) + KEEP * len({x["shot"] for x in after} - have - {t["shot"]} - {x["shot"] for x in due})
        room = MOST_VIDEO - video if t["shot"] == "film" else options["max"] - (len(run["results"]) - video) - held
        if room < 1:
            run["left"].append(f"{spec['words'][0]} in {name}")
            run["todo"].remove(job)
            continue
        extra = {k: spec[k] for k in ("fields", "filters") if spec.get(k)}
        for at, words in enumerate(tries(spec)):
            if at < job["word"]:
                continue
            job["word"] = at
            key = search_key(words, name, filters, want)
            old = store.last_search(key)
            if old and days_since(old["at"]) < RECENT_DAYS and not options["again"]:
                print(f"skipped  {words!r} in {name}: ran {days_since(old['at'])} days ago")
                run["searches"].append({"term": words, "archive": name, "shot": t["shot"], "skipped": True})
                if old["usable"]:
                    break
                continue
            try:
                found = ar.SEARCHES[name](words, min(options["limit"], room), years=years, want=want, **extra)[:room]
            except ar.NoKey as e:
                run["no_key"].append(str(e))
                run["todo"] = [x for x in run["todo"] if x["archive"] != name]
                print(f"NO KEY   {e}")
                break
            except ar.Blocked as e:
                set_aside(run, group(job), str(e))
                print(f"BLOCKED  {e}")
                break
            except ar.Busy as e:
                turns[group(job)] += 1
                if turns[group(job)] > len(WAITS):
                    set_aside(run, group(job), f"still busy after {len(WAITS)} more tries ({e})")
                    print(f"DOWN     {name}: still busy after {len(WAITS)} more tries")
                else:
                    pause = max(e.wait, WAITS[turns[group(job)] - 1] * 60 * random.uniform(1, 1.2))
                    holds[group(job)] = time.time() + pause
                    print(f"BUSY     {name}: {e}. Trying again in about {round(pause / 60)} minutes, after the other sources.")
                break
            except (ar.ArchiveError, KeyError, TypeError, ValueError, AttributeError, IndexError) as e:
                down[name] += 1
                job["why"] = f"{words!r} failed ({str(e) or type(e).__name__})"
                print(f"FAILED   {words!r} in {name}: {e}")
                if down[name] >= 2:
                    set_aside(run, "", "it failed twice in a row, so the rest weren't tried", [name])
                break
            down[name] = 0
            removed, new, seen, usable = Counter(), 0, 0, 0
            for pos, it in enumerate(found, 1):
                how = {"term": words, "keyword": t.get("keyword", t["term"]), "added": t.get("added", ""),
                       "filters": filters, "archive": name, "shot": t["shot"], "position": pos, "date": run["at"][:10], **asset_note({**t, "good": spec.get("good"), "not": spec.get("not")})}
                before = it["uid"] in store.data["items"]
                dup = any(r["uid"] == it["uid"] for r in run["results"])
                row = add_result(store, run, it, how, removed)
                usable += it["status"] != "skip"
                if dup:
                    removed["duplicate in this run"] += 1
                elif row:
                    new += not before
                    seen += before
            rec = {"key": key, "at": now().isoformat(), "run": run["id"], "term": words, "keyword": t.get("keyword", t["term"]),
                   "added": t.get("added", ""), "archive": name, "filters": filters, "shot": t["shot"], "look_for": t["look_for"], "good": spec.get("good", ""), "not": spec.get("not", ""),
                   "t": job["t"], "found": len(found), "usable": usable, "new": new, "seen": seen, "removed": dict(removed)}
            store.data["searches"].append(rec)
            run["searches"].append(rec)
            job["word"] = at + 1
            store.save_run(run)
            store.save()
            print(f"found {len(found):3} usable {usable:3} new {new:3}  {words!r} in {name}")
            if usable:
                break
        if not job.get("why") and holds.get(group(job), 0) <= time.time() and job in run["todo"]:
            run["todo"].remove(job)
        store.save_run(run)
        store.save()
    run["status"] = "unfinished" if run["todo"] else "done"
    run["problems"] = problems(run)
    finish(store, run)
    print(f"\n{len(run['results'])} on the board. Run name: {run['id']}")
    for p in run["problems"]:
        print("NOTE " + p)
    if run["todo"]:
        print(f"{len(run['todo'])} searches are left. To do them: collect.py resume {run['id']}")
    for g in run["guided"]:
        print(f"{'ROBYN   ' if PROFILES[g['source']]['group'] == 'social' else 'TO DO   '} {g['term']!r} in {GUIDED[g['source']]}. Look for: {g['look_for']}")
    print(readiness(run)["line"])


def problems(run):
    """What the run couldn't do, worked out again each time it carries on."""
    out = list(dict.fromkeys(run["no_key"]))
    whys = defaultdict(list)
    for job in run["todo"]:
        whys[f"{job['archive']}: {job.get('why') or 'not searched yet'}"].append(job)
    out += [f"{why}" + (f". {len(jobs)} searches left" if len(jobs) > 1 else "") for why, jobs in whys.items()]
    for shot, label in ALL.items():
        if not any(r["shot"] == shot for r in run["results"]):
            tried = sorted({s["term"] for s in run["searches"] if s["shot"] == shot})
            out.append(f"{label}: nothing found. Tried {', '.join(tried) or 'no terms'}")
    if run["left"]:
        out.append(f"Not searched, because the run reached its limit of {run['options']['max']}: {'; '.join(run['left'])}")
    return out


def search_fits(run, s):
    """How the finds from one search were reviewed."""
    return [r.get("fit") for r in run["results"] if any(h["term"] == s["term"] and h["archive"] == s["archive"] for h in r["found_by"])]


def learn(store, run):
    """Keep which words worked at each source, for later plans."""
    rows = []
    for s in run["searches"]:
        if s.get("skipped") or s["archive"] not in ARCHIVES:
            continue
        fits = search_fits(run, s)
        if s["found"] and fits and not all(fits):
            continue  # not reviewed yet
        rows.append({"run": run["id"], "archive": s["archive"], "words": s["term"], "filters": s["filters"], "shot": s["shot"], "good": s.get("good", ""),
                     "found": s["found"], "fit": sum(f in ("proves", "scene") for f in fits), "worked": any(f in ("proves", "scene") for f in fits)})
    store.data["learned"] = [x for x in store.data.get("learned") or [] if x["run"] != run["id"]] + rows


def weak_searches(run):
    """(term number, source) pairs where nothing found was both free to use and on topic, with the words tried."""
    tried, good = defaultdict(list), set()
    for s in run["searches"]:
        if s.get("skipped") or s.get("t") is None:
            continue
        tried[(s["t"], s["archive"])].append(s["term"])
        if any(f != "off" for f in search_fits(run, s)):
            good.add((s["t"], s["archive"]))
    return {k: v for k, v in tried.items() if k not in good}


def cmd_retry(store, a):
    """Write a smaller plan for the searches that found nothing useful. Each run gets one retry."""
    run = store.run(a.run)
    if run.get("retry_of") or run["id"] in (store.data.get("retried") or []):
        stop("These searches already had their second try. Look in other sources, or by hand.")
    if [r for r in run["results"] if not r.get("fit")]:
        stop("Review the board first, so it's clear which searches were weak.")
    plan = read_json(os.path.join(store.run_dir(run["id"]), "plan.json")) or stop("This run is from before plans were kept, so it can't be retried.")
    weak, terms = weak_searches(run), []
    for i, t in enumerate(search_order(plan["terms"])):
        again = {n: {**t["searches"][n], "words": [], "keywords": [], "tried": w} for (k, n), w in weak.items() if k == i}
        if again:
            terms.append({**t, "searches": again})
    if not terms:
        print("Every search found something that fits. Nothing to retry.")
        return
    write_json(os.path.abspath(a.out), {**plan, "terms": terms, "guided": [], "retry_of": run["id"]})
    for t in terms:
        for n, x in t["searches"].items():
            print(f"WEAK     {t['term']!r} in {n}. Tried {', '.join(x['tried'])}. Wanted: {x.get('good') or t['look_for']}")
    print(f"Plan: {os.path.abspath(a.out)}\nWrite new words for each one, or take it out. Then run check and search on it.")


def cmd_sources(store, a):
    """What each source holds, how to ask it, and which words worked there before."""
    learned = store.data.get("learned") or []
    for n in a.names:
        if n not in PROFILES:
            stop(f"No source called {n}. Choose from: {', '.join(PROFILES)}")
    if not a.names:
        print("AUTOMATIC. For the fields and good words, run: collect.py sources <name> <name>")
        for n in ARCHIVES:
            p = PROFILES[n]
            print(f"  {n}: {p['holds']}. Best for {', '.join(p['good_for'])}. {p['places']}, {p['years']}. Has {', '.join(sorted(ar.HOLDS[n]))}." + (f" Needs {p['key']}." if p.get("key") else ""))
        print("\nBY HAND. A plan can skip a whole group at once.")
        for g, names in GROUPS.items():
            print(f"  {g}: " + "; ".join(f"{n} ({PROFILES[n]['holds']})" for n in names))
        return
    for n in a.names:
        p = PROFILES[n]
        print(f"\n{n}: {p['name']} ({p['how']}, {p['status']}, checked {p['checked']})\n  " + as_text({k: v for k, v in p.items() if k not in ("name", "how", "status", "checked", "group")}).replace("\n", "\n  "))
        rows = [x for x in learned if x["archive"] == n]
        for label, ok in (("WORKED", True), ("DIDN'T WORK", False)):
            said = list(dict.fromkeys(f"{x['words']} [{x['filters']}]" for x in reversed(rows) if x["worked"] is ok))[:12]
            if said:
                print(f"  {label} BEFORE: {'; '.join(said)}")


def cmd_types(store, a):
    """Every type of asset: what to search for, what other skills make, and what the rules leave out."""
    print("SEARCH FOR. A full run covers each one, or says why not in skipped_kinds.")
    for k, x in KINDS.items():
        print(f"  {k}: {x['about']}. Shot: {x['media'] if x['media'] != 'image' else 'any picture shot'}. Try {', '.join(x['look_in'])}.")
    for title, part in (("MADE, NOT FOUND", "made"), ("NOT ALLOWED", "not_allowed")):
        print(f"\n{title}")
        for k, why in TYPES_OF_ASSET[part].items():
            print(f"  {k}: {why}")


def cmd_renewal(store, a):
    """Look for a renewal of something first published in the US from 1931 to 1963."""
    if not 1931 <= a.year <= 1963:
        stop("Renewals matter only for work first published in the US from 1931 to 1963. Before that it's public domain. After that it renewed by itself.")
    rows = sources.renewals(a.title, a.year)
    for r in rows[:20]:
        print(f"RENEWED  {r['title'][:140]} ({r['author'][:60] or 'no author listed'}). Registered {r['registered']}, renewed {r['renewed']}, {r['id']}, in {r['list']}")
    print("A renewal means it's probably still in copyright. Check that it's the same work." if rows else "No renewal found with those words. That's evidence, not proof. Titles can differ, and stories and pictures inside can have their own renewals.")
    print("Also check by hand: https://onlinebooks.library.upenn.edu/cce/ (magazines) and https://www.copyright.gov/public-records/ (1978 on).")


def finish(store, run):
    store.save_run(run)
    store.save()
    out = os.path.join(store.run_dir(run["id"]), "board.html")
    board.write(out, run, stats(store, run), readiness(run), ALL, USES, REASONS, store.root)
    write_csv(store)
    print("Board: " + out)
    leads = sum(x["run"] == run["id"] for x in store.data.get("leads") or [])
    if leads:
        print(f"{leads} permission lead{'s' * (leads != 1)}: in copyright, so left off the board.")
        write_permissions(store)


def tell_concepts(kind, rows):
    """Hand new entries to concept-collector's own command, which checks them first. This script never writes to concept-data itself."""
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, f"{kind}.json")
        write_json(path, rows)
        script = os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "..", "concept-collector", "scripts", "run.sh")
        done = subprocess.run(["sh", script, "add", kind, path, "--data", concept_data()], capture_output=True, text=True, timeout=60)
    if done.returncode:
        stop(f"concept-collector didn't take the new {kind} entries: {(done.stderr or done.stdout).strip()}")


def cmd_log(store, a):
    """Record a run's searches, and any new sources, in the concept logs. Running it again adds nothing twice."""
    run, today = store.run(a.run), now().isoformat()[:10]
    about = run.get("concept") or {}
    if not about.get("slug") or not about.get("playlist"):
        stop("This run was made before searches were linked to a concept, so there's nowhere to log it.")
    waiting = [r["n"] for r in run["results"] if not r.get("fit")]
    if waiting:
        stop(f"Review the board first, so the log can say which searches worked. Not reviewed: {', '.join(map(str, waiting))}")
    notes = (read_json(a.notes) or stop(f"Can't read {a.notes}")) if a.notes else {}
    names = {**ARCHIVES, **GUIDED}
    merged = {}
    for s in run["searches"]:
        if s.get("skipped"):
            continue
        row = merged.setdefault((s["term"], s["archive"]), {**s, "found": 0, "usable": 0})
        row["found"] += s["found"]
        row["usable"] += s["usable"]
    rows = []
    for (term, archive), s in merged.items():
        fits = [r["fit"] != "off" for r in run["results"] if any(h["term"] == term and h["archive"] == archive for h in r["found_by"])]
        found = f"{s['found']} found, {s['usable']} with usable rights, {sum(fits)} fit the story" if s["found"] else "Nothing found"
        rows.append({"term": term, "description": s.get("good") or s.get("look_for") or "", "where": names.get(archive, archive), "date": s["at"][:10], "found": found, "reuse": "yes" if any(fits) else "no"})
    for s in notes.get("searches") or []:
        if not all(s.get(k) for k in ("term", "source", "look_for", "found")) or s.get("reuse") not in ("yes", "no"):
            stop(f"A search in the notes needs term, source, look_for, found, and reuse as yes or no. Problem: {s}")
        rows.append({"term": s["term"], "description": s["look_for"], "where": names.get(s["source"], s["source"]), "date": today, "found": s["found"], "reuse": s["reuse"]})
    try:
        with open(os.path.join(concept_data(), "keywords.csv"), encoding="utf-8", newline="") as f:
            had = {(r["term"], r["where"], r["concept"], r["date"]) for r in csv.DictReader(f)}
    except OSError:
        stop(f"Can't find the concept logs in {concept_data()}")
    fresh = {}
    for r in rows:
        key = (r["term"], r["where"], about["slug"], r["date"])
        if key not in had:
            fresh.setdefault(key, {**r, "concept": about["slug"], "playlist": about["playlist"], "purpose": "asset search"})
    plain = lambda url: re.sub(r"/+$", "", re.sub(r"#.*$", "", url))
    known = {plain(s["url"]): s for s in read_json(os.path.join(concept_data(), "sources.json"), [])}
    sources = []
    for s in notes.get("sources") or []:
        if not s.get("url") or not s.get("title"):
            stop(f"A source in the notes needs a title and url. Problem: {s}")
        old, extra = known.get(plain(s["url"])), {"usedBy": [about["slug"]], "lastOpened": today}
        if old:  # keep what concept-collector wrote, and only add to it
            note, new = old.get("note") or "", s.get("note") or ""
            sources.append({"url": s["url"], "note": note if new in note else f"{note.rstrip('. ')}. {new}" if note else new, "problems": s.get("problems") or [], **extra})
        else:
            sources.append({**s, **extra})
    if sources:
        tell_concepts("source", sources)
    if fresh:
        tell_concepts("keyword", list(fresh.values()))
    print(f"Logged {len(fresh)} searches and {len(sources)} sources in the concept logs." + (f" {len(rows) - len(fresh)} were already logged." if len(rows) > len(fresh) else ""))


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
    if [x for x in f.get("needs") or [] if x not in (run.get("needs") or {})]:
        stop(f"Those needs aren't on this run. It has: {', '.join(run.get('needs') or {}) or 'none'}")
    it = ar.item(slug(f["archive"]), hashlib.sha256(f["url"].encode()).hexdigest()[:12],
                 **{k: f.get(k) for k in ("title", "creator", "date", "collection", "url", "thumb", "file", "width", "height", "rights", "terms")},
                 kind=f.get("kind", "image"))
    removed = Counter()
    how = {"term": f["term"], "keyword": f.get("keyword", f["term"]), "added": f.get("added", ""), "filters": "guided search",
           "archive": f["archive"], "shot": f["shot"], "position": f.get("position") or "", "date": now().isoformat()[:10],
           **((run.get("assets") or {}).get(f.get("asset")) or {}), **{k: f[k] for k in ("needs", "look_for", "kinds") if f.get(k)}}
    if PROFILES.get(f["archive"], {}).get("group") == "social":
        stop("A post isn't an asset yet, because whoever made it owns it. Put it on the permission list with: collect.py permission <file>. If it's a copy of an archive's picture, add the archive's own page instead.")
    before = it["uid"] in store.data["items"]
    row = add_result(store, run, it, how, removed)
    rec = {"key": search_key(f["term"], slug(f["archive"]), "guided search", {"video": "film", "graphic": "graphics", "sound": "sounds"}.get(it["kind"], "image")), "at": now().isoformat(),
           "run": run["id"], **{k: how[k] for k in ("term", "keyword", "added", "archive", "filters", "shot")}, "look_for": how.get("look_for", ""), "found": 1,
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
    learn(store, run)
    finish(store, run)
    print(", ".join(f"{sum(r.get('fit') == k for r in rows.values())} {v.lower()}" for k, v in board.FITS.items()))
    todo = [n for n, r in rows.items() if not r.get("fit")]
    if todo:
        print("Not reviewed yet: " + ", ".join(todo))
    elif not run.get("retry_of") and run["id"] not in (store.data.get("retried") or []) and weak_searches(run):
        print(f"{len(weak_searches(run))} searches found nothing that fits. Try them once more with: collect.py retry {run['id']} <plan file>")
    print(readiness(run)["line"])


FOLDERS = ("Images", "Videos", "Documents", "Graphics", "Sounds")


def folder_for(row):
    if row["kind"] in ("video", "graphic", "sound"):
        return {"video": "Videos", "graphic": "Graphics", "sound": "Sounds"}[row["kind"]]
    return "Documents" if row["kind"] == "document" or row["shot"] == "documents" else "Images"


def source_file(row):
    if row["archive"] in ar.FILM_ONLY:
        return ar.film_file((row.get("source_uid") or row["uid"]).split(":", 1)[1])
    if row["archive"] == "nasa":
        return ar.nasa_file((row.get("source_uid") or row["uid"]).split(":", 1)[1])
    if row["archive"] == "dvids":
        return ar.dvids_file((row.get("source_uid") or row["uid"]).split(":", 1)[1])
    if row["archive"] in sources.FILES:
        return sources.FILES[row["archive"]]((row.get("source_uid") or row["uid"]).split(":", 1)[1])
    if not row["file"] and row.get("manifest"):
        return sources.manifest_picture(row["manifest"])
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
        again = row["n"] in a.keep_both
        if known.get("saved_as") and not (again and not known["saved_as"].startswith(run["playlist"] + "/")):
            print(f"No. {row['n']}: already saved as {known['saved_as']}. {share(store, run, row, known['saved_as'])}")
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
                data = ar.fetch(source_file(row), gap=1, timeout=1500, binary=True, tries=4)
                data = sources.unpack(data) if row["archive"] == "ambientcg" else data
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
        twin = next((v for v in store.data["items"].values() if v.get("sha256") == digest and v.get("saved_as")), None)
        if twin and not (again and not twin["saved_as"].startswith(run["playlist"] + "/")):
            print(f"No. {row['n']}: the same file is already saved as {twin['saved_as']}. {share(store, run, row, twin['saved_as'])}")
            continue
        row["look"] = row.get("look") or (look_hash(data) if row["kind"] in ("image", "document") else None)
        if ext == ".pdf":  # a PDF and a picture of its first page are both worth keeping
            row["look"] = None
        clip = None
        if row["kind"] in ("video", "sound"):
            with tempfile.NamedTemporaryFile(suffix=ext) as f:
                f.write(data)
                f.flush()
                clip = clip_print(f.name, row["kind"])
        near = next((v for v in store.data["items"].values() if v.get("saved_as") and looks_same(v, {"look": row["look"], "clip": clip})), None)
        if near and not again:
            print(f"No. {row['n']}: not saved. It seems to be the same as {near['saved_as']}, and only one copy is kept. If it's really a different one, add --keep-both {row['n']}")
            failed += 1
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
        log = [e for e in log if e["file"] != f"{folder_for(row)}/{name}"]  # an old entry whose file is gone
        log.append({
            "file": f"{folder_for(row)}/{name}", "title": row["title"], "creator": row["creator"], "date": row["date"],
            "collection": row["collection"], "source_url": row["url"], "rights_statement": row["rights"], "rights_basis": row["why"], "site_terms": row.get("terms", ""), "us_only": bool(row.get("us_only")),
            "date_retrieved": now().isoformat()[:10], "ai_generated": False, "confirmed_by_user": row["status"] == "check",
            "episode": run["episode"], "concept": (run.get("concept") or {}).get("slug") or "",
            "asset": next((h["asset"] for h in row["found_by"] if h.get("asset")), ""),
            "asset_type": row.get("type") or asset_type(row), "keywords": words, "keywords_in_file": tagged,
            "shot": ALL[row["shot"]], "suggested_uses": row["uses"], "on_screen_credit": credit,
            "description_source": source, "width": row["width"], "height": row["height"], "bytes": len(data), "found_by": how, "also_found_by": row["found_by"][1:]})
        write_json(log_path, log)
        row["state"], row["saved_as"] = "saved", rel
        if known.get("saved_as"):  # a second copy the user asked for, in another playlist
            known = {**known, "copies": [*(known.get("copies") or []), rel]}
            rel = known["saved_as"]
        store.data["items"][row["uid"]] = {**brief_item(row), **known, "state": "saved", "saved_as": rel, "sha256": digest, "look": row.get("look"), "clip": clip,
                                           "run": run["id"], "bytes": len(data), "saved_on": now().isoformat()[:10]}
        store.save()  # after each file, so a stopped run never forgets what it saved
        print(f"No. {row['n']}: saved {rel} ({len(data) / 1e6:.1f} MB)" + (" with keywords inside" if tagged else ""))
    finish(store, run)
    print(readiness(run)["line"])
    if failed:
        print(f"{failed} not saved. See above.")


def share(store, run, row, saved_as):
    """One copy can serve two concepts, so add this concept to its entry. The video step reads also_for."""
    concept = (run.get("concept") or {}).get("slug") or ""
    playlist, _, file = saved_as.partition("/")
    if playlist != run["playlist"]:
        return f"It's in another playlist, and the video step only looks in its own. Add --keep-both {row['n']} if this video needs it here too."
    path = os.path.join(store.root, playlist, "rights.json")
    log = read_json(path, [])
    entry = next((e for e in log if e["file"] == file), None)
    if not entry or not concept or concept == entry.get("concept") or concept in (entry.get("also_for") or []):
        return "Nothing to add."
    entry["also_for"] = [*(entry.get("also_for") or []), concept]
    write_json(path, log)
    return "It's now marked for this concept too."


def fold(store, drop, keep):
    """Make two history entries one. Finds from either name then land on the kept one, in old runs too. Returns the files it changed."""
    items = store.data["items"]
    old, kept = items.pop(drop), items[keep]
    items[keep] = {**old, **{k: v for k, v in kept.items() if v not in (None, "", [])}}
    if old.get("state") == "passed" and kept.get("state") != "saved":
        items[keep]["state"] = "passed"
    aliases = store.data.setdefault("aliases", {})
    aliases.update({k: keep for k, v in aliases.items() if v == drop})
    aliases[drop] = keep
    for run_id in store.data["runs"]:
        run = read_json(os.path.join(store.run_dir(run_id), "run.json"))
        row = next((r for r in (run or {}).get("results", []) if r["uid"] == drop), None)
        if not row:
            continue
        other = next((r for r in run["results"] if r["uid"] == keep), None)
        if other:
            other["found_by"] += row["found_by"]
            run["results"].remove(row)
        else:
            row.update(uid=keep, source_uid=row.get("source_uid") or drop)
            if items[keep].get("saved_as"):
                row.update(state="saved", saved_as=items[keep]["saved_as"])
        store.save_run(run)


def marked(store):
    """Finds the user has starred, used or declined on the concept site."""
    marks = read_json(os.path.join(store.dir, "marks.json"), {})
    return {uid for concept in marks.values() for uid, m in concept.items() if m}


def cmd_merge(store, a):
    """Two finds on one board are the same picture from two places. Keep the better one."""
    run = store.run(a.run)
    drop, keep = pick_rows(run, [a.drop, a.keep])
    if drop is keep:
        stop("Name two different finds.")
    if store.data["items"].get(drop["uid"], {}).get("saved_as") or drop["uid"] in marked(store):
        stop(f"No. {a.drop} is saved, or the user marked it on the site. Keep that one: merge {run['id']} {a.keep} {a.drop}")
    backup(store)
    fold(store, drop["uid"], keep["uid"])
    finish(store, store.run(run["id"]))
    print(f"No. {a.drop} is now part of No. {a.keep}.")


def backup(store):
    """Copy the history and runs before changing old entries."""
    to = os.path.join(store.dir, "backups", f"{now():%Y-%m-%d-%H%M%S}")
    for path in [store.path, *(os.path.join(store.run_dir(r), "run.json") for r in store.data["runs"])]:
        if os.path.exists(path):
            copy = os.path.join(to, os.path.relpath(path, store.dir))
            os.makedirs(os.path.dirname(copy), exist_ok=True)
            shutil.copy2(path, copy)
    return to


def cmd_duplicates(store, a):
    """Look for second copies of files and entries. --fix tidies entries only. --trash moves one file to the Trash."""
    items, found, logs, files = store.data["items"], 0, {}, {}
    for playlist in playlists(store):
        logs[playlist] = read_json(os.path.join(store.root, playlist, "rights.json"), [])
        for folder, inside, names in os.walk(os.path.join(store.root, playlist)):
            inside[:] = sorted(n for n in inside if n[0] != ".")
            kind = os.path.relpath(folder, os.path.join(store.root, playlist)).split(os.sep)[0]
            for name in sorted(names) if kind != "." else []:
                path = os.path.join(folder, name)
                if name.startswith(".") or not os.path.isfile(path):
                    continue
                sha = hashlib.sha256()
                with open(path, "rb") as f:
                    for part in iter(lambda: f.read(1 << 20), b""):
                        sha.update(part)
                one = files[os.path.relpath(path, store.root)] = {"sha": sha.hexdigest(), "look": None, "clip": None}
                if kind in ("Images", "Documents"):
                    with open(path, "rb") as f:
                        data = f.read()
                    one["look"] = None if data.startswith(b"%PDF") else look_hash(data)  # a PDF and a picture of its first page are both worth keeping
                elif kind in ("Videos", "Sounds"):
                    one["clip"] = clip_print(path, "video" if kind == "Videos" else "sound")
                    if not one["clip"]:
                        print(f"NOT READ {os.path.relpath(path, store.root)}: only an identical copy of it can be found")
    by_file = {v["saved_as"]: v for v in items.values() if v.get("saved_as")}
    for path, f in files.items():
        for x in ("look", "clip"):
            if path in by_file and f[x] and not by_file[path].get(x):
                by_file[path][x] = f[x]  # so the next search and save can compare with it
    names, pairs = list(files), []
    for i, x in enumerate(names):
        for y in names[i + 1:]:
            one, two = files[x], files[y]
            origin = by_file.get(x, {}).get("sha256")
            if one["sha"] == two["sha"] or (origin and origin == by_file.get(y, {}).get("sha256")):
                pairs.append((x, y, "the same file"))
            elif looks_same(one, two):
                pairs.append((x, y, "look alike"))
    if a.trash:
        trash_copy(store, a.trash, a.keep, pairs, logs)
        return
    for x, y, why in pairs:
        print(f"FILES    {x}\n         {y}\n         {why}")
    found += len(pairs)
    for playlist, log in logs.items():
        once = {}
        for e in log:
            if e["file"] in once:
                print(f"ENTRY    {playlist}/{e['file']} is in rights.json twice")
                found += 1
                old = once[e["file"]]
                also = [c for c in dict.fromkeys([*(old.get("also_for") or []), *(e.get("also_for") or []), e.get("concept")]) if c and c != old.get("concept")]
                old.update({k: v for k, v in e.items() if old.get(k) in (None, "", [])}, **({"also_for": also} if also else {}))
            else:
                once[e["file"]] = e
        for file in once:
            if f"{playlist}/{file}" not in files:
                print(f"NO FILE  {playlist}/{file} is in rights.json, but the file isn't there")
        for path in files:
            if path.startswith(playlist + "/") and path.split("/")[1] in FOLDERS and path.partition("/")[2] not in once:
                print(f"NO LOG   {path} has no entry in rights.json, so a video can't use it")
        if a.fix and len(once) < len(log):
            path = os.path.join(store.root, playlist, "rights.json")
            shutil.copy2(path, path[:-5] + f"-before-{now():%Y-%m-%d-%H%M%S}.json")
            write_json(path, list(once.values()))
    twins, uids, starred = [], list(items), marked(store)
    for i, x in enumerate(uids):
        y = next((y for y in uids[:i] if same_thing(items[x], items[y])), None)
        if y:
            both = [u for u in (x, y) if items[u].get("saved_as")]
            keep = both[0] if both else x if x in starred else y
            twins.append((y if keep == x else x, keep, len(both) == 2 or {x, y} <= starred))
    for drop, keep, stuck in twins:
        print(f"HISTORY  {items[keep]['title']}: {drop} is the same item as {keep}" + (". Both are saved or marked, so sort out the files first" if stuck else ""))
    found += len(twins)
    todo = [(d, k) for d, k, stuck in twins if not stuck]
    if a.fix and todo:
        to = backup(store)
        for drop, keep in todo:
            while keep in store.data["aliases"] if store.data.get("aliases") else False:
                keep = store.data["aliases"][keep]
            if drop in items and keep in items and drop != keep:
                fold(store, drop, keep)
        print(f"Merged {len(todo)} history entries. The old version is in {to}")
    store.save()
    print(f"{found} duplicate{'s' * (found != 1)} found in {len(files)} files and {len(uids)} history entries." if found else f"No duplicates in {len(files)} files and {len(uids)} history entries.")


def trash_copy(store, drop, keep, pairs, logs):
    """Move one copy to the Trash, and point everything at the one that stays."""
    if not keep or not any({drop, keep} == {x, y} for x, y, _ in pairs):
        stop("Name a pair from the duplicates list: duplicates --trash <copy to remove> --keep <copy to keep>")
    playlist, _, file = drop.partition("/")
    if keep.partition("/")[0] != playlist:
        stop("They're in different playlists, and each video only looks in its own. Keep both.")
    log, kept = logs[playlist], next((e for e in logs[playlist] if e["file"] == keep.partition("/")[2]), None)
    if not kept:
        stop(f"{keep} has no entry in rights.json. Keep the copy that has one.")
    gone = [e for e in log if e["file"] == file]
    also = [c for c in dict.fromkeys([*(kept.get("also_for") or []), *(c for e in gone for c in [e.get("concept"), *(e.get("also_for") or [])])]) if c and c != kept.get("concept")]
    if also:
        kept["also_for"] = also
    backup(store)
    bin_, name, n = os.path.expanduser("~/.Trash"), os.path.basename(drop), 1
    while os.path.exists(os.path.join(bin_, name)):
        n += 1
        name = f"{os.path.splitext(os.path.basename(drop))[0]} {n}{os.path.splitext(drop)[1]}"
    shutil.move(os.path.join(store.root, drop), os.path.join(bin_, name))
    write_json(os.path.join(store.root, playlist, "rights.json"), [e for e in log if e["file"] != file])
    uids = {v["saved_as"]: u for u, v in store.data["items"].items() if v.get("saved_as")}
    if uids.get(drop) and uids.get(keep):
        fold(store, uids[drop], uids[keep])
    elif uids.get(drop):
        store.data["items"][uids[drop]]["saved_as"] = keep
    store.save()
    print(f"Moved {drop} to the Trash. {keep} stays.")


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
    if any(plain_link(p["url"]) == plain_link(f["url"]) for p in store.data["permissions"]):
        stop("Already on the permission list.")
    store.data["permissions"].append({**f, "added": now().isoformat()[:10], "status": "not asked"})
    store.data["leads"] = [x for x in store.data.get("leads") or [] if x["url"] != f["url"]]
    store.save()
    write_permissions(store)


def write_permissions(store):
    lines = ["# Permission list", "", "You send these requests. Nothing is sent for you."]
    for p in store.data["permissions"]:
        lines += ["", f"## {p['title']}", "", f"- Collection: {p['collection']}", f"- Link: {p['url']}", f"- For: {p.get('episode', '')}",
                  f"- Why it's worth asking: {p['why']}", f"- Contact: {p['contact']}", f"- Fee: {p.get('fee') or 'not listed'}",
                  f"- Status: {p['status']}", "", "Draft request:", "",
                  f"> Hello, I make Yesterday's Everything, a history channel on YouTube. I'd like to use \"{p['title']}\" ({p['url']}) "
                  f"in an episode{' about ' + p['episode'] if p.get('episode') else ''}. The channel plans to earn money from ads. "
                  "Could you tell me if that's allowed, what it costs, how to credit it, and how to get the largest file? Thank you."]
    leads = store.data.get("leads") or []
    if leads:
        lines += ["", "# Leads to review", "", "Searches found these, and they're in copyright. Nobody has checked if they fit the story yet."]
    for x in leads:
        lines += ["", f"## {x['title']}", "", f"- Collection: {x['collection'] or 'not listed'}", f"- Link: {x['url']}", f"- For: {x['episode']}",
                  f"- Rights wording: {x['rights']}", f"- Found by: {x['term']}", f"- Looking for: {x['look_for'] or 'not noted'}"]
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
    clips = [r for r in run["results"] if r.get("kind") == "video" and r["state"] != "passed" and r.get("fit") != "off"]
    if len(full) >= 6 and thumb and clips:
        call = "Ready"
    elif len(full) >= 4 or thumb:
        call = "Needs another search"
    else:
        call = "Move it later"
    listed = list(run.get("assets") or {})
    got = {h.get("asset") for r in good for h in r["found_by"]} if listed else set()
    gaps = [x for x in listed if x not in got]
    about = f"Asset list: {len(listed) - len(gaps)} of {len(listed)} found in this run." + (f" Still missing: {', '.join(gaps)}." if gaps else "") if listed else ""
    needs = run.get("needs") or {}
    if needs:
        met = {x for r in good for h in r["found_by"] for x in h.get("needs") or []}
        short = [f"{n['shows']} ({n['part']})" for i, n in needs.items() if i not in met]
        about = (about + "\n" if about else "") + f"Script: {len(needs) - len(short)} of {len(needs)} needs found." + (f" Still missing: {'; '.join(short)}." if short else "")
    filler = sum(r["title"].startswith("Filler:") for r in clips)
    moving = {x for r in clips for h in r["found_by"] for x in h.get("needs") or []}
    bare = [p for p in dict.fromkeys(n["part"] for n in needs.values()) if not any(i in moving for i, n in needs.items() if n["part"] == p)]
    saved = sum(r["state"] == "saved" for r in clips)
    about = (f"Video: {len(clips) - filler} real, {filler} filler, {saved} saved." + (f" No video yet for: {', '.join(bare)}." if bare else "")) + ("\n" + about if about else "")
    if run.get("kinds"):
        there = {k for r in run["results"] if r["state"] != "passed" and r.get("fit") != "off" for h in r["found_by"] for k in ar.every(h.get("kinds") or [])}
        empty = [k for k in run["kinds"] if k not in there]
        about += f"\nAsset types: {len(run['kinds']) - len(empty)} of {len(run['kinds'])} found." + (f" Nothing yet for: {', '.join(empty)}." if empty else "")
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
    add("resume", cmd_resume, "carry on with a run that was cut off, or whose sources were busy or blocked", (("run",), {"nargs": "?", "default": "latest", "help": "a run name. The latest if left out"}))
    add("retry", cmd_retry, "write a plan for the searches that found nothing useful", run, (("out",), {"help": "where to write the plan"}))
    add("sources", cmd_sources, "what each source holds and how to ask it", (("names",), {"nargs": "*"}))
    add("types", cmd_types, "every type of asset, and where to look for it")
    add("renewal", cmd_renewal, "look for a copyright renewal, for US work from 1931 to 1963", (("title",), {}), (("year",), {"type": int}))
    add("add", cmd_add, "add a guided search find to a board", run, (("item",), {}))
    add("review", cmd_review, "mark how each find fits the story, its type and its keywords", run, (("marks",), {}))
    add("use", cmd_use, "set suggested uses, like 12=Thumbnail,Shorts", run, (("changes",), {"nargs": "+"}))
    add("save", cmd_save, "save picks by number", run, (("numbers",), {"type": int, "nargs": "+"}),
        (("--confirmed",), {"type": int, "nargs": "+", "default": [], "help": "'check first' numbers the user has approved"}),
        (("--keep-both",), {"type": int, "nargs": "+", "default": [], "help": "numbers the user wants saved even though a copy is there"}),
        (("--from",), {"dest": "source", "help": "a file the user already downloaded, for one number"}))
    add("merge", cmd_merge, "make two finds one entry, when they're the same picture from two places", run, (("drop",), {"type": int}), (("keep",), {"type": int}))
    add("duplicates", cmd_duplicates, "look for second copies of files and entries", (("--fix",), {"action": "store_true", "help": "merge double entries. Files aren't touched"}),
        (("--trash",), {"metavar": "FILE", "help": "a copy the user chose to remove, as the list shows it. It goes to the Trash"}), (("--keep",), {"metavar": "FILE", "help": "the copy that stays"}))
    add("pass", cmd_pass, "record passes, like 5=wrong-era", run, (("passes",), {"nargs": "+"}))
    add("permission", cmd_permission, "add to the permission list", (("item",), {}))
    add("log", cmd_log, "record a run's searches and new sources in the concept logs", run,
        (("notes",), {"nargs": "?", "help": "a file of guided searches that found nothing, and new sources"}))
    a = p.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(line_buffering=True)  # so a long search shows its progress
    store = Store(a.root)
    try:
        a.fn(store, a)
    finally:
        if getattr(store, "lock", None):
            store.lock.close()  # let the next command in straight away


if __name__ == "__main__":
    main()
