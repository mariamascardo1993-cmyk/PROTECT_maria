"""Serve this project locally without caching stale HTML or scripts."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import argparse

PROJECT = Path(__file__).resolve().parent
MOBILE_ROOT = PROJECT.parent / 'Protect_mobile'
ROOT = PROJECT

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def translate_path(self, path):
        parts = [unquote(part) for part in urlsplit(path).path.split('/')]
        if len(parts) > 1 and parts[1] == 'Protect_mobile':
            mobile_root = MOBILE_ROOT.resolve()
            target = mobile_root.joinpath(*parts[2:]).resolve()
            if target != mobile_root and mobile_root not in target.parents:
                return str(mobile_root / '__invalid_path__')
            return str(target)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def do_GET(self):
        # Force a complete response instead of validating an older cached page.
        if 'If-Modified-Since' in self.headers:
            del self.headers['If-Modified-Since']
        super().do_GET()

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=5501)
    port = parser.parse_args().port
    print(f'Open http://127.0.0.1:{port}/signin/sign-in.html', flush=True)
    try:
        ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
    except KeyboardInterrupt:
        pass
