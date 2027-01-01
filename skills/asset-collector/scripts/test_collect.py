"""Run with: python3 -m unittest discover -s skills/asset-collector/scripts"""
import base64
import datetime
import io
import json
import os
import shutil
import subprocess
import struct
import sys
import tempfile
import types
import unittest
import urllib.parse
import zipfile
import zlib
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archives as ar  # noqa: E402
import collect  # noqa: E402
import net  # noqa: E402
import sources  # noqa: E402
import tags  # noqa: E402

JPG = b"\xff\xd8\xff\xe0"


def ask(*words, **more):
    """One source's search, as a plan writes it."""
    return {"words": list(words), "keywords": [f"{words[0]} tag"], "good": f"The real house, {words[0]}", "not": "Another house", **more}


def plan(**extra):
    return {"episode": "Test houses", "slug": "test-houses", "playlist": "Housing",
            "concept": {"slug": "test-houses", "story": "A story"},
            "terms": [{"term": f"{s} term", "backup": s, "shot": s, "keyword": "house", "look_for": "A real house", "needs": ["N1"],
                       "searches": {"prelinger" if s == "film" else "commons": ask(f"{s} term", s)}} for s in collect.ALL],
            "extracted": {x: ["none"] for x in collect.EXTRACTED},
            "parts": [{"part": "Cold open", "needs": [{"id": "N1", "shows": "The house"}]}], "guided": [],
            "skipped": {n: "Not about houses" for n in [*ar.SEARCHES, *collect.GUIDED] if n not in ("commons", "prelinger")},
            "skipped_kinds": {k: "Not in this story" for k in collect.KINDS}, **extra}


def use(term, *names):
    """Send a term to these archives, each with its own words, and give it what every term needs."""
    words = [w for w in (term["term"], term.get("backup")) if w]
    term.update(searches={n: ask(*(words if i == 0 else [f"{w} {n}" for w in words])) for i, n in enumerate(names)}, look_for=term.get("look_for") or "The real thing")
    return term


class Rights(unittest.TestCase):
    def test_wording(self):
        for words, want in {
            "No known restrictions on publication.": "use", "CC0": "use", "Public domain": "use",
            "https://creativecommons.org/publicdomain/mark/1.0/": "use", "CC BY-SA 4.0": "check",
            "https://creativecommons.org/licenses/by-nc/3.0/": "skip", "CC BY-ND 2.0": "skip", "Editorial use only": "skip",
            "Not in the public domain": "check", "Publication may be restricted.": "check", "Rights unknown": "skip", "": "check",
            "All rights reserved": "skip", "Rights status not evaluated": "skip",
            "http://rightsstatements.org/vocab/NoC-US/1.0/": "use", "http://rightsstatements.org/vocab/InC/1.0/": "skip",
            "http://rightsstatements.org/vocab/NoC-NC/1.0/": "skip", "http://rightsstatements.org/vocab/CNE/1.0/": "skip",
            "In Copyright": "skip", "In Copyright - Educational Use Permitted": "skip", "This item is in copyright.": "skip",
            "Not in copyright": "check", "No longer in copyright": "check", "May be in copyright": "check", "In copyright, CC BY 4.0": "check",
            "http://rightsstatements.org/vocab/UND/1.0/": "skip", "Copyright undetermined": "skip",
            "May be used for any lawful purpose, commercial or non-commercial": "check", "No restrictions for commercial use": "check",
            "For personal use only": "skip", "Todos los derechos reservados": "skip", "CC0 1.0. CC BY 4.0": "check",
            "Public domain in the US, in copyright elsewhere": "check", "Public domain. No longer in copyright": "use",
        }.items():
            self.assertEqual(ar.judge(words)[0], want, words)

    def test_year_moves_on_january_first(self):
        self.assertEqual(ar.public_domain_before(datetime.date(2026, 12, 31)), 1931)
        self.assertEqual(ar.public_domain_before(datetime.date(2027, 1, 1)), 1932)

    def test_a_date_alone_never_means_use(self):
        self.assertEqual(ar.judge("", 1900)[0], "check")


    def test_library_of_congress_films_are_kept_to_check(self):
        notice = ("The Library of Congress is not aware of any U.S. copyright or other restrictions in the vast majority of motion pictures in these collections. "
                  "In rare cases, copyrighted motion pictures may be used only for educational purposes.")
        self.assertEqual(ar.judge(notice, 1902)[0], "check")
        self.assertEqual(ar.judge("May be used only for educational purposes.", 1902)[0], "skip")


class Archives(unittest.TestCase):
    def test_sizes_are_read_from_the_file(self):
        self.assertEqual(ar.measure(b"\x89PNG\r\n\x1a\n" + b"\0\0\0\rIHDR" + struct.pack(">II", 640, 480)), (640, 480))
        tif = b"II*\0" + struct.pack("<IH", 8, 2) + struct.pack("<HHII", 256, 4, 1, 3292) + struct.pack("<HHIHH", 257, 3, 1, 4096, 0)
        self.assertEqual(ar.measure(tif), (3292, 4096))
        self.assertEqual(ar.measure(JPG + b"nonsense"), (0, 0))

    def test_a_missing_key_is_named_and_nothing_is_sent(self):
        with mock.patch.object(ar, "setting", lambda n: ""), mock.patch.object(ar, "fetch", side_effect=AssertionError):
            for search in (ar.search_dpla, ar.search_dvids):
                with self.assertRaises(ar.NoKey):
                    search("ship", 3)

    def answer(self, data):
        return mock.patch.object(ar, "setting", lambda n: "k"), mock.patch.object(ar, "fetch_json", lambda url, **kw: data)

    def test_dpla(self):
        docs = [{"id": "a1", "dataProvider": {"name": "A library"}, "isShownAt": "http://lib.test/1", "object": "http://lib.test/t.jpg",
                 "rights": "http://rightsstatements.org/vocab/NoC-US/1.0/",
                 "sourceResource": {"title": ["Ore boat"], "date": [{"displayDate": "1912"}], "creator": ["Someone"]}},
                {"id": "a2", "sourceResource": {"title": "Kept", "rights": ["All rights reserved"]}}]
        key, web = self.answer({"docs": docs})
        with key, web:
            a, b = ar.search_dpla("ore boat", 5)
        self.assertEqual((a["title"], a["year"], a["collection"], a["status"], a["file"]), ("Ore boat", 1912, "A library", "use", ""))
        self.assertEqual(b["status"], "skip")

    def test_dvids(self):
        key, web = self.answer({"results": [{"id": "image:1", "title": "Cutter", "date": "1958-11-19T00:00:00Z", "credit": "Courtesy Photo",
                                             "unit_name": "Coast Guard", "width": "4000", "height": 3000, "thumbnail": "https://d.test/t.jpg",
                                             "url": "https://www.dvidshub.net/image/1"}]})
        with key, web:
            a, = ar.search_dvids("cutter", 5)
        self.assertEqual((a["status"], a["width"], a["year"]), ("check", 4000, 1958))
        key, web = self.answer({"results": {"files": [{"src": "https://d.test/s.mp4", "type": "video/mp4", "size": 5},
                                                      {"src": "https://d.test/b.mp4", "type": "video/mp4", "size": 50}]}})
        with key, web:
            self.assertEqual(ar.dvids_file("video:1"), "https://d.test/b.mp4")
        key, web = self.answer({"results": [{"id": "graphics:7", "title": "Poster", "source_file": "https://d.test/7.png"}]})
        with key, web:
            a, = ar.search_dvids("poster", 5, want="graphics")
        self.assertEqual((a["url"], a["file"]), ("https://www.dvidshub.net/graphic/7", "https://d.test/7.png"))


    def test_smithsonian_asks_only_for_free_pictures(self):
        sent = []
        with mock.patch.object(ar, "setting", lambda n: "k"), mock.patch.object(ar, "fetch_json", lambda url, **kw: sent.append(urllib.parse.unquote_plus(url)) or {}):
            ar.search_smithsonian("butter churn", 3)
        self.assertIn('media_usage:"CC0"', sent[0])  # or the others fill the page and push the free ones out

    def test_pixabay_is_marked_filler_and_credited_honestly(self):
        key, web = self.answer({"hits": [{"id": 5, "pageURL": "https://pixabay.com/photos/5", "tags": "boxcar, train", "user": "Sam",
                                          "webformatURL": "https://p.test/w.jpg", "largeImageURL": "https://p.test/l.jpg"}]})
        with key, web:
            a, = ar.search_pixabay("boxcar", 1)
        self.assertEqual((a["title"], a["status"], a["file"]), ("Filler: boxcar, train", "check", "https://p.test/l.jpg"))
        self.assertEqual(collect.credits(a)[0], "Illustration only, Pixabay")


    def test_a_busy_answer_is_a_failure_not_an_empty_result(self):
        busy = json.dumps({"error": {"code": "cirrussearch-too-busy-error", "info": "Search is currently too busy."}})
        with mock.patch.object(ar, "fetch", lambda url, **kw: busy), mock.patch.object(ar.time, "sleep", lambda s: None):
            with self.assertRaisesRegex(ar.ArchiveError, "too busy"):
                ar.search_commons("steam whistle", 3, want="sounds")

    def test_nara(self):
        rec = {"naId": 7, "title": "Breakwater", "useRestriction": {"status": "Unrestricted"}, "productionDates": [{"logicalDate": "1935-05-01"}],
               "digitalObjects": [{"objectUrl": "https://s3.test/a.jpg", "objectFileSize": 5}, {"objectUrl": "https://s3.test/b.pdf", "objectFileSize": 9}]}
        maybe = {**rec, "naId": 8, "useRestriction": {"status": "Restricted - Possibly"}}
        key, web = self.answer({"body": {"hits": {"hits": [{"_source": {"record": r}} for r in (rec, maybe)]}}})
        with key, web:
            a, b = ar.search_nara("breakwater", 5)
        self.assertEqual((a["status"], a["year"], a["file"]), ("use", 1935, "https://s3.test/a.jpg"))
        self.assertEqual(b["status"], "check")

    def test_nara_gets_the_exact_category_names_and_headers_it_asks_for(self):
        sent = []
        with mock.patch.object(ar, "setting", lambda n: "k"), mock.patch.object(ar, "fetch_json", lambda url, **kw: sent.append((url, kw["header"])) or {}):
            for term, want in (("Muskegon", "image"), ("Muskegon map", "image"), ("Muskegon", "film"), ("Muskegon", "sounds")):
                ar.search_nara(term, 3, want=want)
        for (url, header), name in zip(sent, ("Photographs and other Graphic Materials", "Maps and Charts", "Moving Images", "Sound Recordings")):
            self.assertIn(name, url.replace("+", " ").replace("%20", " "))  # one wrong capital and it refuses the search
            self.assertEqual(header.splitlines(), ["Content-Type: application/json", "x-api-key: k"])

    @unittest.skipUnless(shutil.which("sips"), "needs the Mac's own picture tool")
    def test_a_huge_picture_gets_a_small_preview_without_pillow(self):
        row = b"\0" + os.urandom(1200 * 3)
        chunk = lambda kind, body: struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))
        big = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1200, 900, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(row * 900, 0)) + chunk(b"IEND", b"")
        self.assertGreater(len(big), 1_500_000)
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(ar, "fetch", lambda *a, **k: big), mock.patch.dict(sys.modules, {"PIL": None}):
            name, _ = collect.get_thumb(folder, 1, "https://x.test/big.png")
            with open(os.path.join(folder, name), "rb") as f:
                small = f.read()
        self.assertEqual((name, ar.measure(small)), ("thumbs/001.jpg", (800, 600)))

    def test_file_types(self):
        for data, kind, want in ((b"OggS..", "sound", ".ogg"), (b"OggS..", "video", ".ogv"), (b"RIFF1234WAVE", "sound", ".wav"), (b"ID3", "sound", ".mp3"),
                                 (b"<?xml version='1.0'?><svg>", "graphic", ".svg"), (b"<html><svg>", "graphic", None), (b"<svg>", "image", None)):
            self.assertEqual(collect.file_type(data, kind), want)


class Runs(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = os.path.join(self.tmp.name, "Playlists Assets")
        os.makedirs(os.path.join(self.root, "Housing"))
        self.calls, self.files = [], {}

        def fake(name):
            def search(term, limit, years=None, want="image"):
                self.calls.append((name, term))
                if term.endswith("term") and "details" in term:
                    return []  # makes the backup run
                n = abs(hash(term)) % 10**8
                return [ar.item(name, n, title=f"{term} picture", url=f"https://x.test/{n}", file=f"https://x.test/{n}.jpg", width=4000,
                                height=3000, rights="Public domain"),
                        ar.item(name, "same", title="Shared", url="https://x.test/s", file="https://x.test/s.jpg", rights="CC BY 4.0"),
                        ar.item(name, f"{n}nc", title="No", url="https://x.test/no", rights="CC BY-NC 4.0")]
            return search

        def fetch(url, **kw):
            return self.files.get(url, JPG + url.encode())

        for p in (mock.patch.object(collect, "VIDEO_SOURCES", 1), mock.patch.dict(ar.SEARCHES, {n: fake(n) for n in ar.SEARCHES}), mock.patch.object(ar, "fetch", fetch),
                  mock.patch.object(ar, "film_file", lambda i: f"https://x.test/{i}.film")):
            p.start()
            self.addCleanup(p.stop)

    def do(self, *args):
        out = io.StringIO()
        with mock.patch.object(sys, "argv", ["collect.py", "--root", self.root, *map(str, args)]), redirect_stdout(out):
            collect.main()
        return out.getvalue()

    def file(self, data):
        path = os.path.join(self.tmp.name, "in.json")
        with open(path, "w") as f:
            json.dump(data, f)
        return path

    def latest(self):
        return collect.Store(self.root).run("latest")

    def number(self, start):
        return next(r["n"] for r in self.latest()["results"] if r["title"].startswith(start))

    def test_playlists_come_from_the_folders(self):
        for name in ("Ships", "Crimes", "Search history", ".hidden"):
            os.makedirs(os.path.join(self.root, name), exist_ok=True)
        self.assertEqual(self.do("playlists").split("\n")[:-1], ["1. Crimes", "2. Housing", "3. Ships"])
        with self.assertRaisesRegex(SystemExit, "Choose from: Crimes, Housing, Ships"):
            self.do("search", self.file({**plan(), "playlist": "Old Crimes"}))

    def concept(self, slug="porch-swing", folder="active", assets=True, approved=True, **extra):
        """A made-up concept-data folder, like the one concept-collector keeps."""
        data = os.path.join(self.tmp.name, "concept-data")
        here = os.path.join(data, "concepts", folder, slug)
        os.makedirs(here)
        collect.write_json(os.path.join(data, "playlists.json"), [{"id": "homes", "name": "Homes", "otherNames": ["Housing"]}])
        collect.write_json(os.path.join(here, "concept.json"), {
            "slug": slug, "title": "The first porch swing", "playlist": "homes", "site": f"homes/{slug}",
            "approvals": {"pitch": None, "concept": {"by": "Robyn"} if approved else None, "script": None},
            "sections": {"summary": {"story": "Who hung it."}, "facts": [{"id": "F1", "text": "It hung on rope."}]}, **extra})
        with open(os.path.join(here, "script.md"), "w") as f:
            f.write("## Cold open\n\nA swing creaks [S1].\n\n## Chapter 1: Rope\n\nIt hung on rope [S1].\n")
        collect.write_json(os.path.join(data, "sources.json"), [{"id": "S1", "title": "Porch book", "url": "https://x.test/book/", "note": "Page 4", "goodFor": "Dates"}])
        with open(os.path.join(data, "keywords.csv"), "w") as f:
            f.write("term,description,where,concept,playlist,date,purpose,found,reuse\n")
        if assets:
            collect.write_json(os.path.join(here, "asset-search.json"), [
                {"term": "porch swing", "backup": "swing", "shows": "A swing on a porch", "fact": "F1", "years": "1900-1910", "places": ["Ohio"],
                 "oldNames": ["glider"], "avoid": ["Playground swings"]},
                {"term": "swing patent", "backup": "patent", "shows": "The drawing", "fact": "F1", "years": "", "places": [], "oldNames": [], "avoid": []}])
        env = mock.patch.dict(os.environ, {"YE_PROJECT": self.tmp.name})
        env.start()
        self.addCleanup(env.stop)

    def draft(self, link):
        out = os.path.join(self.tmp.name, "plan.json")
        said = self.do("plan", link, out)
        with open(out) as f:
            return json.load(f), said

    def test_a_concept_link_becomes_a_plan_with_its_whole_asset_list(self):
        self.concept()
        for link in ("http://localhost:8795/homes/porch-swing/keywords.html", "http://localhost:9000/homes/porch-swing/", "porch-swing",
                     "/Users/x/Yesterdays Everything/Concept Collection/homes/porch-swing/index.html#assets"):
            p, said = self.draft(link)
            self.assertEqual((p["episode"], p["slug"], p["playlist"]), ("The first porch swing", "porch-swing", "Housing"))
            self.assertEqual([t["term"] for t in p["terms"]], ["porch swing", "swing patent"])
        a, b = p["terms"]
        self.assertEqual((a["backup"], a["years"], a["core"], a["shot"]), ("swing", [1900, 1910], True, ""))
        self.assertEqual((a["shows"], a["fact"], a["avoid"]), ("A swing on a porch", "It hung on rope.", ["Playground swings"]))
        self.assertIsNone(b["years"])
        self.assertIn("2 on its asset list", said)
        self.assertEqual(self.calls, [])

    def test_the_project_is_found_from_the_real_folder_and_through_the_link(self):
        project = os.path.realpath(os.path.join(os.path.dirname(os.path.realpath(__file__)), "..", "..", ".."))
        link = os.path.join(project, ".claude", "skills", "asset-collector")
        self.assertEqual(os.path.realpath(link), os.path.join(project, "skills", "asset-collector"))
        with mock.patch.dict(os.environ):
            os.environ.pop("YE_PROJECT", None)
            for folder in (link, os.path.realpath(link)):
                with mock.patch.object(collect, "__file__", os.path.join(folder, "scripts", "collect.py")):
                    self.assertEqual(collect.concept_data(), os.path.join(project, "concept-data"))

    def test_copyrighted_finds_become_permission_leads(self):
        def find(term, limit, years=None, want="image"):
            return [ar.item("commons", "lake", title="Snow on the lake", url="https://x.test/lake", collection="A university", rights="In Copyright"),
                    ar.item("commons", "nc", title="Other", url="https://x.test/nc", rights="CC BY-NC 4.0")]
        with mock.patch.dict(ar.SEARCHES, {n: find for n in ar.SEARCHES}):
            out = self.do("search", self.file(plan()))
        self.assertEqual(self.latest()["results"], [])
        self.assertIn("1 permission lead", out)
        path = os.path.join(self.root, "Search history", "permission-list.md")
        with open(path) as f:
            text = f.read()
        self.assertEqual(text.count("https://x.test/lake"), 1)  # found by every term, listed once
        for words in ("Leads to review", "A university", "A real house"):
            self.assertIn(words, text)
        self.assertNotIn("x.test/nc", text)
        self.assertNotIn("Draft request", text)
        self.do("permission", self.file({"title": "Snow on the lake", "url": "https://x.test/lake", "collection": "A university", "contact": "not listed", "why": "Shows snow"}))
        with open(path) as f:
            text = f.read()
        self.assertIn("Draft request", text)
        self.assertNotIn("Leads to review", text)
        with mock.patch.dict(ar.SEARCHES, {n: find for n in ar.SEARCHES}):
            self.assertNotIn("permission lead", self.do("search", self.file(plan()), "--again"))

    def test_the_whole_concept_is_written_out_to_read_first(self):
        self.concept(sections={"summary": {"story": "Who hung it."}, "facts": [{"id": "F1", "text": "It hung on rope.", "citations": [{"source": "S1", "quote": "a rope swing"}]}],
                               "timeline": [{"date": "1902", "event": "First sold", "sources": ["S1"]}], "sources": ["S1"],
                               "notes": {"people": ["Ada Swing"], "oldNames": ["glider"]}, "plan": {"questions": ["Who sat first?"]}})
        p, said = self.draft("porch-swing")
        self.assertEqual([x["part"] for x in p["parts"]], ["Cold open", "Chapter 1: Rope"])
        self.assertIn(p["read"], said)
        with open(p["read"]) as f:
            text = f.read()
        for words in ("Who hung it.", "F1: It hung on rope.", "a rope swing", "1902", "Porch book", "https://x.test/book/", "Ada Swing", "glider", "Who sat first?", "A swing creaks", "Playground swings"):
            self.assertIn(words, text)

    def test_a_search_cannot_start_until_the_plan_is_worked_out(self):
        for change, words in (
            (lambda p: p.update(parts=[]), "script"),
            (lambda p: p["parts"].append({"part": "Ending", "needs": []}), "Ending"),
            (lambda p: p["parts"][0]["needs"].append({"id": "N2", "shows": "The porch"}), "N2"),
            (lambda p: p["terms"][0].update(look_for=""), "look_for"),
            (lambda p: p["terms"][0].update(needs=["N9"]), "N9"),
            (lambda p: p["terms"][0].update(searches={}), "searches"),
            (lambda p: p["terms"][0].update(searches={"prelinger": ask("house")}), "prelinger"),
            (lambda p: p["skipped"].pop("nasa"), "nasa"),
            (lambda p: p["skipped"].update(nasa=" "), "nasa"),
            (lambda p: p["skipped"].pop("google-patents"), "google-patents"),
            (lambda p: p["skipped"].update(commons="No"), "commons"),
            (lambda p: p.update(guided=[{"source": "google-patents", "term": "US1"}]), "look_for"),
        ):
            p = plan()
            change(p)
            with self.assertRaisesRegex(SystemExit, words):
                self.do("search", self.file(p))
        self.assertEqual(self.calls, [])

    def test_each_source_gets_its_own_words(self):
        p = plan()
        use(p["terms"][0], "commons")["searches"] = {"commons": ask("snurfer"), "nara": ask("Muskegon 1970")}
        del p["skipped"]["nara"]
        self.assertNotIn("SAME", self.do("check", self.file(p)))
        self.do("search", self.file(p))
        self.assertIn(("nara", "Muskegon 1970"), self.calls)
        self.assertNotIn(("nara", "snurfer"), self.calls)
        del p["skipped"]["loc"]
        p["terms"][1]["searches"] = {n: ask("house") for n in ("commons", "nara", "loc")}
        self.assertIn("SAME", self.do("check", self.file(p)))
        with self.assertRaisesRegex(SystemExit, "same words in 3"):
            self.do("search", self.file(p))
        p["terms"][1]["searches"] = {"commons": ask("house"), "nara": ask("dwelling", good="The real house, house"), "loc": ask("homes", keywords=["house tag"])}
        out = self.do("check", self.file(p))
        self.assertIn("same description of a good result in 2 archives: commons, nara", out)
        self.assertIn("same keywords in 2 archives: commons, loc", out)
        p["terms"][1]["searches"] = {"commons": ask("house"), "nara": {**ask("dwelling"), "keywords": ["dwelling"]}}
        with self.assertRaisesRegex(SystemExit, "only repeat its words"):
            self.do("search", self.file(p))

    def test_a_sources_keywords_are_tried_after_its_words(self):
        p = plan()
        p["terms"][0]["searches"] = {"commons": ask("details nothing term", keywords=["Dwellings"])}
        self.do("search", self.file(p))
        mine = [w for n, w in self.calls if w in ("details nothing term", "Dwellings")]
        self.assertEqual(mine, ["details nothing term", "Dwellings"])

    def test_every_type_of_asset_is_searched_or_has_a_reason(self):
        p = plan()
        del p["skipped_kinds"]["ambience"]
        with self.assertRaisesRegex(SystemExit, "No search for ambience"):
            self.do("search", self.file(p))
        self.assertIn("TYPE     No search for ambience", self.do("check", self.file(p)))
        wide, sounds = (next(t for t in p["terms"] if t["shot"] == s) for s in ("wide", "sounds"))
        wide["kinds"] = ["ambience"]
        self.assertIn("can't cover 'ambience'", self.do("check", self.file(p)))
        wide["kinds"], sounds["kinds"] = [], ["ambience"]
        self.assertNotIn("TYPE", self.do("check", self.file(p)))
        wide["kinds"] = ["photos", "maps"]
        del p["skipped_kinds"]["photos"], p["skipped_kinds"]["maps"]
        self.assertIn("Asset types: 3 of 3 found", self.do("search", self.file(p)))
        n = [r["n"] for r in self.latest()["results"] if any("ambience" in (h.get("kinds") or []) for h in r["found_by"])]
        self.do("pass", "latest", *(f"{x}=other" for x in n))
        self.assertIn("Nothing yet for: ambience", collect.readiness(self.latest())["line"])

    def test_asset_types_only_name_sources_that_can_be_searched(self):
        for k, x in collect.KINDS.items():
            for n in x["look_in"]:
                with self.subTest(f"{k} {n}"):
                    self.assertIn(n, {**collect.ARCHIVES, **collect.GUIDED})
                    if n in ar.HOLDS and x["media"] != "any":
                        self.assertIn(x["media"], ar.HOLDS[n])
        self.assertIn("newsreels", self.do("types"))

    def test_social_posts_are_leads_and_never_assets(self):
        p = plan(guided=[{"source": "facebook", "term": "old porch photos", "look_for": "A family's own photo", "kinds": ["social leads"]}])
        del p["skipped"]["facebook"], p["skipped_kinds"]["social leads"]
        self.assertIn("ROBYN    'old porch photos' in Facebook", self.do("search", self.file(p)))
        post = {"title": "Porch", "url": "https://facebook.test/1", "collection": "Facebook", "rights": "CC BY 4.0", "archive": "facebook", "shot": "wide", "term": "old porch photos"}
        with self.assertRaisesRegex(SystemExit, "permission list"):
            self.do("add", "latest", self.file(post))
        self.do("permission", self.file({**post, "contact": "not listed", "why": "Shows the porch"}))

    def test_the_board_says_what_the_script_still_needs(self):
        p = plan()
        p["parts"].append({"part": "Ending", "needs": [{"id": "N2", "shows": "The empty lot"}]})
        p["guided"] = [{"source": "usgs-topoview", "term": "Ohio map", "look_for": "The lot in 1920", "needs": ["N2"]}]
        del p["skipped"]["usgs-topoview"]
        with mock.patch.object(collect, "b_roll", lambda plan: []):
            out = self.do("search", self.file(p))
        self.assertIn("Script: 1 of 2 needs found. Still missing: The empty lot (Ending)", out)
        self.assertIn("Ohio map", out)
        self.assertIn("The real house", self.board())
        out = self.do("add", "latest", self.file({"title": "Lot", "url": "https://x.test/lot", "collection": "C", "rights": "Public domain", "archive": "usgs-topoview",
                                                  "shot": "documents", "term": "Ohio map", "needs": ["N2"]}))
        self.assertIn("Script: 2 of 2 needs found", out)

    def searched(self):
        self.concept()
        p = plan()
        p["concept"] = {"slug": "porch-swing", "playlist": "homes", "story": "A story"}
        self.do("search", self.file(p))

    def reviewed(self):
        self.searched()
        rows = self.latest()["results"]
        self.do("review", "latest", self.file({str(r["n"]): {"fit": "off" if r["title"].startswith("people") else "scene", "why": "x"} for r in rows}))

    def logged(self, *args):
        """Runs log with concept-collector's command stood in for. Returns what it was given."""
        sent = {}

        def run(cmd, **kw):
            with open(cmd[4]) as f:
                sent[cmd[3]] = json.load(f)
            self.assertEqual(cmd[5:], ["--data", os.path.join(self.tmp.name, "concept-data")])
            return mock.Mock(returncode=0, stdout="", stderr="")
        with mock.patch.object(collect.subprocess, "run", run):
            out = self.do("log", "latest", *args)
        return sent, out

    def test_searches_are_logged_after_review_and_only_once(self):
        self.searched()
        with self.assertRaisesRegex(SystemExit, "Review"):
            self.do("log", "latest")
        for r in self.latest()["results"]:
            self.do("review", "latest", self.file({str(r["n"]): {"fit": "scene" if r["title"] == "wide term picture" else "off", "why": "x"}}))
        sent, _ = self.logged()
        rows = {r["term"]: r for r in sent["keyword"]}
        self.assertEqual({k: rows["wide term"][k] for k in ("description", "where", "concept", "playlist", "purpose", "reuse")},
                         {"description": "The real house, wide term", "where": "Wikimedia Commons", "concept": "porch-swing", "playlist": "homes", "purpose": "asset search", "reuse": "yes"})
        self.assertIn("1 fit", rows["wide term"]["found"])
        self.assertEqual((rows["people term"]["reuse"], rows["details term"]["found"]), ("no", "Nothing found"))
        with open(os.path.join(self.tmp.name, "concept-data", "keywords.csv"), "a") as f:
            for r in sent["keyword"]:
                f.write(f"{r['term']},x,{r['where']},{r['concept']},homes,{r['date']},asset search,x,yes\n")
        sent, out = self.logged()
        self.assertEqual(sent, {})
        self.assertIn("already logged", out)

    def test_new_sources_are_logged_without_losing_old_notes(self):
        self.reviewed()
        path = os.path.join(self.tmp.name, "notes.json")
        collect.write_json(path, {"searches": [{"term": "US1", "source": "google-patents", "look_for": "The drawing", "found": "Nothing", "reuse": "no"}],
                                  "sources": [{"title": "Other title", "url": "https://x.test/book", "note": "Has a photo", "type": "primary"},
                                              {"title": "New", "url": "https://x.test/new", "note": "A map", "type": "primary"}]})
        sent, _ = self.logged(path)
        old, new = sent["source"]
        self.assertEqual((old["note"], old["usedBy"], "title" in old), ("Page 4. Has a photo", ["porch-swing"], False))
        self.assertEqual((new["title"], new["usedBy"], new["lastOpened"]), ("New", ["porch-swing"], collect.now().isoformat()[:10]))
        self.assertIn("Google Patents", {r["where"] for r in sent["keyword"]})

    def test_years_are_read_from_plain_words(self):
        for words, want in (("1966", [1966, 1966]), ("1966-1980", [1966, 1980]), ("1966\u20131980", [1966, 1980]), ("1920s", [1920, 1929]), ("", None), ("unknown", None)):
            self.assertEqual(collect.year_range(words), want, words)

    def test_a_link_that_cannot_be_used_says_why(self):
        self.concept("no-list", assets=False)
        self.concept("not-yet", approved=False)
        self.concept("good", folder="saved")
        for link, words in (("http://localhost:8795/homes/nope/", "No concept matches.*good"), ("http://localhost:8795/", "No concept matches"),
                            ("no-list", "no asset list yet"), ("not-yet", "hasn't been approved")):
            with self.assertRaisesRegex(SystemExit, words):
                self.draft(link)

    def test_a_link_to_a_playlist_with_no_folder_stops(self):
        self.concept(playlist="medicine")
        with self.assertRaisesRegex(SystemExit, "no playlist folder called 'medicine'"):
            self.draft("porch-swing")

    def test_a_plan_needs_a_linked_concept_and_every_asset_on_the_list(self):
        with self.assertRaisesRegex(SystemExit, "collect.py plan"):
            self.do("search", self.file({**plan(), "concept": {"story": "Made up"}}))
        self.concept()
        p, _ = self.draft("porch-swing")
        with self.assertRaisesRegex(SystemExit, "needs words and a shot"):
            self.do("search", self.file(p))
        for t in p["terms"]:
            use(t, "commons")["shot"] = "details"
        p["terms"] = p["terms"][:1] + plan()["terms"]
        self.assertIn("MISSING  'swing patent'", self.do("check", self.file(p)))
        with self.assertRaisesRegex(SystemExit, "swing patent"):
            self.do("search", self.file(p))
        self.assertEqual(self.calls, [])

    def test_the_board_says_what_each_find_is_for_and_what_is_still_missing(self):
        self.concept()
        p, _ = self.draft("porch-swing")
        for t in p["terms"]:
            use(t, "commons")["shot"] = "details"
        p.update({k: plan()[k] for k in ("parts", "skipped", "skipped_kinds", "extracted")}, terms=p["terms"] + plan()["terms"])
        real = ar.SEARCHES["commons"]
        with mock.patch.dict(ar.SEARCHES, {"commons": lambda term, *a, **k: [] if "patent" in term else real(term, *a, **k)}):
            out = self.do("search", self.file(p))
        self.assertIn("Asset list: 1 of 2 found in this run. Still missing: swing patent.", out)
        for words in ("A swing on a porch", "It hung on rope.", "Playground swings", "Still missing: swing patent"):
            self.assertIn(words, self.board())
        out = self.do("add", "latest", self.file({"title": "Drawing", "url": "https://x.test/p", "collection": "C", "rights": "Public domain",
                                                  "archive": "google-patents", "shot": "documents", "term": "swing patent", "asset": "swing patent"}))
        self.assertIn("Asset list: 2 of 2 found", out)
        with self.assertRaisesRegex(SystemExit, "asset list"):
            self.do("add", "latest", self.file({"title": "D", "url": "https://x.test/q", "collection": "C", "rights": "CC0", "archive": "x",
                                                "shot": "documents", "term": "x", "asset": "nope"}))
        n = self.number("Drawing")
        self.assertIn("1 of 2 found", self.do("review", "latest", self.file({str(n): {"fit": "off", "why": "Wrong patent"}})))

    def test_one_asset_cannot_use_up_the_run(self):
        def many(term, limit, years=None, want="image"):
            return [ar.item("commons", f"{term}{i}", title=f"{term} {i}", url=f"https://x.test/{term}{i}", rights="CC0") for i in range(limit)]
        p = plan()
        p["assets"] = [f"thing {i}" for i in range(14)]
        p["terms"] = [use({"term": a, "asset": a, "shot": "details", "core": True}, "commons", "loc", "dpla") for a in p["assets"]] + p["terms"]
        p["skipped"] = {k: v for k, v in p["skipped"].items() if k not in ("loc", "dpla")}
        with mock.patch.dict(ar.SEARCHES, {n: many for n in ar.SEARCHES}):
            out = self.do("search", self.file(p))
        self.assertIn("14 of 14 found", out)
        self.assertIn("8 of 8 shot types", out)
        self.assertLessEqual(sum(r["shot"] != "film" for r in self.latest()["results"]), 60)

    def test_concept_work_is_gone(self):
        for old in ("topics", "idea", "used", "test", "brief", "concept"):
            with self.assertRaises(SystemExit), mock.patch.object(sys, "stderr", io.StringIO()):
                self.do(old)

    def test_every_shot_type_is_required(self):
        with self.assertRaises(SystemExit):
            self.do("search", self.file({**plan(), "terms": plan()["terms"][:3]}))

    def test_sounds_and_graphics_get_their_own_folders(self):
        def find(term, limit, years=None, want="image"):
            kind = ar.KINDS[want]
            return [ar.item("commons", term, title=term, url=f"https://x.test/{kind}?{term}", file=f"https://x.test/{kind}?{term}", kind=kind, rights="CC0", seconds=65)]
        self.files = {"https://x.test/sound?sounds term": b"ID3 toot", "https://x.test/graphic?graphics term": b"<svg></svg>"}
        with mock.patch.dict(ar.SEARCHES, {n: find for n in ar.SEARCHES}):
            self.do("search", self.file(plan()))
            out = self.do("save", "latest", self.number("sounds"), self.number("graphics"))
        self.assertIn("Housing/Sounds/test-houses-sounds-sounds-term.mp3", out)
        self.assertIn("Housing/Graphics/test-houses-graphics-graphics-term.svg", out)
        self.assertIn("8 of 8 shot types", out)
        self.assertIn("1:05 long", self.board())
        self.assertIn("<audio", self.board())

    def test_every_part_needs_video_and_pictures(self):
        p = plan()
        p["parts"].append({"part": "Chapter 1: Roofs", "needs": [{"id": "N2", "shows": "A roof going on"}]})
        p["guided"] = [{"source": "google-patents", "term": "roof", "look_for": "x", "needs": ["N2"]}]
        del p["skipped"]["google-patents"]
        with self.assertRaisesRegex(SystemExit, "No video search for 'Chapter 1: Roofs'"):
            self.do("search", self.file(p))
        self.assertIn("B-ROLL   No video", self.do("check", self.file(p)))
        next(t for t in p["terms"] if t["shot"] == "film")["needs"].append("N2")
        self.do("search", self.file(p))
        with mock.patch.object(collect, "VIDEO_SOURCES", 3):
            self.assertIn("Video is searched in 1 sources", self.do("check", self.file(p)))

    def test_a_picked_video_goes_in_videos_with_its_rights(self):
        self.do("search", self.file(plan()))
        row = next(r for r in self.latest()["results"] if r["shot"] == "film" and r["status"] == "use")
        row_kind = {**row, "kind": "video"}
        store = collect.Store(self.root)
        run = store.run("latest")
        run["results"] = [row_kind if r["n"] == row["n"] else r for r in run["results"]]
        store.save_run(run)
        store.lock.close()
        with mock.patch.object(ar, "fetch", lambda url, **k: b"\0\0\0\x18ftypmp42" + b"clip"):
            out = self.do("save", "latest", row["n"])
        self.assertIn("saved Housing/Videos/", out)
        self.assertIn("1 saved", out)
        entry, = self.rights()
        self.assertTrue(entry["file"].endswith(".mp4"))
        self.assertEqual(entry["rights_statement"], "Public domain")

    def test_readiness_counts_video_and_names_parts_without_it(self):
        needs = {"N1": {"shows": "a", "part": "Cold open"}, "N2": {"shows": "b", "part": "Ending"}}
        rows = [{"state": "new", "shot": s, "uses": ["Thumbnail"], "n": n, "title": "x", "found_by": [{"needs": ["N1"]}]} for n, s in enumerate(collect.SHOTS)]
        still = collect.readiness({"results": rows, "needs": needs})
        self.assertIn("No video yet for: Cold open, Ending", still["line"])
        self.assertEqual(still["call"], "Needs another search")
        clip = collect.readiness({"results": [*rows, {**rows[0], "kind": "video"}, {**rows[0], "kind": "video", "title": "Filler: snow"}], "needs": needs})
        self.assertIn("Video: 1 real, 1 filler", clip["line"])
        self.assertIn("No video yet for: Ending", clip["line"])
        self.assertEqual(clip["call"], "Ready")

    def test_filler_is_on_unless_turned_off_and_never_counts_as_coverage(self):
        p = plan()
        use(p["terms"][0], "pixabay")
        del p["skipped"]["pixabay"]
        with self.assertRaisesRegex(SystemExit, "turned filler off"):
            self.do("search", self.file({**p, "filler": False}))
        self.do("search", self.file(p))
        row = {"state": "new", "shot": "wide", "uses": ["Thumbnail"], "n": 1}
        self.assertIn("0 of 8", collect.readiness({"results": [{**row, "title": "Filler: waves"}]})["line"])
        self.assertIn("1 of 8", collect.readiness({"results": [{**row, "title": "Waves"}]})["line"])

    def test_search_uses_backup_and_drops_duplicates_and_skips(self):
        self.do("search", self.file(plan()))
        self.assertIn(("commons", "details"), self.calls)
        run = self.latest()
        self.assertEqual(sum(r["title"] == "Shared" for r in run["results"]), 1)  # two archives, one file, one entry
        self.assertFalse(any(r["status"] == "skip" for r in run["results"]))
        self.assertGreater(len(next(r for r in run["results"] if r["uid"] == "commons:same")["found_by"]), 1)

    def test_repeats_are_skipped_for_30_days(self):
        path = self.file(plan())
        self.do("search", path)
        before = len(self.calls)
        self.assertIn("REPEAT", self.do("check", path))
        self.do("search", path)
        self.assertEqual(len(self.calls), before)
        with mock.patch.object(collect, "now", lambda: datetime.datetime.now().replace(microsecond=0) + datetime.timedelta(days=31)):
            self.do("search", path)
        self.assertGreater(len(self.calls), before)

    def test_save_once_with_rights_log(self):
        self.do("search", self.file(plan()))
        n = self.number("wide")
        self.do("save", "latest", n)
        self.assertIn("already saved", self.do("save", "latest", n))
        images = os.path.join(self.root, "Housing", "Images")
        self.assertEqual(len(os.listdir(images)), 1)
        with open(os.path.join(self.root, "Housing", "rights.json")) as f:
            log = json.load(f)
        self.assertEqual(log[0]["rights_statement"], "Public domain")
        self.assertEqual(log[0]["found_by"]["term"], "wide term")

    def test_each_saved_file_names_its_concept_and_what_it_was_for(self):
        asset = use({"term": "wide term", "asset": "porch swing", "shot": "wide", "core": True}, "commons")
        p = plan()
        p = {**p, "assets": ["porch swing"], "terms": [asset if x["shot"] == "wide" else x for x in p["terms"]]}
        self.do("search", self.file(p))
        self.do("save", "latest", self.number("wide"), self.number("people"))
        with open(os.path.join(self.root, "Housing", "rights.json")) as f:
            wide, people = json.load(f)
        self.assertEqual((wide["concept"], wide["asset"]), (p["concept"]["slug"], "porch swing"))
        self.assertEqual((people["concept"], people["asset"]), (p["concept"]["slug"], ""))

    def test_same_file_from_another_place_is_not_saved_twice(self):
        self.do("search", self.file(plan()))
        a, b = self.number("wide"), self.number("people")
        rows = {r["n"]: r for r in self.latest()["results"]}
        self.files = {rows[a]["file"]: JPG + b"same", rows[b]["file"]: JPG + b"same"}
        self.assertIn("same file", self.do("save", "latest", a, b))

    def rights(self, playlist="Housing"):
        return collect.read_json(os.path.join(self.root, playlist, "rights.json"), [])

    def test_a_copy_that_looks_the_same_is_not_saved_without_asking(self):
        self.do("search", self.file(plan()))
        a, b = self.number("wide"), self.number("people")
        with mock.patch.object(collect, "look_hash", lambda data: "00ff00ff00ff00ff"):
            self.assertIn("only one copy is kept", self.do("save", "latest", a, b))
            self.assertEqual(len(self.rights()), 1)
            self.assertIn("saved Housing", self.do("save", "latest", b, "--keep-both", b))
        self.assertEqual(len(self.rights()), 2)

    def test_one_copy_serves_two_concepts(self):
        self.do("search", self.file(plan()))
        n = self.number("wide")
        self.do("save", "latest", n)
        p = plan()
        other = {**p, "slug": "other", "concept": {**p["concept"], "slug": "other-concept"}}
        self.do("search", self.file(other), "--again")
        for _ in range(2):
            self.do("save", "latest", self.number("wide"))
        entry, = self.rights()
        self.assertEqual((entry["concept"], entry["also_for"]), (p["concept"]["slug"], ["other-concept"]))

    def test_the_stricter_rights_win_when_two_sources_have_one_file(self):
        def find(name, rights):
            return lambda term, limit, years=None, want="image": [ar.item(name, "1", title="Swing", url=f"https://{name}.test/1", file="https://x.test/1.jpg", rights=rights)]
        p = plan()
        p["terms"] = [use({**p["terms"][0]}, "commons", "met")]
        with mock.patch.dict(ar.SEARCHES, {"commons": find("commons", "CC0"), "met": find("met", "Rights status not evaluated")}):
            self.do("search", self.file(p), "--partial")
        row, = self.latest()["results"]
        self.assertEqual(row["status"], "check")
        self.assertIn("met lists it differently", row["why"])

    def double(self):
        """A library with one item entered under two names."""
        self.do("search", self.file(plan()))
        n = self.number("wide")
        self.do("save", "latest", n)
        store = collect.Store(self.root)
        uid = next(r["uid"] for r in store.run("latest")["results"] if r["n"] == n)
        store.data["items"]["commons:twin"] = {**store.data["items"][uid], "state": "seen", "saved_as": None, "sha256": None}
        store.save()
        store.lock.close()
        return uid

    def test_duplicates_lists_double_entries_and_changes_them_only_with_fix(self):
        uid = self.double()
        self.assertIn("1 duplicate found", self.do("duplicates"))
        self.assertIn("commons:twin", self.latest_items())
        self.assertIn("Merged 1", self.do("duplicates", "--fix"))
        self.assertNotIn("commons:twin", self.latest_items())
        self.assertTrue(self.latest_items()[uid]["saved_as"])
        self.assertTrue(os.listdir(os.path.join(self.root, "Search history", "backups")))
        self.assertIn("No duplicates", self.do("duplicates"))

    def latest_items(self):
        return collect.read_json(os.path.join(self.root, "Search history", "history.json"))["items"]

    def test_duplicates_merges_double_rights_entries(self):
        self.double()
        path = os.path.join(self.root, "Housing", "rights.json")
        collect.write_json(path, [*self.rights(), {**self.rights()[0], "concept": "other"}])
        self.assertIn("is in rights.json twice", self.do("duplicates", "--fix"))
        entry, = self.rights()
        self.assertEqual(entry["also_for"], ["other"])

    def test_trash_moves_one_named_copy_and_keeps_its_concept(self):
        self.do("search", self.file(plan()))
        a, b = self.number("wide"), self.number("people")
        with mock.patch.object(collect, "look_hash", lambda data: "00ff00ff00ff00ff"), mock.patch.dict(os.environ, {"HOME": self.tmp.name}):
            os.makedirs(os.path.join(self.tmp.name, ".Trash"))
            self.do("save", "latest", a, b, "--keep-both", b)
            keep, drop = self.rights()
            collect.write_json(os.path.join(self.root, "Housing", "rights.json"), [keep, {**drop, "concept": "other"}])
            with self.assertRaisesRegex(SystemExit, "Name a pair"):
                self.do("duplicates", "--trash", "Housing/Images/nope.jpg", "--keep", "Housing/" + keep["file"])
            self.assertIn("to the Trash", self.do("duplicates", "--trash", "Housing/" + drop["file"], "--keep", "Housing/" + keep["file"]))
            self.assertEqual(os.listdir(os.path.join(self.tmp.name, ".Trash")), [os.path.basename(drop["file"])])
        entry, = self.rights()
        self.assertEqual((entry["file"], entry["also_for"]), (keep["file"], ["other"]))
        self.assertEqual(len(os.listdir(os.path.join(self.root, "Housing", "Images"))), 1)

    def test_merge_makes_two_finds_one(self):
        self.do("search", self.file(plan()))
        a, b = self.number("wide"), self.number("people")
        before = len(self.latest()["results"])
        self.do("merge", "latest", a, b)
        self.assertEqual(len(self.latest()["results"]), before - 1)
        self.assertNotIn(a, [r["n"] for r in self.latest()["results"]])
        self.do("search", self.file(plan()), "--again")
        self.assertEqual(len(self.latest()["results"]), before - 1)  # a later search finds both names, and still makes one entry

    @unittest.skipUnless(shutil.which("sips"), "needs a Mac")
    def test_pictures_are_compared_without_pillow(self):
        import struct
        import zlib
        def png(wide, high, shade):
            rows = b"".join(b"\0" + bytes(shade(x / wide, y / high) for x in range(wide)) for y in range(high))
            chunk = lambda kind, d: struct.pack(">I", len(d)) + kind + d + struct.pack(">I", zlib.crc32(kind + d))
            return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", wide, high, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")
        import math
        one = lambda x, y: int(127 + 120 * math.sin(9 * x + 5 * y))
        big, small, other = (collect.look_hash(png(*a)) for a in ((900, 800, one), (450, 400, one), (900, 800, lambda x, y: int(127 + 120 * math.cos(14 * x - 11 * y)))))
        self.assertTrue(collect.alike(big, small))
        self.assertFalse(collect.alike(big, other))
        self.assertIsNone(collect.look_hash(png(90, 80, lambda x, y: 255)))

    @unittest.skipUnless(collect.media_tool("ffmpeg"), "needs ffmpeg")
    def test_the_same_video_or_sound_in_another_size_or_format_is_found(self):
        def make(name, *args):
            path = os.path.join(self.tmp.name, name)
            subprocess.run([collect.media_tool("ffmpeg"), "-v", "error", "-y", *args, path], check=True)
            return path
        big = make("big.mp4", "-f", "lavfi", "-i", "mandelbrot=size=320x240:rate=10", "-t", "4", "-pix_fmt", "yuv420p")
        small = make("small.webm", "-i", big, "-vf", "scale=160:120", "-b:v", "150k")
        other = make("other.mp4", "-f", "lavfi", "-i", "testsrc=size=320x240:rate=10", "-t", "4", "-pix_fmt", "yuv420p")
        wav = make("a.wav", "-f", "lavfi", "-i", "aevalsrc='sin(900*t)*abs(sin(2*t*t))':d=4")
        mp3 = make("a.mp3", "-i", wav)
        noise = make("b.wav", "-f", "lavfi", "-i", "aevalsrc='sin(900*t)*abs(cos(3*t))':d=4")
        one, two, three = (collect.clip_print(p, "video") for p in (big, small, other))
        self.assertTrue(collect.same_clip(one, two))
        self.assertFalse(collect.same_clip(one, three))
        self.assertFalse(collect.same_clip(one, {**one, "seconds": 9}))
        a, b, c = (collect.clip_print(p, "sound") for p in (wav, mp3, noise))
        self.assertTrue(collect.same_clip(a, b))
        self.assertFalse(collect.same_clip(a, c))
        for folder, paths in (("Videos", (big, small, other)), ("Sounds", (wav, mp3, noise))):
            os.makedirs(os.path.join(self.root, "Housing", folder))
            for p in paths:
                shutil.copy(p, os.path.join(self.root, "Housing", folder))
        out = self.do("duplicates")
        self.assertIn("2 duplicates found", out)
        self.assertRegex(out, r"big\.mp4\n +Housing/Videos/small\.webm\n +look alike")

        self.do("search", self.file(plan()))
        store = collect.Store(self.root)
        run = store.run("latest")
        picks = [r for r in run["results"] if r["status"] == "use"][:2]
        for r in picks:
            r.update(kind="video", archive="commons")
        store.save_run(run)
        store.lock.close()
        for r, p in zip(picks, (big, small)):
            with open(p, "rb") as f:
                self.files[r["file"]] = f.read()
        out = self.do("save", "latest", *(r["n"] for r in picks))
        self.assertIn("saved Housing/Videos", out)
        self.assertIn("only one copy is kept", out)

    def test_check_first_needs_confirming(self):
        self.do("search", self.file(plan()))
        n = self.number("Shared")
        self.assertIn("check first", self.do("save", "latest", n))
        self.assertIn("saved Housing", self.do("save", "latest", n, "--confirmed", n))

    def test_a_web_page_is_never_saved_as_a_picture(self):
        self.do("search", self.file(plan()))
        n = self.number("wide")
        self.files = {self.latest()["results"][n - 1]["file"]: b"<html>blocked"}
        self.assertIn("isn't a picture", self.do("save", "latest", n))
        self.assertFalse(os.path.exists(os.path.join(self.root, "Housing", "Images")))

    def test_logo_comes_from_the_brand_kit_when_its_there(self):
        self.do("search", self.file(plan()))
        self.assertNotIn('class="logo"', self.board())
        kit = os.path.join(self.root, "..", "Branding", "yesterdays-everything-brand-kit", "assets", "One-color")
        os.makedirs(kit)
        with open(os.path.join(kit, "one-mark-white.svg"), "w") as f:
            f.write("<svg>white</svg>")
        self.do("save", "latest", self.number("wide"))
        self.assertIn(base64.b64encode(b"<svg>white</svg>").decode(), self.board())

    def test_pass_and_stats(self):
        self.do("search", self.file(plan()))
        self.do("save", "latest", self.number("wide"))
        self.do("pass", "latest", f"{self.number('people')}=wrong-era")
        out = self.do("stats")
        self.assertIn("1 picks", out)
        self.assertIn("wrong era (1)", out)

    def test_a_missing_key_does_not_stop_the_run(self):
        def none(*a, **k):
            raise ar.NoKey("DPLA isn't connected yet")
        p = plan()
        for t in p["terms"][:3]:
            use(t, "dpla", "commons")
        del p["skipped"]["dpla"]
        with mock.patch.dict(ar.SEARCHES, {"dpla": none}):
            out = self.do("search", self.file(p))
        self.assertEqual(out.count("NO KEY"), 1)
        self.assertFalse(any(x["archive"] == "dpla" for x in collect.Store(self.root).data["searches"]))

    def test_a_file_the_user_downloaded_can_be_saved(self):
        self.do("search", self.file(plan()))
        path = os.path.join(self.tmp.name, "mine.jpg")
        with open(path, "wb") as f:
            f.write(JPG + b"mine")
        self.assertIn("saved Housing", self.do("save", "latest", self.number("wide"), "--from", path))

    def test_titles_cannot_break_the_board(self):
        evil = [ar.item("commons", "e", title="x", url="javascript:alert(1)", rights="CC0", creator="")]
        evil[0]["title"] = '<script>alert(1)</script>'
        with mock.patch.dict(ar.SEARCHES, {n: lambda *a, **k: [dict(evil[0])] for n in ar.SEARCHES}):
            self.do("search", self.file(plan()))
        with open(os.path.join(self.root, "Search history", "runs", self.latest()["id"], "board.html")) as f:
            page = f.read()
        self.assertNotIn("<script>alert", page)
        self.assertNotIn('href="javascript', page)

    def board(self):
        with open(os.path.join(self.root, "Search history", "runs", self.latest()["id"], "board.html"), encoding="utf-8") as f:
            return f.read()

    def test_a_run_stops_at_the_most_it_may_collect(self):
        def many(term, limit, years=None, want="image"):
            self.calls.append(("many", term, limit))
            return [ar.item("commons", f"{term}{i}", title=f"{term} {i}", url=f"https://x.test/{term}{i}", rights="CC0") for i in range(limit)]
        p = plan()
        extra = [use({"term": f"general {i}", "shot": "wide"}, "commons") for i in range(9)]
        p["terms"] = extra + p["terms"] + [use({"term": "main fact", "shot": "wide", "core": True}, "commons")]
        with mock.patch.dict(ar.SEARCHES, {n: many for n in ar.SEARCHES}):
            out = self.do("search", self.file(p), "--max", "40")
        run = self.latest()
        self.assertLessEqual(sum(r["shot"] != "film" for r in run["results"]), 40)
        self.assertEqual(self.calls[0][1], "main fact")
        self.assertEqual({r["shot"] for r in run["results"]}, set(collect.ALL))
        self.assertIn("Not searched", out)
        self.assertFalse(any(s["term"] == "general 8" for s in collect.Store(self.root).data["searches"]))

    def test_the_usual_most_is_60_and_guided_finds_can_still_be_added(self):
        def many(term, limit, years=None, want="image"):
            return [ar.item("commons", f"{term}{i}", title=f"{term} {i}", url=f"https://x.test/{term}{i}", rights="CC0") for i in range(limit)]
        p = plan()
        p["terms"] += [use({"term": f"general {i}", "shot": "wide"}, "commons") for i in range(20)]
        with mock.patch.dict(ar.SEARCHES, {n: many for n in ar.SEARCHES}):
            self.do("search", self.file(p))
        rows = self.latest()["results"]
        self.assertEqual(sum(r["shot"] != "film" for r in rows), 60)
        self.assertTrue(any(r["shot"] == "film" for r in rows))  # video has its own room
        self.do("add", "latest", self.file({"title": "By hand", "url": "https://x.test/hand", "collection": "C", "rights": "CC0", "archive": "flickr",
                                            "shot": "details", "term": "hand"}))
        self.assertEqual(len(self.latest()["results"]), len(rows) + 1)

    def test_review_marks_fit_and_keywords_and_moves_off_topic_last(self):
        self.do("search", self.file(plan()))
        a, b = self.number("wide"), self.number("people")
        out = self.do("review", "latest", self.file({str(a): {"fit": "off", "why": "Wrong state", "keywords": ["gas station", "Neon", "neon"]},
                                                     str(b): {"fit": "proves", "why": "Shows the crew", "keywords": ["rope"]}}))
        self.assertIn("Not reviewed yet", out)
        rows = {r["n"]: r for r in self.latest()["results"]}
        self.assertEqual((rows[a]["fit"], rows[a]["keywords"]), ("off", ["gas station", "Neon"]))
        page = self.board()
        self.assertGreater(page.index(f'data-n="{a}"'), page.index("<h2>Off topic</h2>"))
        self.assertLess(page.index(f'data-n="{b}"'), page.index("<h2>Off topic</h2>"))
        self.assertIn("Shows the crew", page)
        for words in ("gas station", "Wrong state", "Proves the story"):
            self.assertIn(words, self.board())
        with open(os.path.join(self.root, "Search history", "assets.csv"), encoding="utf-8-sig") as f:
            self.assertIn("gas station, Neon", f.read())

    def test_asset_type_is_guessed_and_a_review_can_correct_it(self):
        for title, kind, archive, want in (("Bird's eye view of Muskegon", "image", "loc", "Map"), ("Snurfer patent", "image", "commons", "Patent"),
                                           ("Page 7", "document", "newspapers", "Newspaper"), ("Launch", "video", "prelinger", "Film"), ("A crew", "image", "loc", "Photo")):
            self.assertEqual(collect.asset_type(ar.item(archive, "1", title=title, kind=kind, rights="CC0")), want)
        self.do("search", self.file(plan()))
        n = self.number("wide")
        self.do("review", "latest", self.file({str(n): {"fit": "scene", "why": "x", "type": "Advertisement"}}))
        self.do("save", "latest", n)
        self.assertIn('data-type="Advertisement"', self.board())
        with open(os.path.join(self.root, "Housing", "rights.json")) as f:
            self.assertEqual(json.load(f)[0]["asset_type"], "Advertisement")
        with self.assertRaises(SystemExit):
            self.do("review", "latest", self.file({str(n): {"fit": "scene", "why": "x", "type": "Hologram"}}))

    def test_off_topic_finds_do_not_count_as_coverage(self):
        row = {"state": "new", "shot": "wide", "uses": ["Thumbnail"], "n": 1, "title": "Waves"}
        self.assertIn("0 of 8", collect.readiness({"results": [{**row, "fit": "off"}]})["line"])
        self.assertIn("1 of 8", collect.readiness({"results": [{**row, "fit": "scene"}]})["line"])

    def test_review_refuses_a_bad_mark_or_number_and_changes_nothing(self):
        self.do("search", self.file(plan()))
        n = str(self.number("wide"))
        for bad in ({n: {"fit": "maybe", "why": "x"}}, {n: {"fit": "off"}}, {"999": {"fit": "off", "why": "x"}}, {n: {"fit": "off", "why": "x", "keywords": "rope"}}):
            with self.assertRaises(SystemExit):
                self.do("review", "latest", self.file(bad))
        self.assertFalse(any(r.get("fit") for r in self.latest()["results"]))

    def test_keywords_reach_the_rights_log_before_or_after_saving(self):
        self.do("search", self.file(plan()))
        a, b = self.number("wide"), self.number("people")
        self.do("review", "latest", self.file({str(a): {"fit": "scene", "why": "x", "keywords": ["rope"]}}))
        self.do("save", "latest", a, b)
        self.do("review", "latest", self.file({str(b): {"fit": "scene", "why": "x", "keywords": ["snow"]}}))
        with open(os.path.join(self.root, "Housing", "rights.json")) as f:
            self.assertEqual([x["keywords"] for x in json.load(f)], [["rope"], ["snow"]])

    def test_keywords_are_written_into_the_saved_picture_and_the_picture_is_unchanged(self):
        self.do("search", self.file(plan()))
        n = self.number("wide")
        self.files = {self.latest()["results"][n - 1]["file"]: REAL_JPG}
        self.do("review", "latest", self.file({str(n): {"fit": "scene", "why": "x", "keywords": ["rope & cord"]}}))
        self.do("save", "latest", n)
        images = os.path.join(self.root, "Housing", "Images")
        with open(os.path.join(images, os.listdir(images)[0]), "rb") as f:
            data = f.read()
        self.assertIn(b"<rdf:li>rope &amp; cord</rdf:li>", data)
        self.assertTrue(data.endswith(REAL_JPG[REAL_JPG.index(b"\xff\xdb"):]))
        self.do("search", self.file(plan()), "--again")
        self.assertEqual(next(r for r in self.latest()["results"] if r["title"].startswith("wide"))["keywords"], ["rope & cord"])


    # --- the queue ---

    def rigged(self, **how):
        """Archives that raise the errors listed for them, one per call, and then answer."""
        def make(name, real):
            def search(term, *a, **k):
                turn = how.get(name) or []
                if turn:
                    e = turn.pop(0)
                    if e:
                        raise e
                return real(term, *a, **k)
            return search
        naps = []
        clock = [collect.time.time()]
        fake = types.SimpleNamespace(time=lambda: clock[0], sleep=lambda s: (naps.append(s), clock.__setitem__(0, clock[0] + s)))
        return naps, mock.patch.dict(ar.SEARCHES, {n: make(n, ar.SEARCHES[n]) for n in how}), mock.patch.object(collect, "time", fake)

    def two_sources(self):
        p = plan()
        use(p["terms"][0], "loc", "commons")
        use(p["terms"][1], "loc", "commons")
        del p["skipped"]["loc"]
        return p

    def test_a_busy_source_goes_to_the_back_and_is_tried_again(self):
        naps, web, clock = self.rigged(loc=[ar.Busy("HTTP 503", 0)])
        with web, clock:
            out = self.do("search", self.file(self.two_sources()))
        self.assertIn("BUSY     loc", out)
        self.assertEqual(len(naps), 1)  # it slept only once everything else was done
        self.assertTrue(4 * 60 <= naps[0] <= 6 * 60 + 1)
        self.assertEqual([c for c in self.calls if c[0] == "loc"], self.calls[-2:])
        self.assertEqual((self.latest()["status"], self.latest()["todo"]), ("done", []))

    def test_a_wait_is_never_shorter_than_the_site_asked_for(self):
        naps, web, clock = self.rigged(loc=[ar.Busy("HTTP 429", 5000)])
        with web, clock:
            self.do("search", self.file(self.two_sources()))
        self.assertGreaterEqual(naps[0], 4990)

    def test_a_source_that_stays_busy_is_left_for_resume(self):
        naps, web, clock = self.rigged(loc=[ar.Busy("HTTP 503", 0) for _ in range(4)])
        with web, clock:
            out = self.do("search", self.file(self.two_sources()))
            self.assertEqual(len(naps), 3)
            self.assertIn("still busy after 3 more tries", out)
            run = self.latest()
            self.assertEqual((run["status"], len(run["todo"])), ("unfinished", 2))
            self.assertIn("searches are left", self.board())
            before = len(self.calls)
            out = self.do("resume")
        self.assertEqual([c[0] for c in self.calls[before:]], ["loc", "loc"])  # nothing is searched twice
        self.assertEqual((self.latest()["status"], self.latest()["id"]), ("done", run["id"]))
        self.assertFalse(any("loc" in p for p in self.latest()["problems"]))
        with self.assertRaisesRegex(SystemExit, "nothing left"):
            self.do("resume")

    def test_a_block_stops_that_site_only_and_newspapers_share_it(self):
        p = self.two_sources()
        use(p["terms"][2], "newspapers", "commons")
        del p["skipped"]["newspapers"]
        naps, web, clock = self.rigged(loc=[ar.Blocked("www.loc.gov refused. Nothing more goes to it until 5 PM", 1)])
        with web, clock:
            out = self.do("search", self.file(p))
        self.assertEqual((out.count("BLOCKED"), naps), (1, []))
        self.assertEqual({c[0] for c in self.calls}, {"commons", "prelinger"})
        self.assertEqual({x["archive"] for x in self.latest()["todo"]}, {"loc", "newspapers"})
        self.assertIn("until 5 PM", " ".join(self.latest()["problems"]))

    def test_two_failures_in_a_row_stop_one_source(self):
        p = self.two_sources()
        use(p["terms"][2], "loc", "commons")
        naps, web, clock = self.rigged(loc=[ar.ArchiveError("HTTP 404"), KeyError("id"), None])
        with web, clock:
            out = self.do("search", self.file(p))
        self.assertEqual(out.count("FAILED"), 2)
        self.assertNotIn("loc", {c[0] for c in self.calls})
        self.assertEqual(len(self.latest()["todo"]), 3)

    def test_a_run_that_is_cut_off_keeps_its_finds_and_carries_on(self):
        naps, web, clock = self.rigged(loc=[None, KeyboardInterrupt()])
        with web, clock:
            with self.assertRaises(KeyboardInterrupt):
                self.do("search", self.file(self.two_sources()))
            run = self.latest()  # it's in the history already
            self.assertEqual(run["status"], "unfinished")
            self.assertTrue(run["results"])
            before = list(self.calls)
            self.do("resume", run["id"])
        self.assertFalse(set(before) & set(self.calls[len(before):]))
        self.assertEqual(len(collect.Store(self.root).data["runs"]), 1)

    # --- plans fitted to each source ---

    def test_a_plan_is_held_to_what_each_source_documents(self):
        for search, words in ((ask("house", fields={"colour": "red"}), "no field called 'colour'"), (ask("house", filters={"mood": "sad"}), "no filter called 'mood'"),
                              (ask("house", filters={"typeOfMaterials": "Photos"}), "can't be 'Photos'"), (ask("house", filters={"recordGroupNumber": "RG26"}), "should look like 26"),
                              ({"words": ["house"], "not": "x"}, "needs 'good'"), ({"words": ["house"], "good": "x"}, "needs 'not'"),
                              (ask("house", years="1920"), "'years' isn't part"), (ask("house", fields={"title": " "}), "has no value"), (["house"], "list of words")):
            p = plan()
            p["terms"][0]["searches"] = {"nara": search}
            del p["skipped"]["nara"]
            with self.subTest(words), self.assertRaisesRegex(SystemExit, words):
                self.do("search", self.file(p))
            if isinstance(search, dict):
                self.assertRegex(self.do("check", self.file(p)), words)
        self.assertEqual(self.calls, [])

    def test_fields_and_filters_reach_the_search_and_make_it_a_new_one(self):
        sent = []
        def nara(term, limit, years=None, want="image", fields=None, filters=None):
            sent.append((term, fields, filters))
            return []
        p = plan()
        p["terms"][0]["searches"] = {"nara": ask("lighthouse", fields={"title": "tower"}, filters={"recordGroupNumber": "26"}, keywords=["light station"])}
        del p["skipped"]["nara"]
        with mock.patch.dict(ar.SEARCHES, {"nara": nara}):
            self.do("search", self.file(p))
            p["terms"][0]["searches"]["nara"]["filters"]["recordGroupNumber"] = "77"
            self.assertNotIn("in nara: found nothing", self.do("check", self.file(p)))
            self.do("search", self.file(p))
        self.assertEqual([x for x in sent if x[0] == "lighthouse"], [("lighthouse", {"title": "tower"}, {"recordGroupNumber": n}) for n in ("26", "77")])

    def test_the_concept_is_pulled_apart_first_and_unused_names_are_pointed_out(self):
        p = plan()
        del p["extracted"]["makers"]
        with self.assertRaisesRegex(SystemExit, "extracted needs makers"):
            self.do("search", self.file(p))
        p["extracted"].update(makers=["Acme Homes"], patent_numbers=["3,378,274"], old_names=["house"])
        out = self.do("check", self.file(p))
        self.assertIn("UNUSED   Acme Homes", out)
        self.assertIn("UNUSED   3,378,274", out)
        use(p["terms"][0], "commons")["searches"]["commons"]["words"] = ["Acme homes catalog", "old house"]
        p["guided"] = [{"source": "google-patents", "term": "US3378274A", "look_for": "The drawing"}]
        del p["skipped"]["google-patents"]
        self.assertNotIn("UNUSED", self.do("check", self.file(p)))

    def test_the_plan_starts_with_what_the_concept_already_lists(self):
        self.concept(sections={"summary": {"story": "Patent No. 1,234,567, then number 2,345,678"}, "facts": [], "notes": {"people": ["Ann Lee"], "places": [{"name": "Ohio"}]}, "timeline": [{"date": "1905", "event": "It hung"}]})
        got = self.draft("porch-swing")[0]["extracted"]
        self.assertEqual((got["people"], got["patent_numbers"], got["events"], got["old_names"], got["makers"]), (["Ann Lee"], ["1,234,567", "2,345,678"], ["It hung"], ["glider"], []))
        self.assertIn("1905", got["dates"])

    def test_one_reason_can_skip_a_whole_group(self):
        p = plan()
        group, names = next((g, n) for g, n in collect.GROUPS.items() if len(n) > 3)
        for n in names:
            del p["skipped"][n]
        with self.assertRaisesRegex(SystemExit, names[0]):
            self.do("search", self.file(p))
        p["skipped"][group] = "Nothing from there"
        p["guided"] = [{"source": names[0], "term": "house", "look_for": "It"}]  # a source in use beats its group
        self.do("search", self.file(p))
        p["skipped"]["group:nowhere"] = "x"
        with self.assertRaisesRegex(SystemExit, "group:nowhere"):
            self.do("search", self.file(p))

    # --- learning from a run ---

    def test_weak_searches_get_one_retry_with_new_words(self):
        self.do("search", self.file(plan()))
        out = os.path.join(self.tmp.name, "again.json")
        with self.assertRaisesRegex(SystemExit, "Review the board first"):
            self.do("retry", "latest", out)
        self.assertIn("Try them once more", self.reviewed_marks())
        first = self.latest()["id"]
        said = self.do("retry", "latest", out)
        self.assertIn("WEAK     'wide term' in commons. Tried wide term", said)
        again = collect.read_json(out)
        self.assertEqual([t["term"] for t in again["terms"]], ["wide term"])
        with self.assertRaisesRegex(SystemExit, "needs a list of words"):
            self.do("search", out)
        again["terms"][0]["searches"]["commons"].update(words=["Wide Term"], keywords=["Streets"])
        with self.assertRaisesRegex(SystemExit, "already tried"):
            self.do("search", self.file(again))
        again["terms"][0]["searches"]["commons"].update(words=["broad street"], keywords=["Streets in Ohio"])
        self.do("search", self.file(again))
        self.assertEqual(self.latest()["retry_of"], first)
        for args in (("retry", "latest", out), ("retry", first, out), ("search", self.file(again))):
            with self.assertRaisesRegex(SystemExit, "second try"):
                self.do(*args)

    def reviewed_marks(self):
        marks = {str(r["n"]): {"fit": "off" if r["title"].startswith("wide") or r["title"] == "Shared" else "proves", "why": "x"} for r in self.latest()["results"]}
        return self.do("review", "latest", self.file(marks))

    def test_what_worked_is_kept_for_later_plans(self):
        self.do("search", self.file(plan()))
        self.reviewed_marks()
        self.reviewed_marks()  # a second review replaces the first
        rows = {x["words"]: x for x in collect.Store(self.root).data["learned"]}
        self.assertEqual((rows["wide term"]["worked"], rows["people term"]["worked"], rows["details term"]["found"]), (False, True, 0))
        self.assertEqual(len(rows), len(collect.Store(self.root).data["learned"]))
        out = self.do("sources", "commons")
        self.assertIn("people term [any year]", out[out.index("WORKED BEFORE"):out.index("DIDN'T WORK")])
        self.assertIn("wide term", out[out.index("DIDN'T WORK"):])
        with mock.patch.object(collect, "now", lambda: datetime.datetime.now().replace(microsecond=0) + datetime.timedelta(days=31)):
            self.assertIn("WEAK     'wide term'", self.do("check", self.file(plan())))

    def test_the_source_list_names_every_choice(self):
        out = self.do("sources")
        for n in [*ar.SEARCHES, *collect.GROUPS]:
            self.assertIn(n, out)
        with self.assertRaisesRegex(SystemExit, "No source called"):
            self.do("sources", "nowhere")

    def test_us_only_and_site_terms_are_shown_and_logged(self):
        it = ar.item("commons", "u", title="Card", url="https://x.test/u", file="https://x.test/u.jpg", rights="http://rightsstatements.org/vocab/NoC-US/1.0/", terms="Credit the library")
        self.assertTrue(it["us_only"])
        with mock.patch.dict(ar.SEARCHES, {n: lambda *a, **k: [dict(it)] for n in ar.SEARCHES}):
            self.do("search", self.file(plan()))
        self.assertIn("US only", self.board())
        self.assertIn("Credit the library", self.board())
        self.do("save", "latest", self.number("Card"))
        entry = collect.read_json(os.path.join(self.root, "Housing", "rights.json"))[0]
        self.assertEqual((entry["us_only"], entry["site_terms"]), (True, "Credit the library"))

    def test_the_renewal_check_covers_only_the_years_that_need_it(self):
        with self.assertRaisesRegex(SystemExit, "1931 to 1963"):
            self.do("renewal", "Popular Science", "1925")
        head = "entry_id\ttitle\tauthor\todat\trdat\tid\n"
        with mock.patch.object(ar, "fetch", lambda url, **k: head + ("1\tToy trains and tracks\tSmith\t1940-01-01\t1968-01-01\tR1\n" if "1968" in url else "")):
            self.assertIn("RENEWED  Toy trains", self.do("renewal", "toy trains", "1940"))
            self.assertIn("evidence, not proof", self.do("renewal", "wooden sleds", "1940"))


class Calls(unittest.TestCase):
    """How the script behaves toward the sites it calls. No real calls are made."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = tmp.name
        self.now, self.naps, self.sent, self.answers = [1_800_000_000.0], [], [], []
        def run(args, input=None, **k):
            self.sent.append((args, input.decode()))
            code, head, body, took = (self.answers.pop(0) if self.answers else ("200", "", b"ok", 0))
            self.now[0] += took
            failed = code.startswith("curl")
            return types.SimpleNamespace(returncode=int(code[4:]) if failed else 0, stderr=b"timed out", stdout=b"" if failed else body + f"\n{code} {head}".encode())
        fake = types.SimpleNamespace(time=lambda: self.now[0], sleep=lambda s: (self.naps.append(s), self.now.__setitem__(0, self.now[0] + s)))
        for p in (mock.patch.object(net, "time", fake), mock.patch.object(net.subprocess, "run", run)):
            p.start()
            self.addCleanup(p.stop)
        net.remember_in(self.folder)
        self.addCleanup(net.remember_in, None)

    def log(self):
        with open(os.path.join(self.folder, "requests.csv"), encoding="utf-8") as f:
            return f.read()

    def test_the_library_of_congress_gets_4_and_a_half_seconds_even_between_commands(self):
        net.fetch("https://www.loc.gov/photos/")
        net.remember_in(self.folder)  # as a new command would
        net.fetch("https://www.loc.gov/maps/")
        self.assertAlmostEqual(self.naps[0], 4.5, places=2)

    def test_a_refusal_from_the_library_stops_every_call_for_an_hour(self):
        self.answers = [("429", "", b"slow down", 0)]
        with self.assertRaises(net.Blocked):
            net.fetch("https://www.loc.gov/photos/")
        net.remember_in(self.folder)
        with self.assertRaisesRegex(net.Blocked, "Nothing was sent"):
            net.fetch("https://www.loc.gov/item/1/")
        self.assertEqual(len(self.sent), 1)
        self.now[0] += 3601
        net.fetch("https://www.loc.gov/item/1/")
        self.assertEqual(len(self.sent), 2)

    def test_a_bot_check_is_never_worked_around(self):
        self.answers = [("200", "", b"<!DOCTYPE html><title>Checking your browser</title>", 0)]
        with self.assertRaisesRegex(net.Blocked, "bot check"):
            net.fetch("https://x.test/a", tries=4)
        self.assertEqual(len(self.sent), 1)

    def test_waits_come_from_the_site_in_both_formats(self):
        self.assertEqual(net.asked_wait("120"), 120)
        self.assertEqual(net.asked_wait(net.email.utils.formatdate(self.now[0] + 60, usegmt=True)), 60)
        self.assertEqual(net.asked_wait("soon"), 0)
        self.answers = [("503", "300", b"", 0)]
        with self.assertRaises(net.Busy) as e:
            net.fetch("https://x.test/a")
        self.assertEqual(e.exception.wait, 300)

    def test_searches_make_one_try_and_saves_make_more_with_longer_waits(self):
        self.answers = [("curl28", "", b"", 0)]
        with self.assertRaises(net.Busy):
            net.fetch("https://x.test/a")
        self.answers = [("503", "", b"", 0), ("curl28", "", b"", 0)]
        self.naps.clear()
        self.assertEqual(net.fetch("https://y.test/a", tries=4), "ok")
        self.assertTrue(5 <= self.naps[0] <= 7 and 10 <= self.naps[1] <= 14)

    def test_commons_gets_5_seconds_after_a_slow_answer(self):
        self.answers = [("200", "", b"{}", 2.0)]
        net.fetch("https://commons.wikimedia.org/w/api.php")
        net.fetch("https://commons.wikimedia.org/w/api.php")
        self.assertAlmostEqual(self.naps[-1], 3, places=1)  # 5 seconds, less the 2 it took

    def test_every_call_is_logged_and_no_key_is_ever_shown(self):
        self.answers = [("403", "", b'{\n "error": "bad api_key=SECRET1 for you"\n}', 0)]
        with self.assertRaises(net.ArchiveError) as e:
            net.fetch("https://x.test/a?api_key=SECRET1", header="x-api-key: SECRET2", body="client_secret=SECRET3")
        args = " ".join(self.sent[0][0])
        for key in ("SECRET1", "SECRET2", "SECRET3"):
            self.assertNotIn(key, args + self.log() + str(e.exception))
            self.assertIn(key, self.sent[0][1])
        self.assertNotIn("-L", self.sent[0][0])  # a key never follows a redirect to another site
        self.assertIn("x.test", self.log())
        self.assertIn("bad api_key=[hidden]", self.log())

    def test_a_connection_gets_10_seconds_and_an_answer_60(self):
        net.fetch("https://x.test/a")
        args = self.sent[0][0]
        self.assertEqual((args[args.index("--connect-timeout") + 1], args[args.index("--max-time") + 1]), ("10", "60"))


class Profiles(unittest.TestCase):
    def test_every_connector_has_a_profile_and_the_other_way_round(self):
        self.assertEqual(set(collect.ARCHIVES), set(ar.SEARCHES))
        self.assertEqual(set(ar.HOLDS), set(ar.SEARCHES))
        self.assertFalse(set(collect.GUIDED) & set(ar.SEARCHES))

    def test_profiles_are_complete_and_nothing_unverified_is_automatic(self):
        for n, p in collect.PROFILES.items():
            with self.subTest(n):
                self.assertIn(p["how"], ("automatic", "by hand", "facts only", "skipped"))
                self.assertRegex(p["checked"], r"^\d{4}-\d\d-\d\d$")
                self.assertTrue(p["name"] and p["holds"])
                if p["how"] == "automatic":
                    self.assertEqual(p["status"], "verified")
                    for k in ("good_for", "places", "years", "types", "endpoint", "operators", "date_format", "paging", "limits", "credit", "titles", "vocabulary", "language", "term_length", "good_searches", "bad_searches", "docs"):
                        self.assertTrue(p.get(k), k)
                    self.assertEqual(set(p["rights"]), {"field", "use", "check", "skip"})
                    self.assertTrue(set(p["types"]) <= set(collect.ASSET_TYPES), p["types"])
                if p["how"] == "by hand":
                    self.assertTrue(p["search"] and p["search_by"])
                if p["how"] == "skipped":
                    self.assertTrue(p.get("why") or p.get("catch"))

    def test_every_listed_field_and_filter_really_reaches_the_request(self):
        for n in ar.SEARCHES:
            if n == "libraries":
                continue  # it searches its own copy. See test_library_records
            p = collect.PROFILES[n]
            for part in ("fields", "filters"):
                for k, rule in p[part].items():
                    value = (rule.get("values") or [rule.get("example") or "zebra"])[-1]
                    sent = []
                    grab = lambda reply: lambda url, **kw: sent.append(urllib.parse.unquote_plus(url) + str(kw.get("body") or "")) or reply
                    with self.subTest(f"{n} {k}"), mock.patch.object(ar, "setting", lambda x: "k"), mock.patch.object(ar, "fetch", grab("<r/>")), \
                            mock.patch.object(ar, "fetch_json", grab({})), mock.patch.object(sources, "openverse_token", lambda: "t"):
                        ar.SEARCHES[n]("boat", 2, want=sorted(ar.HOLDS[n])[0] if "image" not in ar.HOLDS[n] else "image", **{part: {k: value}})
                        asked = " ".join(sent)
                        self.assertIn(value.lower(), asked.lower())
                        if (n, k) not in {("loc", "format"), ("loc", "collection"), ("sweden", "mediaLicense")}:  # part of the address, or of a longer value
                            self.assertIn(k, asked)


class NewSources(unittest.TestCase):
    def ask(self, name, reply, term="boat", limit=5, **kw):
        many = reply if callable(reply) else lambda url, **k: reply
        with mock.patch.object(ar, "setting", lambda n: "k"), mock.patch.object(ar, "fetch_json", many), mock.patch.object(ar, "fetch", many), \
                mock.patch.object(sources, "openverse_token", lambda: "t"):
            return ar.SEARCHES[name](term, limit, **kw)

    def test_a_new_archive_needs_more_than_a_credit_license(self):
        self.assertEqual(sources.strict("CC BY 4.0")[0], "skip")
        self.assertEqual(sources.strict("CC0")[0], "use")

    def test_internet_archive_labels(self):
        docs = [{"identifier": "a", "title": "Seeds", "date": "1910", "possible-copyright-status": "NOT_IN_COPYRIGHT", "mediatype": "texts"},
                {"identifier": "b", "title": "Card", "date": "1912", "licenseurl": "https://creativecommons.org/publicdomain/mark/1.0/", "mediatype": "image"},
                {"identifier": "c", "title": "Loan", "access-restricted-item": "true"}, {"identifier": "d", "title": "Late", "date": "1955", "possible-copyright-status": "NOT_IN_COPYRIGHT"},
                {"identifier": "e", "title": "NC", "licenseurl": "https://creativecommons.org/licenses/by-nc/4.0/"}]
        got = self.ask("internet-archive", {"response": {"docs": docs}})
        self.assertEqual([(x["title"], x["status"]) for x in got], [("Seeds", "use"), ("Card", "check"), ("Late", "check"), ("NC", "skip")])
        sent = []
        self.ask("internet-archive", lambda url, **k: sent.append(url) or {}, filters={"mediatype": "movies"})
        self.assertNotIn("movies", sent[0])  # new archive film isn't allowed

    def test_the_met_checks_each_record(self):
        def reply(url, **k):
            return {"objectIDs": [1, 2]} if "search" in url else {"title": url[-1], "isPublicDomain": url.endswith("1"), "primaryImage": "https://m.test/1.jpg", "objectURL": "https://m.test/1"}
        self.assertEqual([x["title"] for x in self.ask("met", reply)], ["1"])

    OAI = """<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/"><ListRecords>%s<resumptionToken>%s</resumptionToken></ListRecords></OAI-PMH>"""
    RECORD = """<record><header><identifier>oai:x:coll1/%d</identifier></header><metadata><dc xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>%s</dc:title><dc:date>2010</dc:date><dc:date>%s</dc:date><dc:subject>Lake boats</dc:subject><dc:rights>%s</dc:rights></dc></metadata></record>"""

    def test_library_records(self):
        with tempfile.TemporaryDirectory() as folder:
            net.remember_in(folder)
            self.addCleanup(net.remember_in, None)
            sources._index.clear()
            free = "http://rightsstatements.org/vocab/NoC-US/1.0/"
            pages = [self.OAI % (self.RECORD % (1, "Schooner at dock", "1905", free) + self.RECORD % (2, "Schooner two", "1950", "http://rightsstatements.org/vocab/InC/1.0/"), "next"),
                     self.OAI % (self.RECORD % (3, "Lock gate", "1911", free), "")]
            sent = []
            def reply(url, **k):
                if "info.json" in url:
                    return {"width": 1000, "height": 800}
                sent.append(url)
                return pages[len(sent) - 1]
            one = {"filters": {"set": "nist-silver-bridge"}}
            a, = self.ask("libraries", reply, "schooners", **one)
            self.assertEqual((a["year"], a["status"], a["width"], a["us_only"]), (1905, "use", 1000, True))
            self.assertIn("resumptionToken=next", sent[1])
            sources._index.clear()  # as a new command would
            self.assertEqual([x["title"] for x in self.ask("libraries", reply, "boats", years=[1910, 1920], **one)], ["Lock gate"])
            self.assertEqual(self.ask("libraries", reply, "boats", fields={"title": "whale"}, **one), [])
            self.assertEqual(len(sent), 2)  # the list was read once

    def test_icons_leave_out_logos_and_unclear_licenses(self):
        about = lambda spdx, cat="": {"name": "Set", "category": cat, "license": {"title": spdx, "spdx": spdx}}
        got = self.ask("iconify", {"icons": ["a:x", "b:x", "c:x", "d:x"], "collections": {"a": about("CC0-1.0"), "b": about("MIT"), "c": about("GPL-3.0"), "d": about("CC0-1.0", "Logos")}}, want="graphics")
        self.assertEqual([(x["uid"], x["status"]) for x in got], [("iconify:a:x", "use"), ("iconify:b:x", "check")])

    def test_only_the_recordings_own_license_counts(self):
        row = lambda right: {"key": 1, "scientificName": "Gavia immer", "license": "CC0", "media": [{"type": "Sound", "identifier": "https://g.test/1.mp3", "license": right}]}
        self.assertEqual([x["status"] for x in self.ask("gbif", {"results": [row("http://creativecommons.org/publicdomain/zero/1.0/"), row("http://creativecommons.org/licenses/by-nc/4.0/")]}, want="sounds")], ["use", "skip"])

    def test_openverse_gets_several_values_with_commas(self):
        sent = []
        self.ask("openverse", lambda url, **k: sent.append(urllib.parse.unquote_plus(url)) or {}, filters={"source": ["flickr", "rawpixel"]})
        self.assertIn("source=flickr,rawpixel", sent[0])

    def test_openverse_sounds_need_no_category_and_leave_out_music(self):
        sent = []
        rows = [{"id": n, "title": n, "url": "https://o.test/" + n, "license": "cc0", "category": c} for n, c in (("whistle", None), ("song", "music"))]
        got = self.ask("openverse", lambda url, **k: sent.append(url) or {"results": rows}, want="sounds")
        self.assertNotIn("category", sent[0])
        self.assertEqual([x["title"] for x in got], ["whistle"])

    def test_sources_that_need_a_key_say_so_and_send_nothing(self):
        with mock.patch.object(ar, "setting", lambda n: ""), mock.patch.object(ar, "fetch", side_effect=AssertionError), mock.patch.object(ar, "fetch_json", side_effect=AssertionError):
            for n in ("govinfo", "openverse", "europeana"):
                with self.assertRaises(ar.NoKey):
                    ar.SEARCHES[n]("ship", 3)

    def test_the_color_picture_comes_out_of_a_texture_zip(self):
        box = io.BytesIO()
        with zipfile.ZipFile(box, "w") as z:
            z.writestr("P_Normal.jpg", b"no")
            z.writestr("P_Color.jpg", JPG)
        self.assertEqual(sources.unpack(box.getvalue()), JPG)
        self.assertEqual(sources.unpack(JPG), JPG)

    def test_the_largest_picture_in_a_manifest(self):
        two = {"sequences": [{"canvases": [{"images": [{"resource": {"@id": "http://i.test/a.jpg", "service": {"@id": "http://i.test/iiif/a"}}}]}]}]}
        three = {"items": [{"items": [{"items": [{"body": {"id": "https://i.test/b.jpg", "service": [{"id": "https://i.test/iiif/b", "type": "ImageService3"}]}}]}]}]}
        for page, want in ((two, "https://i.test/iiif/a/full/full/0/default.jpg"), (three, "https://i.test/iiif/b/full/max/0/default.jpg")):
            with mock.patch.object(ar, "fetch_json", lambda url, **k: page):
                self.assertEqual(sources.manifest_picture("https://i.test/m"), want)


REAL_JPG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xdb\x00\x03\x01\xff\xda\x00\x02pixels\xff\xd9"


def chunk(kind, body):
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))


class Tags(unittest.TestCase):
    info = {"title": "Snurfer", "keywords": ["rope", "\u00e9t\u00e9"], "description": "A <board>", "creator": "Nix", "rights": "CC BY", "source": "https://x.test/1"}

    def test_png_gets_a_valid_text_chunk_and_keeps_the_rest(self):
        head, rest = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", bytes(13)), chunk(b"IDAT", b"x") + chunk(b"IEND", b"")
        out = tags.embed(head + rest, self.info)
        self.assertTrue(out.startswith(head) and out.endswith(rest) and len(out) > len(head + rest))
        size = struct.unpack(">I", out[len(head):len(head) + 4])[0]
        body = out[len(head) + 4:len(head) + 8 + size]
        self.assertEqual(body[:4], b"iTXt")
        self.assertEqual(struct.unpack(">I", out[len(head) + 8 + size:len(head) + 12 + size])[0], zlib.crc32(body))
        self.assertIn("\u00e9t\u00e9".encode(), body)
        self.assertIn(b"A &lt;board&gt;", body)

    def test_files_it_cannot_tag_safely_come_back_unchanged(self):
        tagged = tags.embed(REAL_JPG, self.info)
        self.assertNotEqual(tagged, REAL_JPG)
        for data in (tagged, JPG + b"https://broken", b"II*\x00tif", b"%PDF-1.4", b"\x89PNG\r\n\x1a\nshort", b""):
            self.assertEqual(tags.embed(data, self.info), data)


if __name__ == "__main__":
    unittest.main()
