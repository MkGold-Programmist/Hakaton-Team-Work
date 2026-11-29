"""Optional LLM explanation layer (Anthropic or OpenAI-compatible API) using only the stdlib.

Privacy: digits sequences (card numbers, phones, codes) are masked before the text leaves the
server, and nothing is sent unless LLM_PROVIDER and LLM_API_KEY are configured.
If the call fails or times out, the scanner silently falls back to rules + ML.
"""
from __future__ import annotations

import json
import logging
import re
import urllib.error
import urllib.request
from typing import Any

from ..config import Settings

log = logging.getLogger(__name__)

LANG_NAMES = {"ru": "Russian", "tg": "Tajik (Cyrillic script)", "en": "English"}
DEFAULT_MODELS = {"anthropic": "claude-sonnet-5-5", "openai": "gpt-4o-mini"}

SYSTEM_PROMPT = (
    "You are a cybersecurity assistant that protects ordinary people in Tajikistan from fraud. "
    "You receive a message the user got and the findings of an automatic scanner. "
    "Reply ONLY with JSON: {\"summary\": string, \"advice\": [string, string, string]}. "
    "summary: 1-2 plain sentences on whether this looks like a scam and why. "
    "advice: up to 3 short, concrete safe actions (e.g. call the bank's official number). "
    "Never tell the user to contact, attack or 'hack back' the sender. Write in {lang}."
)


def mask_sensitive(text: str) -> str:
    return re.sub(r"\d[\d \-]{2,}\d", lambda m: "#" * len(m.group(0)), text)


def _extract_json(text: str) -> dict[str, Any] | None:
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        return None
    try:
        data = json.loads(text[start:end + 1])
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict) or not isinstance(data.get("summary"), str):
        return None
    raw_advice = data.get("advice")
    advice: list[Any] = raw_advice if isinstance(raw_advice, list) else []
    return {"summary": data["summary"].strip(), "advice": [str(a).strip() for a in advice[:3] if str(a).strip()]}


def _post(url: str, headers: dict[str, str], body: dict[str, Any], timeout: float) -> dict[str, Any]:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"content-type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 (fixed https URLs)
        return json.loads(resp.read().decode())


def explain(text: str, lang: str, verdict: str, findings: list[dict[str, Any]], cfg: Settings) -> dict[str, Any] | None:
    if not cfg.llm_enabled:
        return None
    system = SYSTEM_PROMPT.replace("{lang}", LANG_NAMES.get(lang, "Russian"))
    user = json.dumps({
        "message": mask_sensitive(text)[:2000],
        "scanner_verdict": verdict,
        "scanner_findings": [f["title"] for f in findings][:8],
    }, ensure_ascii=False)
    model = cfg.llm_model or DEFAULT_MODELS[cfg.llm_provider]
    try:
        if cfg.llm_provider == "anthropic":
            data = _post(
                "https://api.anthropic.com/v1/messages",
                {"x-api-key": cfg.llm_api_key, "anthropic-version": "2023-06-01"},
                {"model": model, "max_tokens": 400, "system": system, "messages": [{"role": "user", "content": user}]},
                cfg.llm_timeout,
            )
            reply = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
        else:
            data = _post(
                "https://api.openai.com/v1/chat/completions",
                {"authorization": f"Bearer {cfg.llm_api_key}"},
                {"model": model, "max_tokens": 400, "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]},
                cfg.llm_timeout,
            )
            reply = data["choices"][0]["message"]["content"]
    except (urllib.error.URLError, TimeoutError, KeyError, IndexError, ValueError) as exc:
        log.warning("LLM explanation failed: %s", exc)
        return None
    return _extract_json(reply)
