"""Vercel entrypoint for the backend.

The Vercel project for the API must use the repository root as its Root Directory, so the
function bundle contains both backend/app (the code) and shared/ (rules, scenarios, lessons).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.main import app  # noqa: E402,F401  Vercel serves this ASGI app
