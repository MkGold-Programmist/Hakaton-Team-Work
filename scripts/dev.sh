#!/usr/bin/env bash
# Starts backend (:8000) and frontend (:5173) together. Ctrl+C stops both.
# First run installs everything: Python venv in backend/.venv and npm packages in frontend/node_modules.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

PY="${PYTHON:-python3}"
command -v "$PY" >/dev/null || PY=python
command -v "$PY" >/dev/null || { echo "Нужен Python 3.11+ (https://www.python.org/downloads/)"; exit 1; }
command -v npm >/dev/null || { echo "Нужен Node.js 20+ (https://nodejs.org)"; exit 1; }

cd "$ROOT/backend"
if [ ! -d .venv ]; then
  echo "▶ Создаю виртуальное окружение Python…"
  "$PY" -m venv .venv
  .venv/bin/pip install -q -r requirements-dev.txt
fi

cd "$ROOT/frontend"
if [ ! -d node_modules ]; then
  echo "▶ Устанавливаю npm-пакеты…"
  npm install --silent
fi

cleanup() { kill 0 2>/dev/null || true; }
trap cleanup EXIT INT TERM

echo "▶ Backend:  http://localhost:8000/docs"
(cd "$ROOT/backend" && .venv/bin/uvicorn app.main:app --reload --port 8000) &
echo "▶ Frontend: http://localhost:5173"
(cd "$ROOT/frontend" && npx vite --port 5173) &
wait
