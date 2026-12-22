"""Local server that sends the same security headers as production.

    python scripts/serve.py          the site, on http://localhost:4173
    python scripts/serve.py --tests  the browser tests, on http://localhost:4174/tests/
"""

import functools
import http.server
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TESTS = "--tests" in sys.argv
CONFIG = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
HEADERS = [h for rule in CONFIG["headers"] for h in rule["headers"]]


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        if not TESTS:
            for header in HEADERS:
                self.send_header(header["key"], header["value"])
        super().end_headers()


port = 4174 if TESTS else 4173
folder = ROOT if TESTS else ROOT / "public"
print(f"http://localhost:{port}/{'tests/' if TESTS else ''}", flush=True)
handler = functools.partial(Handler, directory=str(folder))
http.server.ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
