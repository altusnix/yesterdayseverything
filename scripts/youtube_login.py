#!/usr/bin/python3
"""Gets a YouTube refresh token and saves it to .env. Never prints a key or token.

Run it once: scripts/youtube_login.py
It opens Google's sign-in, checks you picked the right channel, then saves the
token. It doesn't upload or change anything on YouTube.
"""
import base64, hashlib, html, http.server, json, os, re, secrets, sys, tempfile, time
import urllib.error, urllib.parse, urllib.request, webbrowser

ENV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")
AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
CHANNELS = "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true"
# Uploads, thumbnails, playlists and captions, plus read-only analytics.
SCOPES = ["https://www.googleapis.com/auth/youtube.force-ssl",
          "https://www.googleapis.com/auth/yt-analytics.readonly"]
WAIT_SECONDS = 300


class Stop(Exception):
    """A problem to explain in plain words."""


def read_env():
    values = {}
    with open(ENV) as f:
        for line in f:
            m = re.match(r"^([A-Z][A-Z0-9_]*)=(.*)$", line.rstrip("\r\n"))
            if m:
                values[m[1]] = m[2].strip().strip("\"'")
    return values


def save_token(token):
    with open(ENV) as f:
        text = f.read()
    line = "YOUTUBE_REFRESH_TOKEN=" + token
    text, count = re.subn(r"(?m)^YOUTUBE_REFRESH_TOKEN=.*$", lambda _: line, text)
    if not count:
        text = text.rstrip("\n") + "\n" + line + "\n"
    folder = os.path.dirname(os.path.abspath(ENV))
    fd, tmp = tempfile.mkstemp(prefix=".env.", dir=folder)  # created private (600)
    try:
        with os.fdopen(fd, "w") as f:
            f.write(text)
        os.replace(tmp, ENV)
    except BaseException:
        os.unlink(tmp)
        raise


def call(url, data=None, bearer=None):
    body = urllib.parse.urlencode(data).encode() if data else None
    req = urllib.request.Request(url, data=body)
    if bearer:
        req.add_header("Authorization", "Bearer " + bearer)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            info = json.load(e)
        except ValueError:
            info = {}
        err = info.get("error")
        if isinstance(err, dict):
            reason = (err.get("errors") or [{}])[0].get("reason", err.get("status", ""))
        else:
            reason = err or ""
        raise Stop(explain(str(reason), e.code))
    except urllib.error.URLError:
        raise Stop("Couldn't reach Google. Check your internet connection and try again.")


def explain(reason, code):
    known = {
        "invalid_client": "Google didn't accept the client ID and secret. Check both in .env.",
        "invalid_grant": "The sign-in expired before it finished. Run this again.",
        "accessNotConfigured": "The YouTube Data API v3 isn't turned on for this project. Turn it on in Google Cloud, wait a minute and run this again.",
        "quotaExceeded": "YouTube's daily limit is used up. Try again tomorrow.",
    }
    return known.get(reason, "Google returned an error (%s %s)." % (code, reason))


def wait_for_code(server, state):
    result = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query))
            if q.get("state") != state or not ("code" in q or "error" in q):
                self.send_response(404)
                self.end_headers()
                return
            result.update(q)
            message = "Approved. Go back to Claude Code or Terminal." if "code" in q else "Sign-in was cancelled."
            page = ("<!doctype html><html lang=en><meta charset=utf-8><title>YouTube sign-in</title>"
                    "<p style='font:20px system-ui;margin:3rem'>%s</p></html>" % html.escape(message)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, *args):
            pass  # The request line holds the sign-in code, so never log it.

    server.RequestHandlerClass = Handler
    server.timeout = 1
    end = time.time() + WAIT_SECONDS
    while not result and time.time() < end:
        server.handle_request()
    if not result:
        raise Stop("Nobody approved the sign-in within 5 minutes. Run this again when you're ready.")
    if "error" in result:
        raise Stop("The sign-in was cancelled or blocked (%s). Nothing was saved." % result["error"][:60])
    return result["code"]


def main():
    env = read_env()
    client, secret, wanted = (env.get(k, "") for k in
                              ("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_CHANNEL_ID"))
    if not (client and secret and wanted):
        raise Stop("Fill in the YouTube client ID, client secret and channel ID in .env first.")

    state = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    server = http.server.HTTPServer(("127.0.0.1", 0), http.server.BaseHTTPRequestHandler)
    try:
        redirect = "http://127.0.0.1:%d" % server.server_port
        url = AUTH + "?" + urllib.parse.urlencode({
            "client_id": client, "redirect_uri": redirect, "response_type": "code",
            "scope": " ".join(SCOPES), "state": state, "code_challenge": challenge,
            "code_challenge_method": "S256", "access_type": "offline", "prompt": "consent select_account"})
        print("Opening Google's sign-in in your browser. Pick the Yesterday's Everything channel.", flush=True)
        if not webbrowser.open(url):
            print("The browser didn't open. Copy this link into it:\n" + url, flush=True)
        code = wait_for_code(server, state)
    finally:
        server.server_close()

    tokens = call(TOKEN, {"client_id": client, "client_secret": secret, "code": code, "code_verifier": verifier,
                          "redirect_uri": redirect, "grant_type": "authorization_code"})
    if set(SCOPES) - set(tokens.get("scope", "").split()):
        raise Stop("Some permissions were left unchecked. Run this again and tick every box. Nothing was saved.")
    if not tokens.get("refresh_token"):
        raise Stop("Google didn't send a refresh token. Run this again. Nothing was saved.")

    channels = call(CHANNELS, bearer=tokens["access_token"]).get("items", [])
    match = [c for c in channels if c["id"] == wanted]
    if not match:
        names = ", ".join(c["snippet"]["title"] for c in channels) or "an account with no channel"
        raise Stop("You picked %s, which isn't the channel in .env. Run this again and pick the right one. Nothing was saved." % names)

    save_token(tokens["refresh_token"])
    print("Done. Connected to %s, and the token is saved in .env." % match[0]["snippet"]["title"])
    if "refresh_token_expires_in" in tokens:
        days = int(tokens["refresh_token_expires_in"]) // 86400
        print("WARNING: this token stops working in %d days. In Google Auth Platform, open Audience, "
              "set the app to Personal or In production, then run this again." % days)


if __name__ == "__main__":
    try:
        main()
    except Stop as e:
        sys.exit("Stopped: " + str(e))
    except KeyboardInterrupt:
        sys.exit("\nStopped. Nothing was saved.")
