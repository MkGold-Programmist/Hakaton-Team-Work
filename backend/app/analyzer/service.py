"""Combines rules, ML and the optional LLM into one scan result."""
from __future__ import annotations

from typing import Any

from ..config import Settings
from . import llm
from .ml import ScamClassifier, extra_training_from_content
from .rules_engine import analyze_rules, verdict_for

RULE_WEIGHT = 0.6
ML_WEIGHT = 0.4


def combine(rule_raw: int, ml_probability: float | None) -> int:
    """Blend rules with ML.

    * Only a confident ML signal counts: p=0.5 adds nothing, p=1.0 adds the full ML share.
    * ML can raise the score (it catches wording the rules miss) but never hides a rule hit.
    * rule_raw may be negative (safety-warning phrases), which can offset a weak ML signal.
    """
    rule_score = max(0, min(100, rule_raw))
    if ml_probability is None:
        return rule_score
    ml_points = max(0.0, min(1.0, (ml_probability - 0.5) / 0.5)) * 100
    blended = round(RULE_WEIGHT * rule_raw + ML_WEIGHT * ml_points)
    return max(0, min(100, max(rule_score, blended)))


class ThreatScanner:
    def __init__(self, content: dict[str, Any], cfg: Settings) -> None:
        self.content = content
        self.cfg = cfg
        self.classifier = ScamClassifier()
        self.classifier.train(extra_training_from_content(content))

    @property
    def engines(self) -> dict[str, bool]:
        return {"rules": True, "ml": self.classifier.ready, "llm": self.cfg.llm_enabled}

    def scan(self, text: str, lang: str = "ru", use_llm: bool = True) -> dict[str, Any]:
        rules = self.content["rules"]
        rule_result = analyze_rules(text, rules, lang)
        ml_p = self.classifier.predict_proba(text)
        score = combine(rule_result["raw"], ml_p)
        verdict = verdict_for(score, rules["thresholds"])
        ai = llm.explain(text, lang, verdict, rule_result["findings"], self.cfg) if use_llm else None
        categories = sorted({f["category"] for f in rule_result["findings"] if f["weight"] > 0})
        return {
            "verdict": verdict,
            "score": score,
            "rule_score": rule_result["score"],
            "ml_probability": None if ml_p is None else round(ml_p, 3),
            "findings": rule_result["findings"],
            "urls": rule_result["urls"],
            "categories": categories,
            "ai": ai,
            "engines": self.engines,
        }
