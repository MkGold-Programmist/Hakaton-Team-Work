"""Duels: everyone who opens the same code answers the same messages; the server scores the raw answers.

A correct answer is worth 100 points plus up to 50 for speed (answer time is reported by the client and
capped at the question time); a wrong or missing answer is worth 0.
"""
from __future__ import annotations

import random
import string
from typing import Any

from .content import by_id

QUESTIONS = 8
BASE, SPEED = 100, 50
ALPHABET = "".join(c for c in string.ascii_uppercase + string.digits if c not in "IO01")


class DuelError(ValueError):
    pass


def new_code(rng: random.Random | None = None) -> str:
    rng = rng or random.SystemRandom()
    return "".join(rng.choice(ALPHABET) for _ in range(6))


def pick_items(items: list[dict[str, Any]], rng: random.Random | None = None) -> list[str]:
    rng = rng or random.SystemRandom()
    return [i["id"] for i in rng.sample(items, min(QUESTIONS, len(items)))]


def score(items: list[dict[str, Any]], duel_ids: list[str], answers: list[dict[str, Any]], seconds: int) -> dict[str, Any]:
    if [a.get("id") for a in answers] != duel_ids:
        raise DuelError("Answers must cover the duel's messages in order")
    total = correct = 0
    detail = []
    for ans in answers:
        item = by_id(items, ans["id"])
        if item is None:
            raise DuelError(f"Unknown item {ans['id']}")
        ms = max(0, min(int(ans.get("ms", seconds * 1000)), seconds * 1000))
        said = ans.get("scam")
        right = said is not None and bool(said) == item["scam"]
        pts = BASE + round(SPEED * (1 - ms / (seconds * 1000))) if right else 0
        total += pts
        correct += int(right)
        detail.append({"id": item["id"], "scam": said, "right": right, "points": pts})
    return {"score": total, "correct": correct, "total": len(duel_ids), "detail": detail}
