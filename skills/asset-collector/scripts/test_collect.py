"""Run with: python3 -m unittest discover -s skills/asset-collector/scripts"""
import base64
import datetime
import io
import json
import os
import shutil
import struct
import sys
import tempfile
import unittest
import zlib
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archives as ar  # noqa: E402
import collect  # noqa: E402
import tags  # noqa: E402

JPG = b"\xff\xd8\xff\xe0"


def plan(**extra):
    return {"episode": "Test houses", "slug": "test-houses", "playlist": "Housing",
            "concept": {"slug": "test-houses", "story": "A story"},
            "terms": [{"term": f"{s} term", "backup": s, "shot": s, "keyword": "house", "archives": ["prelinger" if s == "film" else "commons"]}
                      for s in collect.ALL], **extra}


class Rights(unittest.TestCase):
    def test_wording(self):
        for words, want in {
            "No known restrictions on publication.": "use", "CC0": "use", "Public domain": "use",
            "https://creativecommons.org/publicdomain/mark/1.0/": "use", "CC BY-SA 4.0": "check",
            "https://creativecommons.org/licenses/by-nc/3.0/": "skip", "CC BY-ND 2.0": "skip", "Editorial use only": "skip",
            "Not in the public domain": "check", "Publication may be restricted.": "check", "Rights unknown": "skip", "": "check",
            "All rights reserved": "skip", "Rights status not evaluated": "check",
            "http://rightsstatements.org/vocab/NoC-US/1.0/": "use", "http://rightsstatements.org/vocab/InC/1.0/": "skip",
            "http://rightsstatements.org/vocab/NoC-NC/1.0/": "skip", "http://rightsstatements.org/vocab/CNE/1.0/": "check",
        }.items():
            self.assertEqual(ar.judge(words)[0], want, words)

    def test_year_moves_on_january_first(self):
        self.assertEqual(ar.public_domain_before(datetime.date(2026, 12, 31)), 1931)
        self.assertEqual(ar.public_domain_before(datetime.date(2027, 1, 1)), 1932)

    def test_a_date_alone_never_means_use(self):
        self.assertEqual(ar.judge("", 1900)[0], "check")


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

        for p in (mock.patch.dict(ar.SEARCHES, {n: fake(n) for n in ar.SEARCHES}), mock.patch.object(ar, "fetch", fetch),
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
            t["shot"] = "details"
        p["terms"] = p["terms"][:1] + plan()["terms"]
        self.assertIn("MISSING  'swing patent'", self.do("check", self.file(p)))
        with self.assertRaisesRegex(SystemExit, "swing patent"):
            self.do("search", self.file(p))
        self.assertEqual(self.calls, [])

    def test_the_board_says_what_each_find_is_for_and_what_is_still_missing(self):
        self.concept()
        p, _ = self.draft("porch-swing")
        for t in p["terms"]:
            t.update(shot="details", archives=["commons"])
        p["terms"] += plan()["terms"]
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
        p["terms"] = [{"term": a, "asset": a, "shot": "details", "archives": ["commons", "loc", "dpla"], "core": True} for a in p["assets"]] + p["terms"]
        with mock.patch.dict(ar.SEARCHES, {n: many for n in ar.SEARCHES}):
            out = self.do("search", self.file(p))
        self.assertIn("14 of 14 found", out)
        self.assertIn("8 of 8 shot types", out)
        self.assertLessEqual(len(self.latest()["results"]), 60)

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
            return [ar.item("commons", term, title=term, url="https://x.test/" + kind, file="https://x.test/" + kind, kind=kind, rights="CC0", seconds=65)]
        self.files = {"https://x.test/sound": b"ID3 toot", "https://x.test/graphic": b"<svg></svg>"}
        with mock.patch.dict(ar.SEARCHES, {n: find for n in ar.SEARCHES}):
            self.do("search", self.file(plan()))
            out = self.do("save", "latest", self.number("sounds"), self.number("graphics"))
        self.assertIn("Housing/Sounds/test-houses-sounds-sounds-term.mp3", out)
        self.assertIn("Housing/Graphics/test-houses-graphics-graphics-term.svg", out)
        self.assertIn("8 of 8 shot types", out)
        self.assertIn("1:05 long", self.sheet())
        self.assertIn("<audio", self.sheet())

    def test_filler_is_on_unless_turned_off_and_never_counts_as_coverage(self):
        p = plan()
        p["terms"][0]["archives"] = ["pixabay"]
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
        self.assertEqual(sum(r["title"] == "Shared" for r in run["results"]), 2)  # one from each archive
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
        asset = {"term": "wide term", "asset": "porch swing", "shot": "wide", "core": True}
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
        self.assertNotIn('class="logo"', self.sheet())
        kit = os.path.join(self.root, "..", "Branding", "yesterdays-everything-brand-kit", "assets", "One-color")
        os.makedirs(kit)
        with open(os.path.join(kit, "one-mark-white.svg"), "w") as f:
            f.write("<svg>white</svg>")
        self.do("sheet")
        self.assertIn(base64.b64encode(b"<svg>white</svg>").decode(), self.sheet())

    def test_pass_and_stats(self):
        self.do("search", self.file(plan()))
        self.do("save", "latest", self.number("wide"))
        self.do("pass", "latest", f"{self.number('people')}=wrong-era")
        out = self.do("stats")
        self.assertIn("1 picks", out)
        self.assertIn("wrong era (1)", out)

    def sheet(self):
        with open(os.path.join(self.root, "Contact sheet.html"), encoding="utf-8") as f:
            return f.read()

    def test_contact_sheet_lists_each_asset_once_with_its_data(self):
        path = self.file(plan())
        self.do("search", path)
        n = self.number("wide")
        self.do("save", "latest", n)
        self.do("search", path, "--again")
        page = self.sheet()
        rows = {r["uid"] for r in self.latest()["results"]}
        self.assertEqual(page.count('<article class="card"'), len(rows))
        self.assertEqual(page.count('data-status="Saved"'), 1)
        for words in ("Public domain", "wide term", "any year", "Housing/Images/test-houses-wide", "Archive photo", "Also on"):
            self.assertIn(words, page)
        self.assertNotIn("deleted since", page)
        images = os.path.join(self.root, "Housing", "Images")
        os.remove(os.path.join(images, os.listdir(images)[0]))
        self.do("sheet")
        self.assertIn("deleted since", self.sheet())

    def test_a_missing_key_does_not_stop_the_run(self):
        def none(*a, **k):
            raise ar.NoKey("DPLA isn't connected yet")
        p = plan()
        for t in p["terms"][:3]:
            t["archives"] = ["dpla", "commons"]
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
            pages = f.read(), self.sheet()
        for page in pages:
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
        for t in p["terms"]:
            t["archives"] = ["prelinger" if t["shot"] == "film" else "commons"]
        extra = [{"term": f"general {i}", "shot": "wide", "archives": ["commons"]} for i in range(9)]
        p["terms"] = extra + p["terms"] + [{"term": "main fact", "shot": "wide", "archives": ["commons"], "core": True}]
        with mock.patch.dict(ar.SEARCHES, {n: many for n in ar.SEARCHES}):
            out = self.do("search", self.file(p), "--max", "40")
        run = self.latest()
        self.assertLessEqual(len(run["results"]), 40)
        self.assertEqual(self.calls[0][1], "main fact")
        self.assertEqual({r["shot"] for r in run["results"]}, set(collect.ALL))
        self.assertIn("Not searched", out)
        self.assertFalse(any(s["term"] == "general 8" for s in collect.Store(self.root).data["searches"]))

    def test_the_usual_most_is_60_and_guided_finds_can_still_be_added(self):
        def many(term, limit, years=None, want="image"):
            return [ar.item("commons", f"{term}{i}", title=f"{term} {i}", url=f"https://x.test/{term}{i}", rights="CC0") for i in range(limit)]
        p = plan()
        p["terms"] += [{"term": f"general {i}", "shot": "wide", "archives": ["commons"]} for i in range(20)]
        with mock.patch.dict(ar.SEARCHES, {n: many for n in ar.SEARCHES}):
            self.do("search", self.file(p))
        self.assertEqual(len(self.latest()["results"]), 60)
        self.do("add", "latest", self.file({"title": "By hand", "url": "https://x.test/hand", "collection": "C", "rights": "CC0", "archive": "flickr",
                                            "shot": "details", "term": "hand"}))
        self.assertEqual(len(self.latest()["results"]), 61)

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
            self.assertIn(words, self.sheet())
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
        self.assertIn('data-type="Advertisement"', self.sheet())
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
