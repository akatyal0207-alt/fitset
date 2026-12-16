"""Static server whose root can be switched at runtime: GET /__root?d=<abs dir>. Mimics deed.page cache headers."""
import http.server, os, sys, urllib.parse, functools
ROOT = {'d': sys.argv[2] if len(sys.argv) > 2 else '.'}
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = urllib.parse.urlparse(path).path
        rel = urllib.parse.unquote(p).lstrip('/')
        return os.path.join(ROOT['d'], rel)
    def do_GET(self):
        # content changes when the root is switched, so mtime-based 304s would lie: always send the body
        if 'If-Modified-Since' in self.headers: del self.headers['If-Modified-Since']
        u = urllib.parse.urlparse(self.path)
        if u.path == '/__root':
            ROOT['d'] = urllib.parse.parse_qs(u.query)['d'][0]
            self.send_response(200); self.end_headers(); self.wfile.write(b'ok'); return
        return super().do_GET()
    def end_headers(self):
        p = urllib.parse.urlparse(self.path).path
        # same headers deed.page sends
        if p.endswith('.html') or p.endswith('/'): self.send_header('Cache-Control', 'public, max-age=0, s-maxage=21600, stale-while-revalidate=86400')
        else: self.send_header('Cache-Control', 'public, max-age=60, s-maxage=86400, stale-while-revalidate=604800')
        super().end_headers()
    def log_message(self, fmt, *a):
        if os.environ.get("SWLOG"): open(os.environ["SWLOG"], "a").write((fmt % a) + " " + str(self.headers.get("Service-Worker", "")) + "\n")
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
