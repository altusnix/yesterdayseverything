"""Run with: python3 -m unittest discover -s .claude/skills/yesterdays-concepts/scripts"""
import datetime
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archives as ar  # noqa: E402
import collect  # noqa: E402

JPG = b"\xff\xd8\xff\xe0"


def plan(**extra):
    return {"episode": "Test houses", "slug": "test-houses", "playlist": "Housing", "look": "navy",
            "concept": {"fact": "A fact", "facts": [{"id": "S1", "text": "Yes", "checked": True}, {"id": "S2", "text": "Maybe"}]},
            "terms": [{"term": f"{s} term", "backup": s, "shot": s, "keyword": "house", "archives": ["prelinger" if s == "film" else "commons"]}
                      for s in collect.SHOTS], **extra}


class Rights(unittest.TestCase):
    def test_wording(self):
        for words, want in {
            "No known restrictions on publication.": "use", "CC0": "use", "Public domain": "use",
            "https://creativecommons.org/publicdomain/mark/1.0/": "use", "CC BY-SA 4.0": "check",
            "https://creativecommons.org/licenses/by-nc/3.0/": "skip", "CC BY-ND 2.0": "skip", "Editorial use only": "skip",
            "Not in the public domain": "check", "Publication may be restricted.": "check", "Rights unknown": "skip", "": "check",
            "All rights reserved": "skip", "Rights status not evaluated": "check",
        }.items():
            self.assertEqual(ar.judge(words)[0], want, words)

    def test_year_moves_on_january_first(self):
        self.assertEqual(ar.public_domain_before(datetime.date(2026, 12, 31)), 1931)
        self.assertEqual(ar.public_domain_before(datetime.date(2027, 1, 1)), 1932)

    def test_a_date_alone_never_means_use(self):
        self.assertEqual(ar.judge("", 1900)[0], "check")


class Runs(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = os.path.join(self.tmp.name, "Playlists Assets")
        os.mkdir(self.root)
        self.calls, self.files = [], {}

        def fake(name):
            def search(term, limit, years=None, film=False):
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

    def test_every_shot_type_is_required(self):
        with self.assertRaises(SystemExit):
            self.do("search", self.file({**plan(), "terms": plan()["terms"][:3]}))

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

    def test_titles_cannot_break_the_board(self):
        evil = [ar.item("commons", "e", title="x", url="javascript:alert(1)", rights="CC0", creator="")]
        evil[0]["title"] = '<script>alert(1)</script>'
        with mock.patch.dict(ar.SEARCHES, {n: lambda *a, **k: [dict(evil[0])] for n in ar.SEARCHES}):
            self.do("search", self.file(plan()))
        with open(os.path.join(self.root, "Search history", "runs", self.latest()["id"], "board.html")) as f:
            page = f.read()
        self.assertNotIn("<script>alert", page)
        self.assertNotIn('href="javascript', page)


if __name__ == "__main__":
    unittest.main()
