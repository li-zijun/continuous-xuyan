#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/Library/Frameworks/Python.framework/Versions/3.13/bin:/Library/Frameworks/Python.framework/Versions/3.12/bin:/Library/Frameworks/Python.framework/Versions/3.11/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

VENV_DIR="${AR_VENV:-}"
if [ -z "$VENV_DIR" ]; then
  if [ -d ".venv" ] || [ -w "." ]; then
    VENV_DIR=".venv"
  else
    VENV_DIR="${AR_HOME:-$HOME/.continuous-yanxu}/.venv"
  fi
fi

if ! "$VENV_DIR/bin/python" -c 'import fastapi,uvicorn,psutil,yaml,websockets,wasmtime,httpx' >/dev/null 2>&1; then
  PY_BIN=""
  for cand in python3.13 python3.12 python3.11 python3; do
    if command -v "$cand" >/dev/null 2>&1 && "$cand" -c 'import sys; raise SystemExit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
      PY_BIN="$(command -v "$cand")"
      break
    fi
  done
  if [ -z "$PY_BIN" ]; then
    echo "Continuous 研序 requires Python 3.11 or higher." >&2
    exit 1
  fi
  mkdir -p "$(dirname "$VENV_DIR")"
  "$PY_BIN" -m venv "$VENV_DIR"
  "$VENV_DIR/bin/python" -m pip install --quiet -r requirements.txt
fi
exec "$VENV_DIR/bin/python" start.py "$@"
