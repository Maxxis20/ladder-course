#!/usr/bin/env python3
"""Serve the course on localhost. Usage: ./serve.py [--open]   (PORT=8642 by default)"""
import http.server
import os
import sys
import webbrowser

PORT = int(os.environ.get("PORT", "8642"))


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


os.chdir(os.path.dirname(os.path.abspath(__file__)))
with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as srv:
    url = f"http://127.0.0.1:{PORT}/"
    print(f"Rungs is running at {url}  (Ctrl+C to stop)", flush=True)
    if "--open" in sys.argv:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
