import random

import pytest

from app.analyzer import llm
from app.challenge import RoomError, RoomManager
from app.config import Settings
from app.db import Database


class FakeClock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


@pytest.fixture
def room(content):
    clock = FakeClock()
    mgr = RoomManager(content["challenge"]["items"], duration=15, questions=3, clock=clock, rng=random.Random(1))
    r = mgr.create()
    return mgr, r, clock


def test_room_full_game(room):
    mgr, r, clock = room
    host = r.join("Host", r.host_key)
    guest = r.join("Guest")
    assert r.is_host(host.id) and not r.is_host(guest.id)
    with pytest.raises(RoomError, match="host_only"):
        r.next_question(guest.id)

    for _ in range(3):
        q = r.next_question(host.id)
        assert q["type"] == "question"
        truth = r.items[r.index]["scam"]
        clock.t += 0  # host answers instantly
        assert r.answer(host.id, truth) >= 1000 - 1
        clock.t += 7.5
        assert r.answer(guest.id, not truth) == 0
        with pytest.raises(RoomError, match="already_answered"):
            r.answer(guest.id, truth)
        assert r.everyone_answered()
        rev = r.reveal()
        assert rev["leaderboard"][0]["name"] == "Host"
    assert r.next_question(host.id)["type"] == "finished"


def test_room_rules(room):
    mgr, r, clock = room
    host = r.join("Host", r.host_key)
    with pytest.raises(RoomError, match="name_taken"):
        r.join("host")
    with pytest.raises(RoomError, match="no_question"):
        r.answer(host.id, True)
    r.next_question(host.id)
    clock.t += 16
    with pytest.raises(RoomError, match="too_late"):
        r.answer(host.id, True)
    # host leaves -> next player promoted
    p2 = r.join("Second")
    r.leave(host.id)
    assert r.is_host(p2.id)
    r.leave(p2.id)
    mgr.drop_if_empty(r.code)
    with pytest.raises(RoomError, match="room_not_found"):
        mgr.get(r.code)


def test_streak_bonus(room):
    _, r, clock = room
    host = r.join("Host", r.host_key)
    pts = []
    for _ in range(3):
        r.next_question(host.id)
        pts.append(r.answer(host.id, r.items[r.index]["scam"]))
        r.reveal()
    assert pts == [1000, 1050, 1100]


def test_database_roundtrip():
    db = Database("sqlite:///:memory:")
    db.init()
    pid = db.get_or_create_player("Парвиз")
    assert db.get_or_create_player("Парвиз") == pid
    db.add_result(pid, "simulation", "bank_sms", 40)
    db.add_result(pid, "simulation", "bank_sms", 100)
    db.add_result(pid, "academy", "phishing_basics", 67)
    assert db.best_scores(pid) == {"simulation": {"bank_sms": 100}, "academy": {"phishing_basics": 67}}
    assert db.all_best_scores()["Парвиз"]["simulation"]["bank_sms"] == 100
    assert db.find_player("nobody") is None

    db.record_scan("dangerous", 90, ["credentials", "url"], "ru")
    db.record_scan("safe", 0, [], "tg")
    stats = db.intel_stats()
    assert stats["total"] == 2
    assert stats["verdicts"]["dangerous"] == 1
    assert {"category": "url", "count": 1} in stats["categories"]


def test_database_file(tmp_path):
    db = Database(f"sqlite:///{tmp_path / 'x.db'}")
    db.init()
    db.init()  # idempotent
    assert db.get_or_create_player("A1") == 1


def test_unsupported_db_url():
    with pytest.raises(ValueError):
        Database("mysql://x")


def test_llm_helpers():
    assert llm.mask_sensitive("карта 4276 1234 5678 9012, код 4821") == "карта ###################, код ####"
    assert llm._extract_json('Sure: {"summary": "Scam", "advice": ["a", "b", "c", "d"]}') == {"summary": "Scam", "advice": ["a", "b", "c"]}
    assert llm._extract_json("no json") is None
    assert llm.explain("x", "ru", "safe", [], Settings(llm_provider="", llm_api_key="")) is None


def test_schemas():
    from pydantic import ValidationError

    from app.schemas import ScanRequest, SimulationSubmit

    assert ScanRequest(text="hi").lang == "ru"
    with pytest.raises(ValidationError):
        ScanRequest(text="hi", lang="de")
    with pytest.raises(ValidationError):
        SimulationSubmit(nickname="<b>", scenario_id="bank_sms", answers=["a"])
    assert SimulationSubmit(nickname=" Team  TJ ", scenario_id="x", answers=["a"]).nickname == "Team TJ"
