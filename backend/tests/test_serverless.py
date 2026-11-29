"""The app must work where lifespan events are not run and only /tmp is writable (Vercel)."""
import importlib

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402


def test_default_db_on_vercel_is_tmp(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("VERCEL", "1")
    import app.config

    assert importlib.reload(app.config).Settings().database_url == "sqlite:////tmp/cyberguard.db"


def test_first_request_initialises_without_lifespan(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'cold.db'}")
    import app.config
    import app.main

    importlib.reload(app.config)
    main = importlib.reload(app.main)
    client = TestClient(main.app)  # no "with": lifespan never runs
    assert client.get("/api/health").json()["status"] == "ok"
    r = client.post("/api/scan", json={"text": "Срочно подтвердите данные карты http://bank.xyz", "lang": "ru"})
    assert r.json()["verdict"] in {"suspicious", "dangerous"}
