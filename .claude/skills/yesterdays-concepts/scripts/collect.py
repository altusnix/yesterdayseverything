#!/usr/bin/env python3
"""YesterdaysConcepts: search archives, build the picture board, save picks, keep the history.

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
import sys
import unicodedata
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


COMMON = set("""a an and are as at by for from how in into is it its of on or that the this to was were what when who why with your
american built first great greatest history lake lakes made michigan michigans new old story town true world""".split())


def key_words(value):
    """The words that say what a topic is about, with plurals and possessives folded together."""
    words = re.findall(r"[a-z0-9]+", slug(re.sub(r"['\u2019]s\b", "", str(value)), 400).replace("-", " "))
    return {w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in words if w not in COMMON}


def past_topics(store):
    """Every topic searched so far, plus the concept and script files in each playlist folder."""
    topics = {}
    for run_id in store.data["runs"]:
        run = store.run(run_id)
        c = run["concept"]
        t = topics.setdefault((run["playlist"], run["slug"]), {"playlist": run["playlist"], "name": run["episode"], "facts": [], "details": [], "keywords": [],
                                                               "saved": 0})
        t["last"] = run["at"][:10]
        t["facts"] += [x for x in (c.get("fact"), c.get("idea")) if x and x not in t["facts"]]
        t["details"] += [x for x in c.get("details") or [] if x not in t["details"]]
        t["keywords"] += [x for x in dict.fromkeys(s["keyword"] for s in run["searches"] if s.get("keyword")) if x not in t["keywords"]]
        t["saved"] += sum(r["state"] == "saved" and store.data["items"].get(r["uid"], {}).get("run") == run_id for r in run["results"])
    files = [{"playlist": p, "name": os.path.splitext(n)[0], "file": f"{p}/{kind}/{n}"} for p in playlists(store) for kind in ("Concepts", "Scripts")
             if os.path.isdir(os.path.join(store.root, p, kind)) for n in sorted(os.listdir(os.path.join(store.root, p, kind))) if n[0] not in "._"]
    used = [{"playlist": "topic-archive.md", "name": x.strip(" -*")} for x in read_topics(topic_file("archive"))[0] if re.match(r"[-*+|]|\d+[.)]", x)]
    return list(topics.values()), files, used


def cmd_topics(store, a):
    """What's been covered, so new topics can be fresh."""
    topics, files, used = past_topics(store)
    if a.compare:
        for idea in a.compare:
            mine, hits = key_words(idea), []
            for t in [*topics, *files, *used]:
                about = key_words(" ".join([t["name"], *t.get("facts", []), *t.get("details", [])]))
                shared = mine & about
                if len(shared) >= 2 or (shared and shared == mine) or shared & key_words(t["name"]):
                    hits.append(f"  close to {t['name']!r} in {t['playlist']} (shares: {', '.join(sorted(shared))})")
            print(f"{'CHECK' if hits else 'NEW  '} {idea}", *hits, sep="\n")
        return
    for t in topics:
        print(f"{t['playlist']}: {t['name']} (last searched {t['last']}, {t['saved']} saved)")
        for label, words in (("About", t["facts"]), ("Details", t["details"]), ("Keywords", t["keywords"])):
            if words:
                print(f"  {label}: {'; '.join(words)}")
    if files:
        print("\nCONCEPT AND SCRIPT FILES\n" + "\n".join("  " + f["file"] for f in files))
    if not topics and not files:
        print("Nothing covered yet.")
    for kind, label in (("backlog", "The user's own topic list"), ("archive", "Topics already used")):
        path = topic_file(kind)
        print(f"\n{label}: {path}{'' if os.path.exists(path) else ' (not there yet, it is made when first needed)'}")


def topic_file(kind="backlog"):
    """The user's own topic-backlog.md or topic-archive.md. Uses the one that's there, wherever it sits in the project."""
    name = f"topic-{kind}.md"
    project = os.environ.get("YE_PROJECT") or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), *[".."] * 4))
    found = []
    for folder, inside, names in os.walk(project):
        deep = os.path.relpath(folder, project).count(os.sep) >= 2
        inside[:] = [] if deep else [d for d in inside if d[0] != "." and d != "node_modules"]
        found += [os.path.join(folder, n) for n in names if n.lower() == name]
    if len(found) > 1:
        stop(f"There's more than one {name}. Ask the user which one to keep: " + ", ".join(found))
    if found:
        return found[0]
    return os.path.join(os.path.dirname(topic_file()) if kind == "archive" else os.path.join(project, "backlog"), name)


def read_topics(path, fresh=""):
    """The lines, the line ending, and where the headings are."""
    text = fresh
    if os.path.exists(path):
        with open(path, encoding="utf-8", newline="") as f:
            text = f.read()
    lines = text.splitlines()
    return lines, "\r\n" if "\r\n" in text else "\n", [i for i, x in enumerate(lines) if re.match(r"#{1,6}\s", x)]


def write_topics(path, lines, end):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(end.join(lines) + end)


def put_under(path, heading, new, fresh):
    """Add lines at the end of a heading's part, or start that heading at the bottom."""
    lines, end, heads = read_topics(path, fresh)
    at = next((i for i in heads if lines[i].strip("# \t").lower() == heading.lower()), None)
    if at is None:
        lines += [*([""] if lines and lines[-1].strip() else []), f"## {heading}", "", *new]
    else:
        spot = next((i for i in heads if i > at), len(lines))
        while spot > at + 1 and not lines[spot - 1].strip():
            spot -= 1
        lines[spot:spot] = ["", *new] if spot == at + 1 else new
    write_topics(path, lines, end)


def same_topic(lines, topic):
    mine = key_words(topic)
    return [x.strip() for x in lines if x.strip() and not x.startswith("#") and (topic.lower() in x.lower() or (len(mine) > 1 and mine <= key_words(x)))]


def cmd_idea(store, a):
    """Add one topic to topic-backlog.md, under its playlist. Every other line stays as it was."""
    names = {n.lower(): n for n in playlists(store)}
    if a.playlist and a.playlist.lower() not in names:
        stop(f"There's no playlist folder called '{a.playlist}'. Choose from: {', '.join(names.values())}")
    heading = names[a.playlist.lower()] if a.playlist else "Not sorted yet"
    topic, note = (" ".join(str(x or "").split()) for x in (a.topic, a.note))
    if not topic:
        stop("Give the topic some words.")
    path = topic_file()
    for where, label in ((path, "already on the list"), (topic_file("archive"), "already used, in topic-archive.md")):
        same = same_topic(read_topics(where)[0], topic)
        if same and not a.anyway:
            stop(f"That looks like one {label}, so nothing was added: " + " / ".join(same[:3]) + ". Add --anyway if the user still wants it.")
    new = f"- {topic}{': ' + note if note else ''} (added {now():%Y-%m-%d})"
    put_under(path, heading, [new], "# Topic backlog\n\nIdeas for future videos, by playlist. Add your own on any line.\n")
    print(f"Added under {heading}: {new[2:]}\n{path}")


def move_topic(line, playlist):
    """Move a used topic from topic-backlog.md to topic-archive.md, with any notes indented under it. Returns what happened."""
    path, archive = topic_file(), topic_file("archive")
    lines, end, heads = read_topics(path)
    want = line.strip()
    at = [i for i, x in enumerate(lines) if want and x.strip() == want]
    if len(at) != 1:
        return f"Nothing moved to the archive: {'no line' if not at else 'more than one line'} in topic-backlog.md is exactly {want!r}."
    at = at[0]
    if at in heads:
        level = len(re.match(r"#+", lines[at])[0])
        stop_at = next((i for i in heads if i > at and len(re.match(r"#+", lines[i])[0]) <= level), len(lines))
        block = [f"- {want.strip('# ')} (used {now():%Y-%m-%d})", *("  " + x if x.strip() else "" for x in lines[at + 1:stop_at])]
        while not block[-1].strip():
            block.pop()
    else:
        depth = len(lines[at]) - len(lines[at].lstrip())
        stop_at = at + 1
        while stop_at < len(lines) and lines[stop_at].strip() and len(lines[stop_at]) - len(lines[stop_at].lstrip()) > depth:
            stop_at += 1
        words = " | ".join(c.strip() for c in want.strip("|").split("|")) if want.startswith("|") else re.sub(r"^([-*+]|\d+[.)])\s+(\[.\]\s+)?", "", want)
        block = [f"- {words} (used {now():%Y-%m-%d})", *(x[depth:] for x in lines[at + 1:stop_at])]
    put_under(archive, playlist, block, "# Topic archive\n\nTopics already used, by playlist.\n")  # saved here before it leaves the backlog
    del lines[at:stop_at]
    write_topics(path, lines, end)
    return f"Moved to topic-archive.md under {playlist}: {block[0][2:]}"


def cmd_used(store, a):
    need_playlist(store, {"playlist": a.playlist})
    print(move_topic(a.line, a.playlist))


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
        lines.append('NO CORE  mark the terms closest to the main fact with "core": true, so they run first.')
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


def get_thumb(run_dir, n, url):
    if not url:
        return None, None
    try:
        data = ar.fetch(url, group="thumb", gap=0.15, timeout=25, binary=True)
    except ar.ArchiveError:
        return None, None
    ext = file_type(data)
    if len(data) > 400_000:  # some archives have no small copy, so make one
        try:
            from PIL import Image
            img = Image.open(io.BytesIO(data)).convert("RGB")
            img.thumbnail((800, 800))
            out = io.BytesIO()
            img.save(out, "JPEG", quality=82)
            data, ext = out.getvalue(), ".jpg"
        except Exception:  # without Pillow, the size limit below decides
            pass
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
    """The terms closest to the main fact, then one for each shot type, then the rest."""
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
    if plan.get("approved") is not True:
        stop("Show the user the concept first. Set \"approved\": true in the plan only after they say yes to collecting.")
    at = now()
    base = f"{at:%Y-%m-%d}-{plan['slug']}"
    n, run_id = 1, base
    while os.path.exists(store.run_dir(run_id)):
        n, run_id = n + 1, f"{base}-{n + 1}"
    run = {"id": run_id, "at": at.isoformat(), "episode": plan["episode"], "slug": plan["slug"], "playlist": plan["playlist"],
           "concept": plan["concept"], "filters": plan.get("filters") or {},
           "results": [], "searches": [], "problems": []}
    down, waiting, left = Counter(), search_order(plan["terms"]), []
    while waiting:
        t = waiting.pop(0)
        years, filters = filters_text(plan, t)
        names, want = term_archives(t)
        for name in names:
            have = {r["shot"] for r in run["results"]}
            held = KEEP * len({x["shot"] for x in waiting} - have - {t["shot"]})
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
                           "filters": filters, "archive": name, "shot": t["shot"], "position": pos, "date": run["at"][:10]}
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
    if plan.get("backlog_line") and run["results"]:
        try:
            print(move_topic(plan["backlog_line"], plan["playlist"]))
        except (OSError, UnicodeError) as e:
            print(f"NOTE The search is saved, but the topic didn't move to the archive: {e}")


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


def cmd_test(store, a):
    """Idea test: a quick count for each suggested fact. Not logged as a search."""
    if not a.asked:
        stop("The idea test searches the archives, so run it only when the user asks for it. Then add --asked.")
    ideas = read_json(a.ideas) or stop(f"Can't find {a.ideas}")
    for idea in ideas:
        seen, big, by, failed = set(), 0, Counter(), []
        for words in idea["terms"][:3]:
            for name in idea.get("archives") or ["commons", "loc"]:
                try:
                    for it in ar.SEARCHES[name](words, 8):
                        if it["status"] == "skip" or it["uid"] in seen:
                            continue
                        seen.add(it["uid"])
                        by[it["status"]] += 1
                        big += max(it["width"], it["height"]) >= 1920
                except (ar.ArchiveError, KeyError, TypeError, ValueError, AttributeError) as e:
                    failed.append(f"{name} ({e})")
        print(f"{idea['idea']}\n  {len(seen)} usable: {by['use']} free to use, {by['check']} to check first, {big} large"
              + (f"\n  Couldn't reach: {', '.join(sorted(set(failed)))}" if failed else ""))


def cmd_add(store, a):
    """Add something found by guided search, after its own page was opened."""
    run = store.run(a.run)
    f = read_json(a.item) or stop(f"Can't find {a.item}")
    for need in ("title", "url", "collection", "rights", "archive", "shot", "term"):
        if not str(f.get(need) or "").strip():
            stop(f"Missing '{need}'. Copy the rights wording from the item's own page.")
    if f["shot"] not in ALL or f.get("kind", "image") not in ("image", "video", "document", "graphic", "sound"):
        stop("The shot or kind isn't one the skill uses.")
    it = ar.item(slug(f["archive"]), hashlib.sha256(f["url"].encode()).hexdigest()[:12],
                 **{k: f.get(k) for k in ("title", "creator", "date", "collection", "url", "thumb", "file", "width", "height", "rights")},
                 kind=f.get("kind", "image"))
    removed = Counter()
    how = {"term": f["term"], "keyword": f.get("keyword", f["term"]), "added": f.get("added", ""), "filters": "guided search",
           "archive": f["archive"], "shot": f["shot"], "position": f.get("position") or "", "date": now().isoformat()[:10]}
    before = it["uid"] in store.data["items"]
    row = add_result(store, run, it, how, removed)
    rec = {"key": search_key(f["term"], slug(f["archive"]), "guided search", {"video": "film", "graphic": "graphics", "sound": "sounds"}.get(it["kind"], "image")), "at": now().isoformat(),
           "run": run["id"], **{k: how[k] for k in ("term", "keyword", "added", "archive", "filters", "shot")}, "found": 1,
           "usable": int(it["status"] != "skip"), "new": int(bool(row) and not before), "seen": int(bool(row) and before), "removed": dict(removed)}
    store.data["searches"].append(rec)
    run["searches"].append(rec)
    finish(store, run)
    print(f"Added as No. {row['n']}, marked {row['status']}: {row['why']}" if row else f"Not added: {dict(removed) or 'already on the board'}")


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
            "episode": run["episode"], "asset_type": row.get("type") or asset_type(row), "keywords": words, "keywords_in_file": tagged,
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
    return {"call": call, "filled": len(full), "empty": [SHOTS[s] for s in SHOTS if not filled[s]], "thumbs": thumb,
            "line": f"Readiness: {call}. {len(full)} of 8 shot types filled. Thumbnail images: "
                    + (", ".join(f"No. {n}" for n in thumb) or "none marked yet")}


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


def cmd_brief(store, a):
    """The script brief: a Markdown file for prompting the video script."""
    for run_id in a.runs:
        run = store.run(run_id)
        c, L = run["concept"], []
        facts = c.get("facts") or []
        solid, doubt = [f for f in facts if f.get("checked")], [f for f in facts if not f.get("checked")]

        def line(f):
            quote = f" \"{f['quote']}\"" if f.get("quote") else ""
            return f"- [{f['id']}] {f['text']}{quote} ({f.get('source', '')}, {f.get('url', '')})" + (f" **Why:** {f['doubt']}" if f.get("doubt") else "")

        saved = [r for r in run["results"] if r["state"] == "saved"]
        logs = {x["file"]: x for x in read_json(os.path.join(store.root, run["playlist"], "rights.json"), [])}

        def asset(r):
            log = logs.get(r["saved_as"].split("/", 1)[1], {})
            return f"- `{r['saved_as']}`: {r['title']}. {ALL[r['shot']]}. On screen: \"{log.get('on_screen_credit') or credits(r)[0]}\""

        mark = board.logo(store.root, "black", ' style="background:#fff;padding:8px"')  # the white patch keeps it readable in a dark preview
        L += [mark, ""] if mark else []
        L += [f"# Script brief: {run['episode']}", "", f"Playlist: {run['playlist']}. Made {now():%B %-d, %Y}.", "", "## Concept", "",
              f"- **Surprising fact:** {c.get('fact', '')}", f"- **Subject idea:** {c.get('idea', '')}", f"- **Why it matters today:** {c.get('today', '')}"]
        L += [f"- **{label}:** {c[k]}" for k, label in (("story", "The story"), ("origin", "Where it started"), ("ours", "What makes it ours")) if c.get(k)]
        if c.get("details"):
            L.append(f"- **Years, places, people and old names:** {', '.join(c['details'])}")
        L += ["", "## Checked facts", "", *(map(line, solid) if solid else ["None yet. Check the facts below against a primary source first."])]
        L += ["", "## Needs checking before it goes in the script", "", *(map(line, doubt) if doubt else ["Nothing."])]
        L += ["", "## Story outline", ""]
        used = set()
        for i, ch in enumerate(c.get("outline") or [], 1):
            rows = [r for r in saved if r["n"] in (ch.get("assets") or []) or r["shot"] in (ch.get("shots") or [])]
            used |= {r["n"] for r in rows}
            L += [f"{i}. **{ch['title']}:** {ch.get('about', '')}", *("   " + asset(r) for r in rows)]
        if not c.get("outline"):
            L.append("Not written yet.")
        rest = [r for r in saved if r["n"] not in used]
        L += ["", "## Other saved pictures and film", "", *(map(asset, rest) if rest else ["None." if saved else "No picks saved yet."])]
        L += ["", "## Two Shorts", "", *([f"- {s}" for s in c.get("shorts") or []] or ["Not written yet."])]
        rules = ["3,000 to 4,000 words, for a 20 to 30 minute video.",
                 "Cold open with the most surprising true fact, three to five chapters, then a short ending that ties back to today.",
                 "End every factual sentence with its source tag, like [S3]. Use only the facts and tags in this brief.",
                 "Leave out anything under \"Needs checking\", or mark it [CHECK].",
                 "Warm and plain. Short sentences, no em dashes, no hype words.",
                 "Never invent a source, quote, date or number. Where sources disagree, say so.",
                 "People who have died can be named. Name living people only for what they publicly did. Leave living private people unnamed.",
                 "For a crime or wrongdoing by a living person, use only the exact words of court records or official findings, and mark it [CHECK].",
                 "Add a visual note wherever a listed picture or clip fits, using its file name and on-screen credit.",
                 "Also write two Shorts of about 150 words each: one surprising fact, and one map or photo moment."]
        L += ["", "## Script rules", "", *[f"- {r}" for r in rules], "", "## Ready-to-paste prompt", "", "Paste this with the whole brief attached or above it.", "",
              "```text", f"Write the full narration script for a Yesterday's Everything episode: {run['episode']}.",
              "Use the attached script brief as your only source of facts.", f"Build it around this surprising fact: {c.get('fact', '')}",
              "Follow the story outline and every script rule in the brief.",
              "Finish with a list of any claims you were unsure about, so I can check them.", "```", ""]
        folder = os.path.join(store.root, run["playlist"], "Concepts")
        os.makedirs(folder, exist_ok=True)
        stem, k = f"{run['slug']}-{now():%Y-%m-%d}", 1
        name = stem + ".md"
        while os.path.exists(os.path.join(folder, name)):
            k += 1
            name = f"{stem}-{k}.md"
        with open(os.path.join(folder, name), "x", encoding="utf-8") as f:
            f.write("\n".join(L))
        print("Script brief: " + os.path.join(folder, name))


def cmd_concept(store, a):
    """Replace the concept on a run, after facts are checked or the outline is written."""
    run = store.run(a.run)
    run["concept"] = read_json(a.concept) or stop(f"Can't find {a.concept}")
    finish(store, run)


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
    add("topics", cmd_topics, "what's been covered, in every playlist",
        (("--compare",), {"nargs": "+", "metavar": "TOPIC", "help": "flag new ideas that are close to a past topic"}))
    add("idea", cmd_idea, "add a topic to the user's topic-backlog.md", (("topic",), {}), (("--playlist",), {"help": "leave out if it isn't decided"}),
        (("--note",), {"help": "one line on the story, with a source link if there is one"}), (("--anyway",), {"action": "store_true", "help": "add it even if it's close to one there"}))
    add("used", cmd_used, "move a used topic from topic-backlog.md to topic-archive.md", (("line",), {"help": "the whole line, exactly as it is in the file"}),
        (("--playlist",), {"required": True}))
    add("stats", cmd_stats, "what past searches found")
    add("alert", cmd_alert, "what just became public domain", (("--again",), {"action": "store_true"}))
    add("test", cmd_test, "count images for each suggested fact, only when the user asks", (("ideas",), {}),
        (("--asked",), {"action": "store_true", "help": "the user asked for this count"}))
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
    add("concept", cmd_concept, "update a run's concept", run, (("concept",), {}))
    add("sheet", cmd_sheet, "rebuild the contact sheet")
    add("brief", cmd_brief, "write script briefs", (("runs",), {"nargs": "+"}))
    a = p.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(line_buffering=True)  # so a long search shows its progress
    a.fn(Store(a.root), a)


if __name__ == "__main__":
    main()
