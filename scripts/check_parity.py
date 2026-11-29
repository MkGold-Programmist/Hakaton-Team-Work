"""Checks that the offline TypeScript engine and the Python backend give identical results.

Usage (from repo root, after `npm install` in frontend/):  python scripts/check_parity.py
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app import scoring  # noqa: E402
from app.analyzer.rules_engine import analyze_rules  # noqa: E402
from app.content import load_all  # noqa: E402

content = load_all(str(ROOT / "shared"))
# Same paths as scripts/call_paths.ts
CALL_PATHS = [("bank_security", ["hangup"]), ("bank_security", ["verify", "app", "hangup"]),
              ("bank_security", ["panic", "code", "install"]), ("relative_police", ["son", "visit", "later"]),
              ("sim_operator", ["ok", "code", "realize"])]
corpus = [{"text": t, "lang": lang} for sc in content["scenarios"]["scenarios"] for st in sc["steps"]
          for m in st["messages"] for lang, t in m["text"].items()]
corpus += [{"text": t, "lang": lang} for it in content["challenge"]["items"] for lang, t in it["text"].items()]
corpus += [{"text": x, "lang": "ru"} for x in [
    "Тут (bit.ly/abc), тут http://192.168.0.1/x, версия 1.2.3.4 и bank.tj.",
    "http://user@xn--80ak6aa92e.com https://a.b.c.example.top paypa1-login.com «g00gle.com»",
    "Ёлки СРОЧНО ПЕРЕВЕДИТЕ на 4276-1234-5678-9012", "e.g. test", ""]]

with tempfile.TemporaryDirectory() as tmp:
    corpus_file = Path(tmp) / "corpus.json"
    corpus_file.write_text(json.dumps(corpus, ensure_ascii=False), encoding="utf-8")
    bundle = Path(tmp) / "parity.cjs"
    esbuild = ROOT / "frontend" / "node_modules" / ".bin" / "esbuild"
    subprocess.run([str(esbuild), str(ROOT / "scripts" / "parity_ts.ts"), "--bundle", "--platform=node",
                    f"--outfile={bundle}", "--log-level=warning"], check=True)
    ts = json.loads(subprocess.run(["node", str(bundle), str(corpus_file)], check=True, capture_output=True, text=True).stdout)


def canon(x):
    return json.dumps(x, sort_keys=True, ensure_ascii=False)


diffs = 0
for case, got in zip(corpus, ts["analyzer"], strict=True):
    py = analyze_rules(case["text"], content["rules"], case["lang"])
    py = {k: py[k] for k in ("score", "raw", "findings", "urls")}
    if canon(py) != canon(got):
        diffs += 1
        print("DIFF:", case["text"][:70])
inc = content["incidents"]
for incident, got in zip(inc["incidents"], ts["incidents"], strict=True):
    actions = [a["id"] for a in incident["actions"][:5]][::-1]
    diffs += canon(scoring.score_incident(incident, actions, inc["scoring"])) != canon(got)
best = {"simulation": {"bank_sms": 100, "prize": 40}, "incident": {"card_leak": 33}, "academy": {"phishing_basics": 67},
        "blitz": {"blitz": 50}, "call": {"bank_security": 70}}
diffs += canon(scoring.cyber_iq(best, content)) != canon(ts["iq"])
calls = {c["id"]: c for c in content["calls"]["calls"]}
for (call_id, answers), got in zip(CALL_PATHS, ts["calls"], strict=True):
    diffs += canon(scoring.score_call(calls[call_id], answers)) != canon(got)
print(f"{len(corpus)} analyzer cases + scoring + {len(CALL_PATHS)} call paths checked, {diffs} differences")
sys.exit(1 if diffs else 0)
