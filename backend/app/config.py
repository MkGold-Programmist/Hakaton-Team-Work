"""Runtime settings, read from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

_DEFAULT_CONTENT = Path(__file__).resolve().parents[2] / "shared"


def _default_database_url() -> str:
    # Serverless hosts (Vercel, AWS Lambda) only allow writing to /tmp. SQLite there is temporary:
    # set DATABASE_URL to a PostgreSQL database (Neon, Supabase, Vercel Postgres) to keep data.
    if os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
        return "sqlite:////tmp/cyberguard.db"
    return "sqlite:///./cyberguard.db"


def _split(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL") or _default_database_url())
    content_dir: Path = field(default_factory=lambda: Path(os.getenv("CONTENT_DIR", str(_DEFAULT_CONTENT))))
    cors_origins: list[str] = field(default_factory=lambda: _split(os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:8080")))
    # Optional LLM: "gemini", "anthropic", "openai" or "" (disabled). GEMINI_API_KEY alone also enables Gemini.
    llm_provider: str = field(default_factory=lambda: (os.getenv("LLM_PROVIDER", "").strip().lower()
                                                       or ("gemini" if os.getenv("GEMINI_API_KEY", "").strip() else "")))
    llm_api_key: str = field(default_factory=lambda: (os.getenv("LLM_API_KEY", "").strip() or os.getenv("GEMINI_API_KEY", "").strip()))
    llm_model: str = field(default_factory=lambda: os.getenv("LLM_MODEL", "").strip())
    llm_timeout: float = field(default_factory=lambda: float(os.getenv("LLM_TIMEOUT", "12")))
    max_text_length: int = 4000
    # Requests per minute from one IP for the heavy endpoints (scan, room creation). 0 disables the limit.
    assistant_rate_limit: int = field(default_factory=lambda: int(os.getenv("ASSISTANT_RATE_LIMIT", "20")))
    scan_rate_limit: int = field(default_factory=lambda: int(os.getenv("SCAN_RATE_LIMIT", "30")))
    room_rate_limit: int = field(default_factory=lambda: int(os.getenv("ROOM_RATE_LIMIT", "10")))

    @property
    def llm_enabled(self) -> bool:
        return self.llm_provider in {"gemini", "anthropic", "openai"} and bool(self.llm_api_key)


settings = Settings()
