"""Live rooms over HTTP: the whole game through the API with a controllable clock (no WebSocket, no sleeps)."""
import importlib

import pytest

pytest.importorskip("fastapi")
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture()
def game(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'live.db'}")
    import app.config
    import app.main
    importlib.reload(app.config)
    main = importlib.reload(app.main)
    client = TestClient(main.app)
    client.get("/api/health")  # initialise state
    clock = {"t": 1_000_000}
    main.state.live.clock = lambda: clock["t"]
    return main, client, clock


def truth(main, view):
    item = next(i for i in main.state.content["challenge"]["items"] if i["text"] == view["question"])
    return item["scam"]


def test_full_game(game):
    main, c, clock = game
    room = c.post("/api/live").json()
    code = room["code"]
    host = c.post(f"/api/live/{code}/join", json={"name": "Ведущий", "host_key": room["host_key"]}).json()
    guest = c.post(f"/api/live/{code.lower()}/join", json={"name": "Гость"}).json()
    assert host["is_host"] and not guest["is_host"]
    lobby = c.get(f"/api/live/{code}", params={"player": guest["player_id"]}).json()
    assert lobby["state"] == "lobby" and [p["name"] for p in lobby["players"]] == ["Ведущий", "Гость"]

    assert c.post(f"/api/live/{code}/next", json={"player_id": guest["player_id"]}).status_code == 403
    q = c.post(f"/api/live/{code}/next", json={"player_id": host["player_id"]}).json()
    assert q["state"] == "question" and q["index"] == 0 and q["remaining_ms"] == q["duration"] * 1000

    right = truth(main, q)
    clock["t"] += 1000
    pts = c.post(f"/api/live/{code}/answer", json={"player_id": guest["player_id"], "scam": right}).json()["points"]
    assert 900 < pts <= 1000
    assert c.post(f"/api/live/{code}/answer", json={"player_id": guest["player_id"], "scam": right}).status_code == 409
    mid = c.get(f"/api/live/{code}", params={"player": guest["player_id"]}).json()
    assert mid["state"] == "question" and mid["answered"] == 1 and mid["you"]["answered"]

    # host answers wrong -> everyone answered -> the next read reveals
    c.post(f"/api/live/{code}/answer", json={"player_id": host["player_id"], "scam": not right})
    rev = c.get(f"/api/live/{code}").json()
    assert rev["state"] == "reveal" and rev["reveal"]["scam"] == right
    assert rev["players"][0]["name"] == "Гость" and rev["players"][1]["score"] == 0

    # question 2: nobody answers, time runs out -> reveal by the timer alone
    c.post(f"/api/live/{code}/next", json={"player_id": host["player_id"]})
    clock["t"] += 16_000
    assert c.get(f"/api/live/{code}").json()["state"] == "reveal"
    late = c.post(f"/api/live/{code}/answer", json={"player_id": guest["player_id"], "scam": True})
    assert late.status_code == 409

    # host clicks through to the end
    for _ in range(20):
        s = c.post(f"/api/live/{code}/next", json={"player_id": host["player_id"]}).json()
        if s["state"] == "finished":
            break
    assert s["state"] == "finished" and s["players"][0]["name"] == "Гость"
    assert c.get("/api/live/ZZZZ").status_code == 404
