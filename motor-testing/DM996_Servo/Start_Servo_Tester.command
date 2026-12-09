#!/bin/zsh
# Double-click to open the servo test page. Close this window (or Ctrl+C) to quit.
cd "$(dirname "$0")/tester" || exit 1
PY="$(cd ../../.. && pwd)/.work/motor-test-tools/bin/python"
[ -x "$PY" ] || PY="python3"   # any Python with pyserial works: pip install pyserial
(sleep 1.5 && open "http://localhost:8766") &
exec "$PY" server.py "$@"
