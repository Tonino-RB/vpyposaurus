#!/usr/bin/env bash
# Creates the venv on first run (if missing), installs deps, and starts the server.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

if [ ! -d "venv" ]; then
  echo "Creating virtual environment..."
  python3 -m venv venv
fi

source venv/bin/activate
pip install --upgrade pip -q
pip install -r requirements.txt -q

echo "Starting vpype Studio on http://127.0.0.1:8000"
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
