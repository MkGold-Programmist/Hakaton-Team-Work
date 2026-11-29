"""Runtime settings, read from environment variables (see .env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

_DEFAULT_CONTENT = Path(__file__).resolve().parents[2] / "shared"


def _split(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./cyberguard.db"))
    content_dir: Path = field(default_factory=lambda: Path(os.getenv("CONTENT_DIR", str(_DEFAULT_CONTENT))))
    cors_origins: list[str] = field(default_factory=lambda: _split(os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:8080")))
    # Optional LLM explanations: "anthropic", "openai" or "" (disabled)
    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "").strip().lower())
    llm_api_key: str = field(default_factory=lambda: os.getenv("LLM_API_KEY", "").strip())
    llm_model: str = field(default_factory=lambda: os.getenv("LLM_MODEL", "").strip())
    llm_timeout: float = field(default_factory=lambda: float(os.getenv("LLM_TIMEOUT", "8")))
    max_text_length: int = 4000

    @property
    def llm_enabled(self) -> bool:
        return self.llm_provider in {"anthropic", "openai"} and bool(self.llm_api_key)


settings = Settings()
