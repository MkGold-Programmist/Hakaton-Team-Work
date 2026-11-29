"""End-to-end API tests (need fastapi + httpx from requirements.txt)."""
import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")

from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="module")
def client(tmp_path_factory, monkeypatch_module):
    db = tmp_path_factory.mktemp("db") / "api.db"
    monkeypatch_module.setenv("DATABASE_URL", f"sqlite:///{db}")
    import importlib

    import app.config
    import app.main

    importlib.reload(app.config)
    importlib.reload(app.main)
    with TestClient(app.main.app) as c:
        yield c


@pytest.fixture(scope="module")
def monkeypatch_module():
    mp = pytest.MonkeyPatch()
    yield mp
    mp.undo()


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["engines"]["rules"] is True


def test_scan_and_intel(client):
    r = client.post("/api/scan", json={"text": "Срочно! Карта заблокирована, назовите CVV http://bank.tj.secure-login.xyz"})
    assert r.json()["verdict"] == "dangerous"
    assert client.get("/api/intel/stats").json()["total"] >= 1
    assert client.post("/api/scan", json={"text": ""}).status_code == 422


def test_progress_flow(client):
    r = client.post("/api/simulation/submit", json={"nickname": "Tester", "scenario_id": "bank_sms", "answers": ["c"]})
    assert r.status_code == 200 and r.json()["score"] == 100
    bad_option = {"nickname": "Tester", "scenario_id": "bank_sms", "answers": ["x"]}
    assert client.post("/api/simulation/submit", json=bad_option).status_code == 422
    unknown = {"nickname": "Tester", "scenario_id": "nope", "answers": ["a"]}
    assert client.post("/api/simulation/submit", json=unknown).status_code == 404
    board = client.get("/api/leaderboard").json()
    assert board[0]["nickname"] == "Tester"


def test_live_room(client):
    room = client.post("/api/challenge/rooms").json()
    with client.websocket_connect(f"/ws/challenge/{room['code']}") as ws:
        ws.send_json({"type": "join", "name": "Host", "host_key": room["host_key"]})
        joined = ws.receive_json()
        assert joined["type"] == "joined" and joined["is_host"] is True
        assert ws.receive_json()["type"] == "lobby"
        ws.send_json({"type": "next"})
        msg = ws.receive_json()
        assert msg["type"] == "question"


def test_call_submit(client):
    r = client.post("/api/call/submit", json={"nickname": "Caller", "call_id": "sim_operator", "answers": ["doubt", "salon"]})
    body = r.json()
    assert r.status_code == 200 and body["score"] == 90 and body["path"][1]["option"] == "salon"
    assert body["progress"]["cyber_iq"]["parts"]["call"] > 0
    unfinished = {"nickname": "Caller", "call_id": "sim_operator", "answers": ["doubt"]}
    assert client.post("/api/call/submit", json=unfinished).status_code == 422
    unknown = {"nickname": "Caller", "call_id": "nope", "answers": ["hangup"]}
    assert client.post("/api/call/submit", json=unknown).status_code == 404


def test_docs_and_root(client):
    spec = client.get("/openapi.json").json()
    assert "/api/call/submit" in spec["paths"]
    assert {t["name"] for t in spec["tags"]} >= {"Обнаружение", "Обучение"}
    r = client.get("/", follow_redirects=False)
    assert r.status_code in (302, 307) and r.headers["location"] == "/docs"


def test_scan_rate_limit(client):
    import app.main as main

    saved = main.scan_limiter
    main.scan_limiter = main.RateLimiter(1)
    try:
        headers = {"x-forwarded-for": "203.0.113.7"}
        assert client.post("/api/scan", json={"text": "привет"}, headers=headers).status_code == 200
        r = client.post("/api/scan", json={"text": "привет"}, headers=headers)
        assert r.status_code == 429 and int(r.headers["retry-after"]) >= 1
        # A fake first X-Forwarded-For entry does not help: the proxy-added last entry counts.
        spoofed = {"x-forwarded-for": "1.2.3.4, 203.0.113.7"}
        assert client.post("/api/scan", json={"text": "привет"}, headers=spoofed).status_code == 429
    finally:
        main.scan_limiter = saved
