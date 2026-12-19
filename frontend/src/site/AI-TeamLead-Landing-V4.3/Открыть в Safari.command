#!/bin/bash
set -eu
cd "$(dirname "$0")/frontend/src/site"
exec python3 - <<'PY'
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from subprocess import Popen
from sys import platform
with ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler) as server:
    url = 'http://127.0.0.1:%d/' % server.server_port
    print('AI TeamLead V4.3:', url, flush=True)
    print('Для остановки нажмите Ctrl+C.', flush=True)
    if platform == 'darwin':
        Popen(['open', '-a', 'Safari', url])
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
PY
