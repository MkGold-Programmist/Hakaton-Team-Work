"""Accounts (nickname + PIN), code duels between two players, and AI quiz generation with its fallback."""
import importlib

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402

from app import accounts, duels  # noqa: E402
from app.analyzer import llm  # noqa: E402
from app.config import Settings  # noqa: E402


@pytest.fixture()
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'g.db'}")
    import app.config
    import app.main
    importlib.reload(app.config)
    main = importlib.reload(app.main)
    main.settings = Settings(llm_provider="", llm_api_key="")
    return main, TestClient(main.app)


def test_pin_hashing():
    h, salt = accounts.hash_pin("1234")
    assert accounts.check_pin("1234", h, salt) and not accounts.check_pin("4321", h, salt)
    assert "1234" not in h
    with pytest.raises(accounts.AuthError):
        accounts.validate_pin("12")


def test_register_login_me_logout(api):
    _, c = api
    r = c.post("/api/auth/register", json={"nickname": "Страж", "pin": "2468"})
    assert r.status_code == 200
    token = r.json()["token"]
    assert c.post("/api/auth/register", json={"nickname": "Страж", "pin": "9999"}).status_code == 409
    assert c.post("/api/auth/login", json={"nickname": "Страж", "pin": "0000"}).status_code == 401
    assert c.post("/api/auth/login", json={"nickname": "Никто", "pin": "0000"}).status_code == 401
    me = c.get("/api/auth/me", headers={"authorization": f"Bearer {token}"})
    assert me.json()["nickname"] == "Страж"
    c.post("/api/auth/logout", headers={"authorization": f"Bearer {token}"})
    assert c.get("/api/auth/me", headers={"authorization": f"Bearer {token}"}).status_code == 401
    assert c.get("/api/auth/me").status_code == 401


def _answers(view, right=True, ms=1000):
    items = {i["id"]: i for i in view["items"]}
    import app.main as main
    truth = {i["id"]: i["scam"] for i in main.state.content["challenge"]["items"]}
    return [{"id": i, "scam": truth[i] if right else not truth[i], "ms": ms} for i in items]


def test_duel_between_two_players(api):
    _, c = api
    a = {"authorization": "Bearer " + c.post("/api/auth/register", json={"nickname": "Anor", "pin": "1111"}).json()["token"]}
    b = {"authorization": "Bearer " + c.post("/api/auth/register", json={"nickname": "Bodom", "pin": "2222"}).json()["token"]}
    assert c.post("/api/duels").status_code == 401
    duel = c.post("/api/duels", headers=a).json()
    code = duel["code"]
    assert len(duel["items"]) == duels.QUESTIONS and all(i["scam"] is None for i in duel["items"])  # answers hidden

    after_a = c.post(f"/api/duels/{code}/submit", headers=a, json={"answers": _answers(duel, right=True, ms=0)}).json()
    assert after_a["you_played"] and after_a["results"][0]["score"] == duels.QUESTIONS * 150
    assert all(i["scam"] is not None for i in after_a["items"])  # revealed after playing
    assert c.post(f"/api/duels/{code}/submit", headers=a, json={"answers": _answers(duel)}).status_code == 409

    friend_view = c.get(f"/api/duels/{code.lower()}", headers=b).json()
    assert not friend_view["you_played"] and friend_view["items"][0]["scam"] is None
    final = c.post(f"/api/duels/{code}/submit", headers=b, json={"answers": _answers(duel, right=False)}).json()
    assert [r["nickname"] for r in final["results"]] == ["Anor", "Bodom"]
    assert final["results"][1]["score"] == 0 and final["results"][1]["you"]
    assert [d["code"] for d in c.get("/api/duels/mine", headers=b).json()] == [code]

    wrong_order = list(reversed(_answers(duel)))
    c3 = {"authorization": "Bearer " + c.post("/api/auth/register", json={"nickname": "Chinor", "pin": "3333"}).json()["token"]}
    assert c.post(f"/api/duels/{code}/submit", headers=c3, json={"answers": wrong_order}).status_code == 422
    assert c.get("/api/duels/NOPE00").status_code == 404


def test_quiz_generation_llm_and_fallback(api, monkeypatch):
    main, c = api
    bank = c.post("/api/quiz/generate", json={"topic": "звонки", "count": 4}).json()
    assert bank["source"] == "bank" and len(bank["quiz"]) == 4
    main.settings = Settings(llm_provider="gemini", llm_api_key="k")
    good = ('{"title": "Звонки", "quiz": [' + ",".join(
        '{"q": "Q%d", "options": ["a", "b", "c"], "answer": 1, "explain": "e"}' % i for i in range(3)) + "]}")
    monkeypatch.setattr(llm, "_post", lambda *a, **k: {"candidates": [{"content": {"parts": [{"text": good}]}}]})
    ai = c.post("/api/quiz/generate", json={"topic": "звонки", "count": 3}).json()
    assert ai["source"] == "llm" and ai["quiz"][0]["answer"] == 1
    broken = '{"quiz": [{"q": "x", "options": ["a"], "answer": 5}]}'
    monkeypatch.setattr(llm, "_post", lambda *a, **k: {"candidates": [{"content": {"parts": [{"text": broken}]}}]})
    assert c.post("/api/quiz/generate", json={"count": 3}).json()["source"] == "bank"


def test_gzip(api):
    _, c = api
    r = c.get("/openapi.json", headers={"accept-encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"
