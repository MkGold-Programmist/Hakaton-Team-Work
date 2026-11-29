"""Loads and validates the shared JSON content (rules, scenarios, lessons, incidents, challenge, calls)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from .config import settings

LANGS = ("ru", "tg", "en")
FILES = ("rules", "scenarios", "lessons", "incidents", "challenge", "calls")


class ContentError(ValueError):
    pass


def _load(directory: Path, name: str) -> dict[str, Any]:
    path = directory / f"{name}.json"
    try:
        with path.open(encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError as exc:
        raise ContentError(f"Content file not found: {path}") from exc


@lru_cache(maxsize=4)
def load_all(directory: str | None = None) -> dict[str, dict[str, Any]]:
    base = Path(directory) if directory else settings.content_dir
    data = {name: _load(base, name) for name in FILES}
    errors = validate(data)
    if errors:
        raise ContentError("Invalid content:\n  " + "\n  ".join(errors))
    return data


def _check_i18n(obj: Any, where: str, errors: list[str]) -> None:
    if not isinstance(obj, dict):
        errors.append(f"{where}: expected a {{ru,tg,en}} object")
        return
    for lang in LANGS:
        if not isinstance(obj.get(lang), str) or not obj[lang].strip():
            errors.append(f"{where}: missing '{lang}' text")


def validate(data: dict[str, dict[str, Any]]) -> list[str]:
    """Return a list of human-readable problems. Empty list means the content is valid."""
    errors: list[str] = []

    rules = data["rules"]
    seen: set[str] = set()
    for rule in rules.get("rules", []):
        rid = rule.get("id", "?")
        if rid in seen:
            errors.append(f"rules.{rid}: duplicate id")
        seen.add(rid)
        if not rule.get("keywords") and not rule.get("regex"):
            errors.append(f"rules.{rid}: needs keywords or regex")
        _check_i18n(rule.get("title"), f"rules.{rid}.title", errors)
        _check_i18n(rule.get("explain"), f"rules.{rid}.explain", errors)
    for cid, check in rules.get("url_checks", {}).get("checks", {}).items():
        _check_i18n(check.get("title"), f"url_checks.{cid}.title", errors)
        _check_i18n(check.get("explain"), f"url_checks.{cid}.explain", errors)

    for sc in data["scenarios"].get("scenarios", []):
        sid = sc.get("id", "?")
        _check_i18n(sc.get("title"), f"scenarios.{sid}.title", errors)
        if not sc.get("steps"):
            errors.append(f"scenarios.{sid}: no steps")
        for i, step in enumerate(sc.get("steps", [])):
            where = f"scenarios.{sid}.steps[{i}]"
            for m, msg in enumerate(step.get("messages", [])):
                _check_i18n(msg.get("text"), f"{where}.messages[{m}]", errors)
            _check_i18n(step.get("question"), f"{where}.question", errors)
            opts = step.get("options", [])
            if len(opts) < 2:
                errors.append(f"{where}: needs at least 2 options")
            if not any(o.get("points") == 100 for o in opts):
                errors.append(f"{where}: no fully correct option (100 points)")
            ids = [o.get("id") for o in opts]
            if len(ids) != len(set(ids)):
                errors.append(f"{where}: duplicate option ids")
            for o in opts:
                _check_i18n(o.get("text"), f"{where}.option[{o.get('id')}].text", errors)
                _check_i18n(o.get("feedback"), f"{where}.option[{o.get('id')}].feedback", errors)

    for lesson in data["lessons"].get("lessons", []):
        lid = lesson.get("id", "?")
        _check_i18n(lesson.get("title"), f"lessons.{lid}.title", errors)
        for q_i, q in enumerate(lesson.get("quiz", [])):
            where = f"lessons.{lid}.quiz[{q_i}]"
            _check_i18n(q.get("q"), where, errors)
            if not 0 <= q.get("answer", -1) < len(q.get("options", [])):
                errors.append(f"{where}: answer index out of range")

    for inc in data["incidents"].get("incidents", []):
        iid = inc.get("id", "?")
        _check_i18n(inc.get("briefing"), f"incidents.{iid}.briefing", errors)
        kinds = [a.get("kind") for a in inc.get("actions", [])]
        if "critical" not in kinds:
            errors.append(f"incidents.{iid}: needs at least one critical action")
        for a in inc.get("actions", []):
            if a.get("kind") not in {"critical", "useful", "harmful"}:
                errors.append(f"incidents.{iid}.{a.get('id')}: bad kind")
            if a.get("kind") == "critical" and not isinstance(a.get("deadline"), int):
                errors.append(f"incidents.{iid}.{a.get('id')}: critical action needs integer deadline")
            _check_i18n(a.get("label"), f"incidents.{iid}.{a.get('id')}.label", errors)
            _check_i18n(a.get("explain"), f"incidents.{iid}.{a.get('id')}.explain", errors)

    for item in data["challenge"].get("items", []):
        _check_i18n(item.get("text"), f"challenge.{item.get('id')}.text", errors)
        if not isinstance(item.get("scam"), bool):
            errors.append(f"challenge.{item.get('id')}: 'scam' must be true/false")

    for call in data["calls"].get("calls", []):
        _validate_call(call, errors)

    return errors


MAX_CALL_DEPTH = 10


def _validate_call(call: dict[str, Any], errors: list[str]) -> None:
    """A call is a tree of beats. Every beat must offer "hangup" (100 points, ends the call)."""
    cid = call.get("id", "?")
    for key in ("title", "caller", "briefing"):
        _check_i18n(call.get(key), f"calls.{cid}.{key}", errors)
    beats = {b.get("id"): b for b in call.get("beats", [])}
    if call.get("start") not in beats:
        errors.append(f"calls.{cid}: 'start' must name a beat")
    for bid, beat in beats.items():
        where = f"calls.{cid}.{bid}"
        _check_i18n(beat.get("tactic"), f"{where}.tactic", errors)
        if not beat.get("lines"):
            errors.append(f"{where}: no lines")
        for i, line in enumerate(beat.get("lines", [])):
            _check_i18n(line, f"{where}.lines[{i}]", errors)
        if not 0 <= beat.get("pressure", -1) <= 100:
            errors.append(f"{where}: pressure must be 0..100")
        opts = beat.get("options", [])
        ids = [o.get("id") for o in opts]
        if len(ids) != len(set(ids)):
            errors.append(f"{where}: duplicate option ids")
        hang = next((o for o in opts if o.get("id") == "hangup"), None)
        if not hang or hang.get("points") != 100 or hang.get("next") is not None:
            errors.append(f"{where}: needs a 'hangup' option worth 100 points that ends the call")
        for o in opts:
            if o.get("next") is not None and o["next"] not in beats:
                errors.append(f"{where}.{o.get('id')}: unknown next beat '{o['next']}'")
            if not 0 <= o.get("points", -1) <= 100:
                errors.append(f"{where}.{o.get('id')}: points must be 0..100")
            _check_i18n(o.get("text"), f"{where}.{o.get('id')}.text", errors)
            _check_i18n(o.get("feedback"), f"{where}.{o.get('id')}.feedback", errors)
    # No loops: every path must end within MAX_CALL_DEPTH beats.
    def depth(bid: str, seen: tuple[str, ...]) -> int:
        if bid in seen or len(seen) > MAX_CALL_DEPTH:
            return MAX_CALL_DEPTH + 1
        nxt = [o["next"] for o in beats[bid].get("options", []) if o.get("next") in beats]
        return 1 + max((depth(n, seen + (bid,)) for n in nxt), default=0)
    if call.get("start") in beats and depth(call["start"], ()) > MAX_CALL_DEPTH:
        errors.append(f"calls.{cid}: beats form a loop or are deeper than {MAX_CALL_DEPTH}")


def by_id(items: list[dict[str, Any]], item_id: str) -> dict[str, Any] | None:
    return next((x for x in items if x.get("id") == item_id), None)


def localize(obj: Any, lang: str) -> str:
    if isinstance(obj, dict):
        return obj.get(lang) or obj.get("ru") or next(iter(obj.values()), "")
    return str(obj or "")
