"""Every call to an archive goes through here: pacing, waits, blocks and the request log."""
import csv
import datetime
import email.utils
import json
import os
import random
import re
import subprocess
import time
import urllib.parse

AGENT = "archive-asset-collector/1.0"
CONNECT, SLOWEST = 10, 60  # seconds to reach a site, and to wait for its answer
HOUR = 3600
# The least number of seconds between calls to one site. A search can ask for more.
PACE = {"www.loc.gov": 4.5, "tile.loc.gov": 0.5, "commons.wikimedia.org": 1, "upload.wikimedia.org": 0.5, "archive.org": 1, "www.digitalcommonwealth.org": 5}
SLOW = {"commons.wikimedia.org": (1, 5)}  # after an answer that took over 1 second, wait 5
FULL_STOP = {"www.loc.gov"}  # each call during a block here starts its hour again, so any refusal stops it
ROBOT = r"captcha|cf-challenge|are you a (ro)?bot|verify (that )?you are (a )?human|checking your browser"
LOG = ["time", "host", "seconds", "status", "asked to wait", "error"]


class ArchiveError(Exception):
    pass


class NoKey(ArchiveError):
    """The archive needs a free key that isn't in .env yet."""


class Busy(ArchiveError):
    """Worth another try later. `wait` is how many seconds it asked for, or 0."""

    def __init__(self, message, wait=0):
        super().__init__(message)
        self.wait = wait


class Blocked(ArchiveError):
    """Nothing may be sent to this site until `until`."""

    def __init__(self, message, until):
        super().__init__(message)
        self.until = until


folder = None  # the Search history folder. Without one, nothing is remembered between commands
_hosts = {}


def remember_in(path):
    global folder
    folder = path
    _hosts.clear()


def hosts():
    if folder:
        try:
            with open(os.path.join(folder, "hosts.json"), encoding="utf-8") as f:
                _hosts.update(json.load(f))
        except (OSError, ValueError):
            pass
    return _hosts


def note(host, **facts):
    known = hosts().setdefault(host, {})
    known.update(facts)
    if folder:
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, "hosts.json")
        with open(path + ".tmp", "w", encoding="utf-8") as f:
            json.dump(_hosts, f, indent=1)
        os.replace(path + ".tmp", path)


def clock(stamp):
    return f"{datetime.datetime.fromtimestamp(stamp):%b %-d, %-I:%M %p}"


def redact(words):
    """One short line with no key in it."""
    line = re.sub(r"\s+", " ", str(words or "")).strip()
    line = re.sub(r"(?i)([\w-]*(?:key|token|secret|password)[\w-]*[\"']?\s*[=:]\s*[\"']?)[^&\s\"',;]+", r"\1[hidden]", line)
    return re.sub(r"(?i)\b(bearer|basic)\s+\S+", r"\1 [hidden]", line)[:200]


def log(host, seconds, status, wait="", error=""):
    if not folder:
        return
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, "requests.csv")
    new = not os.path.exists(path)
    with open(path, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if new:
            w.writerow(LOG)
        error = redact(error)
        w.writerow([f"{datetime.datetime.now():%Y-%m-%d %H:%M:%S}", host, f"{seconds:.1f}", status, wait or "", "'" + error if error[:1] in "=+-@" and error else error])


def asked_wait(value):
    """Retry-After is a number of seconds or a date."""
    value = (value or "").strip()
    if value.isdigit():
        return int(value)
    try:
        return max(0, round(email.utils.parsedate_to_datetime(value).timestamp() - time.time()))
    except (TypeError, ValueError, IndexError):
        return 0


def backoff(turn, first=5):
    """Doubles each time, with some randomness."""
    return first * 2 ** turn * random.uniform(1, 1.4)


def quoted(value):
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t") + '"'


def turn_for(host, gap):
    """Wait for this site's turn, or stop if it said not to call yet."""
    known = hosts().get(host) or {}
    left = known.get("until", 0) - time.time()
    if left > 90:
        raise Blocked(f"{host} asked for a break until {clock(known['until'])}. Nothing was sent", known["until"])
    wait = max(left, known.get("last", 0) + max(gap, PACE.get(host, 0), known.get("gap", 0)) - time.time())
    if 0 < wait <= 100:  # a last call in the future means the clock changed, so don't wait on it
        time.sleep(wait)
    note(host, last=time.time())


def block(host, wait, why):
    until = time.time() + max(wait, HOUR)
    note(host, until=until)
    raise Blocked(f"{host} {why}. Nothing more goes to it until {clock(until)}", until)


def call(url, gap, timeout, binary, part, header, body):
    host = urllib.parse.urlsplit(url).hostname or ""
    turn_for(host, gap)
    # The address, headers and any form data go in quietly, not on the command line, because they can hold a key.
    config = [f"url = {quoted(url)}", *(f"header = {quoted(h)}" for h in header.splitlines() if h), *([f"data-raw = {quoted(body)}"] if body else [])]
    start = time.time()
    done = subprocess.run(
        ["curl", "-sS", *([] if header else ["-L"]), "--globoff", "--proto", "=https,http", "--proto-redir", "=https,http", "--connect-timeout", str(CONNECT),
         "--max-time", str(timeout), "-A", AGENT, *(["-r", f"{part[0]}-{part[1]}"] if part else []), "-w", "\n%{http_code} %header{retry-after}", "-K", "-"],
        input="\n".join(config).encode(), capture_output=True)
    took = time.time() - start
    if host in SLOW:
        note(host, gap=SLOW[host][1] if took > SLOW[host][0] else 0)
    if done.returncode:
        why = redact(done.stderr.decode("utf-8", "replace")) or "no answer"
        log(host, took, f"curl {done.returncode}", error=why)
        raise (Busy if done.returncode in (7, 28, 52, 56, 92) else ArchiveError)(why)  # too slow, or the connection dropped
    data, _, tail = done.stdout.rpartition(b"\n")
    code, _, later = tail.decode("ascii", "replace").partition(" ")
    wait = asked_wait(later)
    start_of = b"" if binary and code in ("200", "206") else data[:20000]
    page = re.match(rb"\s*<(!doctype html|html)", start_of, re.I)
    robot = bool(page and re.search(ROBOT, start_of.decode("utf-8", "replace"), re.I))
    good = code in ("200", "206")
    log(host, took, "bot check" if robot else code, wait, "" if good else re.sub(r"<[^>]*>|[{}]", " ", data[:600].decode("utf-8", "replace")))
    if robot:
        block(host, wait, "is asking for a bot check")
    if host in FULL_STOP and code in ("403", "429"):
        block(host, wait, f"refused more searches (HTTP {code})")
    if code in ("429", "502", "503", "504"):
        if wait:
            note(host, until=time.time() + wait)
        raise Busy(f"HTTP {code}, " + ("too many requests" if code == "429" else "too busy"), wait)
    if not good:
        raise ArchiveError(f"HTTP {code}")
    return data if binary else data.decode("utf-8", "replace")


def fetch(url, gap=0.0, timeout=SLOWEST, binary=False, part=None, tries=1, header="", body=""):
    """One answer from an archive. `gap` is the least number of seconds between calls to that site. `part` is a byte range, like (0, 999).

    A search makes one try, because the queue in collect.py tries again later. Saves and previews pass more `tries`.
    """
    url = urllib.parse.quote(url, safe="%/:=&?~#+!$,;'@()*[]")
    for turn in range(tries):
        try:
            return call(url, gap, timeout, binary, part, header, body)
        except Busy as e:
            if turn == tries - 1 or e.wait > 90:
                raise
            time.sleep(max(e.wait, backoff(turn)))
