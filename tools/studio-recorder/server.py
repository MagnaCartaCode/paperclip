#!/usr/bin/env python3
"""Studio Recorder's local server. Serves the page, and passes on cameras that macOS has but Chrome
does not list (such as an iPhone), using ffmpeg. Only this Mac can reach it; nothing is stored or uploaded."""
import json, os, re, select, shutil, subprocess, sys, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = 47811
HERE = os.path.dirname(os.path.abspath(__file__))
FFMPEG = shutil.which('ffmpeg') or next((p for p in ('/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg') if os.path.exists(p)), None)
cache = (0, [])


def cameras():
    """[(index, name)] of the video devices macOS offers. Listing does not switch a camera on."""
    global cache
    if not FFMPEG:
        return []
    if time.time() - cache[0] > 5:
        r = subprocess.run([FFMPEG, '-hide_banner', '-f', 'avfoundation', '-list_devices', 'true', '-i', ''],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, errors='replace', timeout=15)
        video = r.stderr.split('audio devices:')[0]
        found = [(int(i), n.strip()) for i, n in re.findall(r'\] \[(\d+)\] (.+)', video)]
        cache = (time.time(), [c for c in found if not re.match(r'Capture screen', c[1]) and 'Desk View' not in c[1]])
    return cache[1]


def capture(index):
    """Starts ffmpeg in the best mode the camera accepts. Returns (process, first bytes) or (None, reason)."""
    why = 'the camera did not start'
    for n, mode in enumerate((['-video_size', '1920x1080', '-framerate', '30'], ['-video_size', '1920x1080', '-framerate', '60'],
                              ['-video_size', '1280x720', '-framerate', '30'], [])):
        p = subprocess.Popen([FFMPEG, '-hide_banner', '-loglevel', 'error', '-fflags', 'nobuffer', '-f', 'avfoundation', *mode,
                              '-pixel_format', 'nv12', '-i', f'{index}:none', '-an', '-r', '30',
                              '-vf', 'scale=in_color_matrix=bt709:out_color_matrix=bt601:out_range=pc,format=yuvj420p',
                              '-c:v', 'mjpeg', '-q:v', '2', '-flush_packets', '1', '-f', 'mpjpeg', 'pipe:1'],
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        # The first try waits longer, because macOS may be asking for camera permission.
        if select.select([p.stdout], [], [], 40 if n == 0 else 12)[0]:
            data = os.read(p.stdout.fileno(), 1 << 20)
            if data:
                return p, data
        p.kill()
        why = p.communicate()[1].decode(errors='replace').strip()[-400:] or why
    return None, why


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, code, body, kind):
        body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if self.headers.get('Host') not in (f'localhost:{PORT}', f'127.0.0.1:{PORT}'):
            return self.reply(403, 'Not allowed', 'text/plain')
        if url.path not in ('/cameras', '/camera'):
            return super().do_GET()
        # Only the recorder page itself may see or start cameras, not other websites open in the browser.
        if self.headers.get('Sec-Fetch-Site') != 'same-origin':
            return self.reply(403, 'Not allowed', 'text/plain')
        try:
            found = cameras()
        except Exception as e:
            return self.reply(500, str(e), 'text/plain')
        if url.path == '/cameras':
            return self.reply(200, json.dumps([n for _, n in found]), 'application/json')
        name = parse_qs(url.query).get('name', [''])[0]
        index = next((i for i, n in found if n == name), None)
        if index is None:
            return self.reply(404, 'macOS no longer offers this camera', 'text/plain')
        p, data = capture(index)
        if not p:
            return self.reply(503, data, 'text/plain')
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'application/octet-stream')
            self.end_headers()
            self.close_connection = True
            while data:
                self.wfile.write(data)
                if not select.select([p.stdout], [], [], 10)[0]:
                    break  # the phone went away without saying so
                data = os.read(p.stdout.fileno(), 1 << 20)
        except OSError:
            pass  # the page closed the camera
        finally:
            p.kill()
            p.communicate()


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', PORT), partial(Handler, directory=os.path.join(HERE, 'app'))).serve_forever()
