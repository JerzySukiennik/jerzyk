# Jerzyk: local dev server with caching off; POST /__save/<name> stores a body in Niepotrzebne/out.
import functools, http.server, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "Niepotrzebne", "out")


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        m = re.fullmatch(r"/__save/([A-Za-z0-9_.-]+)", self.path)
        if not m:
            self.send_error(404)
            return
        os.makedirs(OUT, exist_ok=True)
        n = int(self.headers.get("Content-Length", "0"))
        with open(os.path.join(OUT, m.group(1)), "wb") as f:
            f.write(self.rfile.read(n))
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")

    def log_message(self, *a):
        pass


Handler.extensions_map.update({".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml"})
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8742
http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=ROOT)).serve_forever()
