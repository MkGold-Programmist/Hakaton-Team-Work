"""«Incoming call» trainer: content validation and server-side scoring."""
import copy

import pytest

from app import scoring
from app.content import validate


def _call(content, cid="bank_security"):
    return next(c for c in content["calls"]["calls"] if c["id"] == cid)


def test_calls_content_is_valid(content):
    assert content["calls"]["calls"], "at least one call script"
    assert validate(content) == []


def test_hang_up_at_once_is_perfect(content):
    r = scoring.score_call(_call(content), ["hangup"])
    assert r["score"] == 100 and r["point_of_no_return"] is None
    assert r["path"] == [{"beat": "b1", "option": "hangup", "points": 100}]


def test_score_is_the_worst_choice_on_the_path(content):
    r = scoring.score_call(_call(content), ["verify", "app", "hangup"])
    assert r["score"] == 70
    assert [p["beat"] for p in r["path"]] == ["b1", "b2", "b3"]


def test_one_fatal_answer_costs_everything(content):
    r = scoring.score_call(_call(content), ["panic", "code", "hangup"])
    assert r["score"] == 0 and r["point_of_no_return"] == "b2"


@pytest.mark.parametrize("answers,msg", [
    (["verify"], "not ended"),            # stopped mid-call
    (["hangup", "hangup"], "already ended"),  # answer after the call ended
    (["nope"], "Unknown option"),
    ([], "No answers"),
])
def test_invalid_paths_are_rejected(content, answers, msg):
    with pytest.raises(scoring.ScoringError, match=msg):
        scoring.score_call(_call(content), answers)


def test_validation_catches_broken_calls(content):
    broken = copy.deepcopy(content)
    call = broken["calls"]["calls"][0]
    call["beats"][0]["options"] = [o for o in call["beats"][0]["options"] if o["id"] != "hangup"]
    call["beats"][1]["options"][1]["next"] = "missing"
    call["beats"][2]["options"][1]["next"] = "b1"  # loop back to the start
    errors = "\n".join(validate(broken))
    assert "needs a 'hangup' option" in errors
    assert "unknown next beat 'missing'" in errors
    assert "loop" in errors


def test_rate_limiter():
    from app.ratelimit import RateLimiter

    now = [0.0]
    lim = RateLimiter(2, window=60, clock=lambda: now[0])
    assert lim.check("a") == 0 and lim.check("a") == 0
    assert lim.check("a") == 60          # third hit within a minute waits
    assert lim.check("b") == 0           # other clients are not affected
    now[0] = 61
    assert lim.check("a") == 0           # window passed
    assert RateLimiter(0).check("x") == 0  # 0 disables the limit
