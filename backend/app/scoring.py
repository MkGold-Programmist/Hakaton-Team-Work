"""Server-side scoring for every module and the Cyber IQ metric.

Mirrored in frontend/src/lib/scoring.ts for offline mode. When online, the server result is
authoritative and is what goes into the leaderboard.
"""
from __future__ import annotations

import re
from typing import Any

from .content import by_id

MODULES = ("simulation", "incident", "academy", "blitz", "call")
IQ_WEIGHTS = {"simulation": 0.30, "incident": 0.20, "academy": 0.25, "blitz": 0.10, "call": 0.15}
IQ_LEVELS = [(80, "expert"), (60, "guardian"), (40, "defender"), (20, "careful"), (0, "novice")]
NICK_RE = re.compile(r"^[\w .\-]{2,24}$")


class ScoringError(ValueError):
    pass


def validate_nickname(raw: str) -> str:
    nick = " ".join((raw or "").split())
    if not NICK_RE.match(nick):
        raise ScoringError("Nickname must be 2-24 letters, digits, spaces, '.', '_' or '-'")
    return nick


def score_simulation(scenario: dict[str, Any], answers: list[str]) -> dict[str, Any]:
    steps = scenario["steps"]
    if len(answers) != len(steps):
        raise ScoringError(f"Expected {len(steps)} answers, got {len(answers)}")
    per_step = []
    for step, answer in zip(steps, answers, strict=True):
        option = by_id(step["options"], answer)
        if option is None:
            raise ScoringError(f"Unknown option '{answer}'")
        per_step.append(int(option["points"]))
    return {"score": round(sum(per_step) / len(per_step)), "per_step": per_step}


def score_incident(incident: dict[str, Any], actions: list[str], cfg: dict[str, int]) -> dict[str, Any]:
    by_action = {a["id"]: a for a in incident["actions"]}
    unknown = [a for a in actions if a not in by_action]
    if unknown:
        raise ScoringError(f"Unknown actions: {unknown}")

    ordered: list[str] = []
    for a in actions:  # repeated clicks count once, first position wins
        if a not in ordered:
            ordered.append(a)

    earned = 0
    timeline = []
    for position, action_id in enumerate(ordered, start=1):
        action = by_action[action_id]
        kind = action["kind"]
        if kind == "critical":
            on_time = position <= action["deadline"]
            pts = cfg["critical"] if on_time else cfg["critical_late"]
        elif kind == "useful":
            on_time, pts = True, cfg["useful"]
        else:
            on_time, pts = False, cfg["harmful"]
        earned += pts
        timeline.append({"id": action_id, "kind": kind, "points": pts, "on_time": on_time})

    max_points = sum(cfg["critical"] if a["kind"] == "critical" else cfg["useful"]
                     for a in incident["actions"] if a["kind"] != "harmful")
    missed = [a["id"] for a in incident["actions"] if a["kind"] == "critical" and a["id"] not in ordered]
    score = max(0, min(100, round(100 * earned / max_points))) if max_points else 0
    return {"score": score, "timeline": timeline, "missed_critical": missed}


def score_quiz(lesson: dict[str, Any], answers: list[int]) -> dict[str, Any]:
    quiz = lesson["quiz"]
    if len(answers) != len(quiz):
        raise ScoringError(f"Expected {len(quiz)} answers, got {len(answers)}")
    correct = [int(a == q["answer"]) for q, a in zip(quiz, answers, strict=True)]
    return {"score": round(100 * sum(correct) / len(quiz)), "correct": correct}


def score_blitz(items: list[dict[str, Any]], answers: list[dict[str, Any]]) -> dict[str, Any]:
    if not answers:
        raise ScoringError("No answers")
    seen: set[str] = set()
    right = 0
    for ans in answers:
        item = by_id(items, str(ans.get("id")))
        if item is None or item["id"] in seen:
            raise ScoringError(f"Unknown or repeated item '{ans.get('id')}'")
        seen.add(item["id"])
        right += int(bool(ans.get("scam")) == item["scam"])
    return {"score": round(100 * right / len(answers)), "correct": right, "total": len(answers)}


def score_call(call: dict[str, Any], answers: list[str]) -> dict[str, Any]:
    """Walk the call tree with the chosen option ids.

    Score = the worst choice on the path: one fatal answer (giving a code, paying) costs everything,
    and hanging up early is a perfect 100. The last answer must end the call.
    """
    beats = {b["id"]: b for b in call["beats"]}
    beat_id: str | None = call["start"]
    path = []
    for answer in answers:
        if beat_id is None:
            raise ScoringError("The call already ended")
        option = by_id(beats[beat_id]["options"], answer)
        if option is None:
            raise ScoringError(f"Unknown option '{answer}' at beat '{beat_id}'")
        path.append({"beat": beat_id, "option": answer, "points": int(option["points"])})
        beat_id = option["next"]
    if not path:
        raise ScoringError("No answers")
    if beat_id is not None:
        raise ScoringError("The call has not ended yet")
    fatal = next((p["beat"] for p in path if p["points"] == 0), None)
    return {"score": min(p["points"] for p in path), "path": path, "point_of_no_return": fatal}


def cyber_iq(best: dict[str, dict[str, int]], content: dict[str, Any]) -> dict[str, Any]:
    """Cyber IQ 0..100 = weighted average of best scores; unfinished items count as 0."""
    totals = {
        "simulation": [s["id"] for s in content["scenarios"]["scenarios"]],
        "incident": [i["id"] for i in content["incidents"]["incidents"]],
        "academy": [lesson["id"] for lesson in content["lessons"]["lessons"]],
        "blitz": ["blitz"],
        "call": [c["id"] for c in content["calls"]["calls"]],
    }
    parts: dict[str, int] = {}
    for module, ids in totals.items():
        got = best.get(module, {})
        parts[module] = round(sum(got.get(i, 0) for i in ids) / len(ids)) if ids else 0
    value = round(sum(parts[m] * w for m, w in IQ_WEIGHTS.items()))
    level = next(name for threshold, name in IQ_LEVELS if value >= threshold)
    return {"value": value, "level": level, "parts": parts}
