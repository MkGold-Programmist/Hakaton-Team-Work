"""Loads and validates the shared JSON content (rules, scenarios, lessons, incidents, challenge)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from .config import settings

LANGS = ("ru", "tg", "en")
FILES = ("rules", "scenarios", "lessons", "incidents", "challenge")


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

    return errors


def by_id(items: list[dict[str, Any]], item_id: str) -> dict[str, Any] | None:
    return next((x for x in items if x.get("id") == item_id), None)


def localize(obj: Any, lang: str) -> str:
    if isinstance(obj, dict):
        return obj.get(lang) or obj.get("ru") or next(iter(obj.values()), "")
    return str(obj or "")
