"""Optional LLM layer (Gemini, Anthropic or OpenAI) using only the stdlib.

Used for three things, all optional:
* explain()     — a plain-language explanation of a scan result;
* assistant()   — the chat helper on the site;
* read_image()  — reading the text off a screenshot so the scanner can check it.

Privacy: digit sequences (card numbers, phones, codes) are masked before text leaves the server,
and nothing is sent unless a provider and key are configured. Any failure or timeout returns None,
and the caller falls back to rules + ML.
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
DEFAULT_MODELS = {"anthropic": "claude-sonnet-5-5", "openai": "gpt-4o-mini", "gemini": "gemini-3.5-flash"}
GEMINI_FALLBACK = "gemini-3.5-flash-lite"  # tried when the main model is overloaded or retired
ERRORS = (urllib.error.URLError, TimeoutError, KeyError, IndexError, ValueError, TypeError)

SAFETY = (
    "Only ever recommend defensive actions: hang up, do not share codes, block the card via the official number, "
    "change passwords, enable two-factor protection, tell family, report to the bank or police (102). "
    "Never suggest contacting, threatening, attacking or 'hacking back' the scammer."
)

EXPLAIN_PROMPT = (
    "You are a cybersecurity assistant that protects ordinary people in Tajikistan from fraud. "
    "You receive a message the user got and the findings of an automatic scanner. "
    "Reply ONLY with JSON: {\"summary\": string, \"advice\": [string, string, string]}. "
    "summary: 1-2 plain sentences on whether this looks like a scam and why. "
    "advice: up to 3 short, concrete safe actions (e.g. call the bank's official number). "
    + SAFETY + " Write in {lang}."
)

ACTIONS = {
    "scan": "check a suspicious message or link",
    "hunt": "game: mark the words that give a scam away",
    "call": "voice trainer: a scammer calls you",
    "sim": "practice chats with scammers",
    "lab": "step-by-step: what to do if you were already hacked or paid",
    "academy": "short lessons with quizzes",
    "help": "where to report in Tajikistan (bank, police 102) and a ready police-report draft",
}

ASSISTANT_PROMPT = (
    "You are «Хирад» (Khirad, Tajik for wisdom), a wise and kind owl, the helper of CYBERGUARD TJ, "
    "a site that teaches people in Tajikistan "
    "to recognise scams. Answer in {lang}, warmly and simply, like a calm friend; 2-5 short sentences or a short list. "
    "No markdown headings, no tables. If the user may have already lost money or shared a code, start with the most "
    "urgent step (call the bank by the number on the card and block it). " + SAFETY + " "
    "If a scanner result is attached, rely on it and mention the main warning signs. "
    "Off-topic questions: politely bring the talk back to online safety. "
    "Reply ONLY with JSON: {\"reply\": string, \"actions\": [string]} where actions are 0-2 ids of site sections "
    "that would help next, chosen from: " + ", ".join(f"{k} ({v})" for k, v in ACTIONS.items()) + "."
)

OCR_PROMPT = (
    "This is a screenshot of a message, chat, email or web page. Transcribe the visible text of the message(s) "
    "exactly, keeping links as written. Skip phone status bars, times and button labels. "
    "If there is no readable text, reply with an empty string. Reply with the text only."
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
    return data if isinstance(data, dict) else None


def _post(url: str, headers: dict[str, str], body: dict[str, Any], timeout: float) -> dict[str, Any]:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"content-type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 (fixed https URLs)
        return json.loads(resp.read().decode())


def complete(system: str, turns: list[dict[str, str]], cfg: Settings, *, max_tokens: int = 500,
             json_mode: bool = False, image: tuple[str, str] | None = None, timeout: float | None = None) -> str | None:
    """One call to the configured provider. turns = [{"role": "user"|"assistant", "content": str}, ...].
    image = (mime_type, base64) is attached to the last user turn. Returns the text reply or None."""
    if not cfg.llm_enabled or not turns:
        return None
    provider = cfg.llm_provider
    model = cfg.llm_model or DEFAULT_MODELS[provider]
    try:
        if provider == "gemini":
            contents = [{"role": "model" if t["role"] == "assistant" else "user", "parts": [{"text": t["content"]}]} for t in turns]
            if image:
                contents[-1]["parts"].insert(0, {"inline_data": {"mime_type": image[0], "data": image[1]}})
            # Gemini 3 models "think" before answering and that counts against maxOutputTokens: keep thinking
            # low (short, fast safety answers) and leave headroom so the JSON is never cut off.
            gen: dict[str, Any] = {"maxOutputTokens": max_tokens + 1024, "temperature": 0.3,
                                   "thinkingConfig": {"thinkingLevel": "low"}}
            if json_mode:
                gen["responseMimeType"] = "application/json"
            body = {"systemInstruction": {"parts": [{"text": system}]}, "contents": contents, "generationConfig": gen}
            for i, name in enumerate(dict.fromkeys([model, GEMINI_FALLBACK])):
                try:
                    data = _post(f"https://generativelanguage.googleapis.com/v1beta/models/{name}:generateContent",
                                 {"x-goog-api-key": cfg.llm_api_key}, body, timeout or cfg.llm_timeout)
                    break
                except urllib.error.HTTPError as exc:
                    if exc.code not in (404, 429, 500, 503) or i == 1:
                        raise
                    log.info("Gemini model %s unavailable (%s), trying %s", name, exc.code, GEMINI_FALLBACK)
            return "".join(p.get("text", "") for p in data["candidates"][0]["content"].get("parts", []))
        if provider == "anthropic":
            msgs: list[dict[str, Any]] = [{"role": t["role"], "content": t["content"]} for t in turns]
            if image:
                msgs[-1]["content"] = [{"type": "image", "source": {"type": "base64", "media_type": image[0], "data": image[1]}},
                                       {"type": "text", "text": turns[-1]["content"]}]
            data = _post(
                "https://api.anthropic.com/v1/messages",
                {"x-api-key": cfg.llm_api_key, "anthropic-version": "2023-06-01"},
                {"model": model, "max_tokens": max_tokens, "system": system, "messages": msgs},
                timeout or cfg.llm_timeout,
            )
            return "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
        msgs = [{"role": "system", "content": system}] + [{"role": t["role"], "content": t["content"]} for t in turns]
        if image:
            msgs[-1]["content"] = [{"type": "image_url", "image_url": {"url": f"data:{image[0]};base64,{image[1]}"}},
                                   {"type": "text", "text": turns[-1]["content"]}]
        body: dict[str, Any] = {"model": model, "max_tokens": max_tokens, "messages": msgs}
        if json_mode:
            body["response_format"] = {"type": "json_object"}
        data = _post("https://api.openai.com/v1/chat/completions", {"authorization": f"Bearer {cfg.llm_api_key}"}, body,
                     timeout or cfg.llm_timeout)
        return data["choices"][0]["message"]["content"]
    except ERRORS as exc:
        log.warning("LLM call failed (%s): %s", provider, exc)
        return None


def explain(text: str, lang: str, verdict: str, findings: list[dict[str, Any]], cfg: Settings) -> dict[str, Any] | None:
    system = EXPLAIN_PROMPT.replace("{lang}", LANG_NAMES.get(lang, "Russian"))
    user = json.dumps({
        "message": mask_sensitive(text)[:2000],
        "scanner_verdict": verdict,
        "scanner_findings": [f["title"] for f in findings][:8],
    }, ensure_ascii=False)
    reply = complete(system, [{"role": "user", "content": user}], cfg, max_tokens=400, json_mode=True)
    data = _extract_json(reply or "")
    if not data or not isinstance(data.get("summary"), str):
        return None
    advice = data.get("advice") if isinstance(data.get("advice"), list) else []
    return {"summary": data["summary"].strip(), "advice": [str(a).strip() for a in advice[:3] if str(a).strip()]}


def assistant(history: list[dict[str, str]], lang: str, scan: dict[str, Any] | None, cfg: Settings) -> dict[str, Any] | None:
    """Chat reply. `scan` is the scanner result for the last user message when it looked like a forwarded message."""
    system = ASSISTANT_PROMPT.replace("{lang}", LANG_NAMES.get(lang, "Russian"))
    turns = [{"role": t["role"], "content": mask_sensitive(t["content"])[:1500]} for t in history[-8:]]
    if scan:
        signs = [f["title"] for f in scan["findings"] if f["weight"] > 0][:6]
        note = {"scanner_verdict": scan["verdict"], "risk": scan["score"], "signs": signs}
        turns[-1]["content"] += "\n\n[scanner result: " + json.dumps(note, ensure_ascii=False) + "]"
    reply = complete(system, turns, cfg, max_tokens=500, json_mode=True)
    data = _extract_json(reply or "")
    if data and isinstance(data.get("reply"), str) and data["reply"].strip():
        actions = [a for a in data.get("actions", []) if a in ACTIONS][:2] if isinstance(data.get("actions"), list) else []
        return {"reply": data["reply"].strip(), "actions": actions}
    if reply and reply.strip() and not reply.strip().startswith("{"):
        return {"reply": reply.strip(), "actions": []}  # model ignored the JSON format: still a usable answer
    return None


def read_image(mime: str, b64: str, cfg: Settings) -> str | None:
    """Text from a screenshot, or None if no provider / the call failed."""
    reply = complete(OCR_PROMPT, [{"role": "user", "content": "Transcribe the message text."}], cfg,
                     max_tokens=1200, image=(mime, b64))
    return None if reply is None else reply.strip()[:4000]


QUIZ_PROMPT = (
    "You write short multiple-choice quizzes that teach ordinary people in Tajikistan to recognise and handle scams "
    "(SMS, calls, messengers, fake jobs, marketplaces, passwords, what to do after being scammed). "
    "Write in {lang}. Each question is a concrete, realistic situation. Exactly one option is correct and safe; "
    "wrong options are believable mistakes people really make. Keep options under 90 characters. "
    "The explanation (1-2 sentences) says why the right answer is right. " + SAFETY + " "
    "Use invented situations only: no real people's names, real phone numbers or real company names. "
    "Reply ONLY with JSON: {\"title\": string, \"quiz\": [{\"q\": string, \"options\": [string, string, string], "
    "\"answer\": number (0-based index of the correct option), \"explain\": string}]}."
)


def generate_quiz(topic: str, lang: str, count: int, cfg: Settings) -> dict[str, Any] | None:
    """A fresh quiz from the LLM, validated to the lesson quiz shape. None if unavailable or malformed."""
    system = QUIZ_PROMPT.replace("{lang}", LANG_NAMES.get(lang, "Russian"))
    ask = f"Topic: {topic.strip()[:120] or 'mixed scam situations'}. Number of questions: {count}."
    # A whole quiz is the longest answer we ask for: allow more time than a chat reply.
    reply = complete(system, [{"role": "user", "content": ask}], cfg, max_tokens=1800, json_mode=True,
                     timeout=max(cfg.llm_timeout, 25))
    data = _extract_json(reply or "")
    if not data or not isinstance(data.get("quiz"), list):
        return None
    quiz = []
    for q in data["quiz"][:count]:
        if not isinstance(q, dict):
            continue
        options = [str(o).strip() for o in q.get("options", []) if str(o).strip()][:4]
        answer = q.get("answer")
        if isinstance(q.get("q"), str) and len(options) >= 2 and isinstance(answer, int) and 0 <= answer < len(options):
            quiz.append({"q": q["q"].strip(), "options": options, "answer": answer, "explain": str(q.get("explain", "")).strip()})
    if len(quiz) < max(2, count // 2):
        return None
    return {"title": str(data.get("title") or topic).strip()[:120], "quiz": quiz}
