#!/usr/bin/env python3
"""Serve the LCEP static site locally with no third-party dependencies.

Usage:
    python py/serve.py
    python py/serve.py --port 8080 --open

ဤဆိုက်ကို ကိုယ်ပိုင်ကွန်ပျူတာတွင် ကြည့်ရှုရန် ဒေသတွင်း ဝဘ်ဆာဗာတစ်ခုကို
စတင်ပေးသည်။ ပြင်ပလိုအပ်ချက်များ မရှိပါ။
"""

from __future__ import annotations

import argparse
import functools
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class NoCacheHandler(SimpleHTTPRequestHandler):
    """Static file handler with development-friendly fresh responses."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".ttf": "font/ttf",
        ".woff2": "font/woff2",
    }

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        # Keep the terminal quiet unless something looks like an error.
        status = args[1] if len(args) > 1 else ""
        if isinstance(status, str) and status.startswith(("4", "5")):
            super().log_message(format, *args)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Serve the LCEP site locally.")
    parser.add_argument("--host", default="127.0.0.1", help="Interface to bind (default: 127.0.0.1).")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind (default: 8000).")
    parser.add_argument("--open", action="store_true", help="Open the site in the default browser.")
    args = parser.parse_args(argv)

    if not ROOT.joinpath("index.html").is_file():
        print("Could not find index.html next to the py folder.", file=sys.stderr)
        return 1

    handler = functools.partial(NoCacheHandler, directory=str(ROOT))
    try:
        server = ThreadingHTTPServer((args.host, args.port), handler)
    except OSError as exc:
        print(f"Could not start the server: {exc}", file=sys.stderr)
        print("ဆာဗာကို စတင်၍ မရပါ။ အခြား port တစ်ခုကို စမ်းကြည့်ပါ။", file=sys.stderr)
        return 1

    host, port = server.server_address[:2]
    url = f"http://{host}:{port}/"
    print(f"LCEP is running at {url}")
    print("Press Ctrl+C to stop. / ရပ်ရန် Ctrl+C ကို နှိပ်ပါ။")
    if args.open:
        webbrowser.open(url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped / ဆာဗာကို ရပ်လိုက်ပါပြီ။")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
