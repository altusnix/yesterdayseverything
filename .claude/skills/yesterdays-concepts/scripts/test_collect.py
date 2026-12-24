"""Run with: python3 -m unittest discover -s .claude/skills/yesterdays-concepts/scripts"""
import base64
import datetime
import io
import json
import os
import struct
import sys
import tempfile
import unittest
import unittest.mock
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archives as ar  # noqa: E402
import collect  # noqa: E402

JPG = b"\xff\xd8\xff\xe0"


def plan(**extra):
    return {"episode": "Test houses", "slug": "test-houses", "playlist": "Housing", "approved": True,
            "concept": {"fact": "A fact", "facts": [{"id": "S1", "text": "Yes", "checked": True}, {"id": "S2", "text": "Maybe"}]},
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

    def test_past_topics_are_listed_and_compared(self):
        self.assertIn("Nothing covered", self.do("topics"))
        self.do("search", self.file({**plan(), "episode": "The Carl D. Bradley: Lake Michigan's 1958 wreck", "slug": "bradley"}))
        scripts = os.path.join(self.root, "Housing", "Scripts")
        os.makedirs(scripts)
        open(os.path.join(scripts, "Levittown draft.docx"), "w").close()
        out = self.do("topics")
        for words in ("Housing: The Carl D. Bradley", "0 saved", "About: A fact", "Keywords: house", "Housing/Scripts/Levittown draft.docx"):
            self.assertIn(words, out)
        out = self.do("topics", "--compare", "Sinking of the Bradley", "Levittown's first owners", "Lake Michigan car ferries").splitlines()
        self.assertEqual([x[:5] for x in out if x[0] != " "], ["CHECK", "CHECK", "NEW  "])

    def test_ideas_join_the_topic_list_and_leave_the_rest_alone(self):
        path = os.path.join(self.root, "topic-backlog.md")
        with unittest.mock.patch.dict(os.environ, {"YE_PROJECT": self.root}):
            mine = "# My topics\n\nA note of mine\n\n### housing\n* Old idea\n\n## Tools\n| a | b |\n"
            with open(path, "w") as f:
                f.write(mine)
            self.do("idea", "The first porch swing", "--playlist", "Housing", "--note", "Who hung it")
            self.do("idea", "Where stop signs began")
            with open(path) as f:
                lines = f.read().splitlines()
            self.assertTrue(lines[6].startswith("- The first porch swing: Who hung it (added "), lines)
            self.assertEqual(lines[:6] + lines[7:10], mine.splitlines())
            self.assertEqual(lines[-3], "## Not sorted yet")
            for topic in ("Old idea", "porch swing first"):
                with self.assertRaisesRegex(SystemExit, "nothing was added"):
                    self.do("idea", topic)
            with self.assertRaisesRegex(SystemExit, "no playlist folder"):
                self.do("idea", "Something else", "--playlist", "Nope")
            os.remove(path)
            self.do("idea", "Where stop signs began", "--playlist", "housing")
            with open(os.path.join(self.root, "backlog", "topic-backlog.md")) as f:
                self.assertIn("## Housing\n\n- Where stop signs began (added ", f.read())

    def test_a_used_topic_moves_to_the_archive_after_the_search(self):
        path, archive = (os.path.join(self.root, f"topic-{x}.md") for x in ("backlog", "archive"))
        with unittest.mock.patch.dict(os.environ, {"YE_PROJECT": self.root}):
            with open(path, "w") as f:
                f.write("# Topics\n\n- Keep me\n- [ ] Porch swings: who hung them\n  - my note\n- Keep me too\n\n| Stop signs | Detroit |\n\n### Zippers\nA line\n")
            with open(archive, "w") as f:
                f.write("My archive\n")
            out = self.do("search", self.file({**plan(), "backlog_line": "- [ ] Porch swings: who hung them"}))
            self.assertIn("Moved to topic-archive.md under Housing", out)
            with open(path) as f:
                self.assertEqual(f.read(), "# Topics\n\n- Keep me\n- Keep me too\n\n| Stop signs | Detroit |\n\n### Zippers\nA line\n")
            with open(archive) as f:
                self.assertRegex(f.read(), r"^My archive\n\n## Housing\n\n- Porch swings: who hung them \(used [\d-]+\)\n  - my note\n$")
            self.assertIn("CHECK", self.do("topics", "--compare", "Porch swings"))
            with self.assertRaisesRegex(SystemExit, "already used"):
                self.do("idea", "Porch swings")
            self.assertIn("Nothing moved", self.do("used", "Keep", "--playlist", "Housing"))
            self.do("used", "| Stop signs | Detroit |", "--playlist", "Housing")
            self.do("used", "### Zippers", "--playlist", "Housing")
            with open(archive) as f:
                self.assertRegex(f.read(), r"- Stop signs \| Detroit \(used .*\)\n- Zippers \(used .*\)\n  A line\n$")
            with open(path) as f:
                self.assertNotIn("Zippers", f.read())

    def test_nothing_is_collected_before_the_concept_is_approved(self):
        for value in (False, None, "yes"):
            with self.assertRaisesRegex(SystemExit, "Show the user the concept"):
                self.do("search", self.file({**plan(), "approved": value}))
        with self.assertRaisesRegex(SystemExit, "only when the user asks"):
            self.do("test", self.file([{"idea": "x", "terms": ["y"]}]))
        self.assertEqual(self.calls, [])
        self.assertIn("usable", self.do("test", self.file([{"idea": "x", "terms": ["y"]}]), "--asked"))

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
        for ink in ("black", "white"):
            with open(os.path.join(kit, f"one-mark-{ink}.svg"), "w") as f:
                f.write(f"<svg>{ink}</svg>")
        self.do("sheet")
        self.assertIn(base64.b64encode(b"<svg>white</svg>").decode(), self.sheet())
        path = self.do("brief", "latest").split("Script brief: ")[1].strip()
        with open(path) as f:
            text = f.read()
        self.assertTrue(text.startswith('<img class="logo"'))
        self.assertIn(base64.b64encode(b"<svg>black</svg>").decode(), text)

    def test_brief_splits_facts_and_never_overwrites(self):
        self.do("search", self.file(plan()))
        self.do("save", "latest", self.number("wide"))
        self.do("brief", "latest")
        self.do("brief", "latest")
        folder = os.path.join(self.root, "Housing", "Concepts")
        self.assertEqual(len(os.listdir(folder)), 2)
        with open(os.path.join(folder, sorted(os.listdir(folder))[0])) as f:
            words = f.read()
        self.assertLess(words.index("[S1]"), words.index("Needs checking"))
        self.assertGreater(words.index("[S2]"), words.index("Needs checking"))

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


if __name__ == "__main__":
    unittest.main()
