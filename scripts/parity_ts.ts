// Runs the TypeScript (offline) analyzer + scoring over a corpus; compared against Python by check_parity.py.
import { readFileSync } from "node:fs";
import { analyzeRules } from "../frontend/src/lib/analyzer";
import { cyberIQ, scoreCall, scoreIncident } from "../frontend/src/lib/scoring";
import { CALLS, INCIDENTS, INCIDENT_SCORING } from "../frontend/src/content";
import { CALL_PATHS } from "./call_paths";

const corpus: { text: string; lang: "ru" | "tg" | "en" }[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
const analyzer = corpus.map((c) => {
  const r = analyzeRules(c.text, c.lang);
  return { score: r.score, raw: r.raw, findings: r.findings, urls: r.urls };
});
const incidents = INCIDENTS.map((i) => scoreIncident(i, i.actions.slice(0, 5).map((a) => a.id).reverse(), INCIDENT_SCORING));
const iq = cyberIQ({ simulation: { bank_sms: 100, prize: 40 }, incident: { card_leak: 33 }, academy: { phishing_basics: 67 }, blitz: { blitz: 50 }, call: { bank_security: 70 } });
const calls = CALL_PATHS.map(([id, answers]) => scoreCall(CALLS.find((c) => c.id === id)!, answers));
console.log(JSON.stringify({ analyzer, incidents, iq, calls }));
