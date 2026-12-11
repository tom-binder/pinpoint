#!/usr/bin/env bash
# Regenerates the README images in docs/images/ from the demo (no extra dependencies: local Chrome + Node).
# Usage: scripts/screenshots.sh   (CHROME=/path/to/chrome to override)
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
TMP="$(mktemp -d)"
PORT=4499
trap 'kill $SRV 2>/dev/null || true; rm -rf "$TMP"' EXIT

cp demo/comments.json "$TMP/comments.json"
node bin/pinpoint.js serve --dir demo --port $PORT --store "$TMP/comments.json" --lang en >/dev/null &
SRV=$!
for _ in $(seq 1 50); do curl -s -o /dev/null "http://localhost:$PORT/" && break; sleep 0.1; done

shot() { # name url width height
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size="$3,$4" --virtual-time-budget=4000 --screenshot="$ROOT/docs/images/$1.png" "$2" >/dev/null 2>&1
  echo "docs/images/$1.png"
}
shot overlay   "http://localhost:$PORT/?shot=panel"    1440 860
shot composer  "http://localhost:$PORT/?shot=composer" 1440 860

# Terminal: a real CLI session against a copy of the store, rendered as HTML.
cp demo/comments.json "$TMP/cli.json"
run() { # shows the command and its real output; a refused command (exit ≠ 0) is part of the demo
  printf '<span class="p">$</span> %s\n' "$1"
  local cmd="${1/pinpoint/node $ROOT/bin/pinpoint.js}"
  case "$cmd" in *"|"*) cmd="${cmd/ |/ --store cli.json --lang en |}" ;; *) cmd="$cmd --store cli.json --lang en" ;; esac
  { (cd "$TMP" && eval "$cmd" 2>&1) || true; } | sed 's/&/\&amp;/g; s/</\&lt;/g; s#node [^ ]*/bin/pinpoint.js#pinpoint#g'
}
{
  run 'pinpoint list --out reviews/R1-comments.md'
  run 'pinpoint add "[AI-D] Card titles 17 px vs. 16 px in the panel – use one step" --route / --selector ".room h3"'
  run 'pinpoint reply 1 "Counts added to all filter chips" --status implemented'
  run 'pinpoint status 1 resolved'
  run 'pinpoint list | grep "^## "'
} > "$TMP/session.txt"
cat > "$TMP/terminal.html" <<EOF
<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#0f1412;font:15px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;color:#d7e0dc}
.win{margin:24px;border-radius:12px;background:#151c19;box-shadow:0 10px 40px rgba(0,0,0,.5);overflow:hidden}
.bar{height:34px;background:#1d2622;display:flex;align-items:center;gap:8px;padding:0 14px}
.bar i{width:12px;height:12px;border-radius:50%;background:#e5534b}.bar i:nth-child(2){background:#e0a33b}.bar i:nth-child(3){background:#57ab5a}
pre{margin:0;padding:18px 22px;white-space:pre-wrap}.p{color:#8cc084}
</style><div class="win"><div class="bar"><i></i><i></i><i></i></div><pre>$(cat "$TMP/session.txt")</pre></div>
EOF
shot cli "file://$TMP/terminal.html" 1200 450
