import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.config import Settings  # noqa: E402
from app.content import load_all  # noqa: E402

CONTENT_DIR = ROOT.parent / "shared"


@pytest.fixture(scope="session")
def content():
    return load_all(str(CONTENT_DIR))


@pytest.fixture(scope="session")
def cfg():
    return Settings(llm_provider="", llm_api_key="")


@pytest.fixture(scope="session")
def scanner(content, cfg):
    from app.analyzer import ThreatScanner

    return ThreatScanner(content, cfg)
