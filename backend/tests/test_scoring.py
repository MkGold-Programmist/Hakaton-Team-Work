import pytest

from app import scoring
from app.content import by_id, validate


def test_content_is_valid(content):
    assert validate(content) == []


def test_simulation_scoring(content):
    sc = by_id(content["scenarios"]["scenarios"], "security_call")
    assert scoring.score_simulation(sc, ["b", "a"])["score"] == 100
    assert scoring.score_simulation(sc, ["c", "c"]) == {"score": 40, "per_step": [40, 40]}
    with pytest.raises(scoring.ScoringError):
        scoring.score_simulation(sc, ["b"])
    with pytest.raises(scoring.ScoringError):
        scoring.score_simulation(sc, ["b", "zzz"])


def test_incident_perfect_run(content):
    inc = content["incidents"]
    card = by_id(inc["incidents"], "card_leak")
    r = scoring.score_incident(card, ["block_card", "call_bank", "check_tx", "change_pass",
                                      "report_police", "reissue_card", "warn_family"], inc["scoring"])
    assert r["score"] == 100 and r["missed_critical"] == []


def test_incident_late_and_harmful(content):
    inc = content["incidents"]
    card = by_id(inc["incidents"], "card_leak")
    late = scoring.score_incident(card, ["report_police", "block_card"], inc["scoring"])
    assert late["timeline"][1] == {"id": "block_card", "kind": "critical", "points": 7, "on_time": False}
    bad = scoring.score_incident(card, ["hack_back", "pay_recovery"], inc["scoring"])
    assert bad["score"] == 0 and len(bad["missed_critical"]) == 4


def test_incident_duplicates_ignored_and_unknown_rejected(content):
    inc = content["incidents"]
    tg = by_id(inc["incidents"], "telegram_hijack")
    r = scoring.score_incident(tg, ["terminate_sessions", "terminate_sessions"], inc["scoring"])
    assert len(r["timeline"]) == 1
    with pytest.raises(scoring.ScoringError):
        scoring.score_incident(tg, ["format_disk"], inc["scoring"])


def test_quiz_and_blitz(content):
    lesson = content["lessons"]["lessons"][0]
    answers = [q["answer"] for q in lesson["quiz"]]
    assert scoring.score_quiz(lesson, answers)["score"] == 100
    items = content["challenge"]["items"]
    r = scoring.score_blitz(items, [{"id": i["id"], "scam": i["scam"]} for i in items[:4]])
    assert r == {"score": 100, "correct": 4, "total": 4}
    with pytest.raises(scoring.ScoringError):
        scoring.score_blitz(items, [{"id": "c1", "scam": True}, {"id": "c1", "scam": True}])


def test_cyber_iq(content):
    assert scoring.cyber_iq({}, content) == {"value": 0, "level": "novice",
                                             "parts": {"simulation": 0, "incident": 0, "academy": 0, "blitz": 0, "call": 0}}
    full = {
        "simulation": {s["id"]: 100 for s in content["scenarios"]["scenarios"]},
        "incident": {i["id"]: 100 for i in content["incidents"]["incidents"]},
        "academy": {lesson["id"]: 100 for lesson in content["lessons"]["lessons"]},
        "blitz": {"blitz": 100},
        "call": {c["id"]: 100 for c in content["calls"]["calls"]},
    }
    assert scoring.cyber_iq(full, content)["value"] == 100
    assert scoring.cyber_iq(full, content)["level"] == "expert"


@pytest.mark.parametrize("nick,ok", [("Парвиз", True), ("Team_TJ-1", True), ("a", False), ("<script>", False), ("x" * 30, False)])
def test_nickname(nick, ok):
    if ok:
        assert scoring.validate_nickname(f"  {nick} ") == nick
    else:
        with pytest.raises(scoring.ScoringError):
            scoring.validate_nickname(nick)
