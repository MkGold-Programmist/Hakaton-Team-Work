"""Explainable rule engine. Mirrors frontend/src/lib/analyzer.ts so offline and online modes agree.

Keep the two implementations in sync: same normalisation, same URL tokenizer, same checks.
"""
from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass, field
from typing import Any

from ..content import localize

URL_TOKEN = re.compile(
    r"^(https?://)?([^\s/@]+@)?"
    r"((?:\d{1,3}\.){3}\d{1,3}|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:xn--[a-z0-9-]+|[a-z]{2,24}))"
    r"(:\d{1,5})?([/?#]\S*)?$",
    re.IGNORECASE,
)
STRIP_LEAD = "([{«\"'“"
STRIP_TRAIL = ".,;:!?)]}»\"'”"
LOOKALIKE = re.compile(r"[a-z][013][a-z]|[a-z]{3,}[01]$")


def normalize(text: str) -> str:
    return text.lower().replace("ё", "е")


def mask_digits(value: str) -> str:
    """Keep the first 4 and last 4 digits, hide the rest (never echo full card numbers)."""
    digits = [i for i, ch in enumerate(value) if ch.isdigit()]
    hidden = set(digits[4:-4])
    return "".join("•" if i in hidden else ch for i, ch in enumerate(value))


@dataclass
class Finding:
    id: str
    category: str
    weight: int
    title: str
    explain: str
    evidence: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return self.__dict__.copy()


@dataclass
class UrlReport:
    url: str
    host: str
    checks: list[str]


def extract_urls(text: str) -> list[dict[str, str]]:
    found: list[dict[str, str]] = []
    seen: set[str] = set()
    for raw in text.split():
        token = raw.lstrip(STRIP_LEAD).rstrip(STRIP_TRAIL)
        m = URL_TOKEN.match(token)
        if not m:
            continue
        scheme, userinfo, host = m.group(1) or "", m.group(2) or "", m.group(3).lower()
        if _is_ip(host) and not scheme:
            continue  # bare numbers like 1.2.3.4 are usually not links
        if token.lower() in seen:
            continue
        seen.add(token.lower())
        found.append({"url": token, "scheme": scheme.lower().rstrip(":/"), "userinfo": userinfo, "host": host})
    return found


def _is_ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return False


def check_url(u: dict[str, str], cfg: dict[str, Any]) -> list[str]:
    host = u["host"]
    labels = host.split(".")
    tld = labels[-1]
    checks: list[str] = []
    if _is_ip(host):
        checks.append("ip_host")
    if any(host == s or host.endswith("." + s) for s in cfg["shorteners"]):
        checks.append("shortener")
    if "xn--" in host:
        checks.append("punycode")
    if tld in cfg["risky_tlds"]:
        checks.append("risky_tld")
    if u["scheme"] == "http":
        checks.append("http_only")
    if u["userinfo"]:
        checks.append("at_symbol")
    if len(labels) >= 4 and not _is_ip(host):
        checks.append("many_subdomains")
    name_part = ".".join(labels[:-1])
    if not _is_ip(host) and any(k in name_part for k in cfg["host_keywords"]):
        checks.append("keyword_host")
    if not _is_ip(host) and any(LOOKALIKE.search(label) for label in labels[:-1]):
        checks.append("digit_lookalike")
    return checks


def analyze_rules(text: str, rules: dict[str, Any], lang: str = "ru") -> dict[str, Any]:
    norm = normalize(text)
    findings: list[Finding] = []

    for rule in rules["rules"]:
        evidence: list[str] = []
        for kw in rule.get("keywords", []):
            if normalize(kw) in norm:
                evidence.append(kw)
        if rule.get("regex"):
            evidence += [mask_digits(m.group(0)) for m in re.finditer(rule["regex"], text, re.IGNORECASE)]
        if evidence:
            findings.append(Finding(
                id=rule["id"], category=rule["category"], weight=int(rule["weight"]),
                title=localize(rule["title"], lang), explain=localize(rule["explain"], lang),
                evidence=evidence[:3],
            ))

    url_cfg = rules["url_checks"]
    urls: list[UrlReport] = []
    triggered: dict[str, list[str]] = {}
    for u in extract_urls(text):
        checks = check_url(u, url_cfg)
        urls.append(UrlReport(url=u["url"], host=u["host"], checks=checks))
        for c in checks:
            triggered.setdefault(c, []).append(u["host"])

    for cid, hosts in triggered.items():
        meta = url_cfg["checks"][cid]
        findings.append(Finding(
            id=f"url_{cid}", category="url", weight=int(meta["weight"]),
            title=localize(meta["title"], lang), explain=localize(meta["explain"], lang),
            evidence=sorted(set(hosts))[:3],
        ))

    raw = sum(f.weight for f in findings)
    score = max(0, min(100, raw))
    findings.sort(key=lambda f: -f.weight)
    return {
        "score": score,
        "raw": raw,
        "findings": [f.as_dict() for f in findings],
        "urls": [u.__dict__ for u in urls],
    }


def verdict_for(score: int, thresholds: dict[str, int]) -> str:
    if score >= thresholds["dangerous"]:
        return "dangerous"
    if score >= thresholds["suspicious"]:
        return "suspicious"
    return "safe"
