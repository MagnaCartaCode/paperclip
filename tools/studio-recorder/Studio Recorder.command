#!/bin/zsh -l
# Opens Studio Recorder in Chrome. It is served only to this Mac (127.0.0.1) and nothing is uploaded.
cd "$(dirname "$0")" || exit 1
PORT=47811
URL="http://localhost:$PORT/"
running() { curl -s --noproxy localhost,127.0.0.1 --max-time 2 "http://127.0.0.1:$PORT/" | grep -q "<title>Studio Recorder</title>"; }
# The first version used a plain web server, which cannot pass on an iPhone.
pkill -f "http.server $PORT --bind 127.0.0.1" && sleep 1
if ! running; then
  nohup python3 server.py >/dev/null 2>&1 &!
  for i in 1 2 3 4 5 6 7 8 9 10; do running && break; sleep 0.5; done
fi
running || { echo "Studio Recorder could not start. Send Claude a photo of this window."; python3 --version; lsof -nP -iTCP:$PORT -sTCP:LISTEN; exit 1; }
open -a "Google Chrome" "$URL"
echo "Studio Recorder is open in Chrome. You can close this window."
