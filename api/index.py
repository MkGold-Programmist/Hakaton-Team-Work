"""Точка входа API на Vercel: отдаёт FastAPI-приложение из backend/app."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.main import app  # noqa: E402,F401  Vercel serves this ASGI app
