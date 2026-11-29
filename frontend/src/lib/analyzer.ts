// Offline rule engine. Mirrors backend/app/analyzer/rules_engine.py — keep them in sync.
import { RULES, tr } from "../content";
import type { Finding, Lang, RulesFile, ScanResult, UrlReport, Verdict } from "../types";

const URL_TOKEN = new RegExp(
  "^(https?://)?([^\\s/@]+@)?" +
    "((?:\\d{1,3}\\.){3}\\d{1,3}|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:xn--[a-z0-9-]+|[a-z]{2,24}))" +
    "(:\\d{1,5})?([/?#]\\S*)?$",
  "i",
);
const STRIP_LEAD = "([{«\"'“";
const STRIP_TRAIL = ".,;:!?)]}»\"'”";
const LOOKALIKE = /[a-z][013][a-z]|[a-z]{3,}[01]$/;

export const normalize = (s: string) => s.toLowerCase().replace(/ё/g, "е");

export function maskDigits(value: string): string {
  const digits: number[] = [];
  for (let i = 0; i < value.length; i++) if (/\d/.test(value[i])) digits.push(i);
  const hidden = new Set(digits.slice(4, Math.max(4, digits.length - 4)));
  return [...value].map((ch, i) => (hidden.has(i) ? "•" : ch)).join("");
}

function strip(token: string): string {
  let start = 0;
  let end = token.length;
  while (start < end && STRIP_LEAD.includes(token[start])) start++;
  while (end > start && STRIP_TRAIL.includes(token[end - 1])) end--;
  return token.slice(start, end);
}

function isIp(host: string): boolean {
  const parts = host.split(".");
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

interface RawUrl { url: string; scheme: string; userinfo: string; host: string }

export function extractUrls(text: string): RawUrl[] {
  const found: RawUrl[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    const token = strip(raw);
    const m = URL_TOKEN.exec(token);
    if (!m) continue;
    const scheme = m[1] ?? "";
    const host = m[3].toLowerCase();
    if (isIp(host) && !scheme) continue;
    if (seen.has(token.toLowerCase())) continue;
    seen.add(token.toLowerCase());
    found.push({ url: token, scheme: scheme.toLowerCase().replace(/[:/]+$/, ""), userinfo: m[2] ?? "", host });
  }
  return found;
}

export function checkUrl(u: RawUrl, cfg: RulesFile["url_checks"]): string[] {
  const { host } = u;
  const labels = host.split(".");
  const tld = labels[labels.length - 1];
  const ip = isIp(host);
  const checks: string[] = [];
  if (ip) checks.push("ip_host");
  if (cfg.shorteners.some((s) => host === s || host.endsWith("." + s))) checks.push("shortener");
  if (host.includes("xn--")) checks.push("punycode");
  if (cfg.risky_tlds.includes(tld)) checks.push("risky_tld");
  if (u.scheme === "http") checks.push("http_only");
  if (u.userinfo) checks.push("at_symbol");
  if (labels.length >= 4 && !ip) checks.push("many_subdomains");
  const namePart = labels.slice(0, -1).join(".");
  if (!ip && cfg.host_keywords.some((k) => namePart.includes(k))) checks.push("keyword_host");
  if (!ip && labels.slice(0, -1).some((l) => LOOKALIKE.test(l))) checks.push("digit_lookalike");
  return checks;
}

export function analyzeRules(text: string, lang: Lang, rules: RulesFile = RULES) {
  const norm = normalize(text);
  const findings: Finding[] = [];

  for (const rule of rules.rules) {
    const evidence: string[] = [];
    for (const kw of rule.keywords ?? []) if (norm.includes(normalize(kw))) evidence.push(kw);
    if (rule.regex) for (const m of text.matchAll(new RegExp(rule.regex, "gi"))) evidence.push(maskDigits(m[0]));
    if (evidence.length) {
      findings.push({ id: rule.id, category: rule.category, weight: rule.weight,
        title: tr(rule.title, lang), explain: tr(rule.explain, lang), evidence: evidence.slice(0, 3) });
    }
  }

  const urls: UrlReport[] = [];
  const triggered = new Map<string, string[]>();
  for (const u of extractUrls(text)) {
    const checks = checkUrl(u, rules.url_checks);
    urls.push({ url: u.url, host: u.host, checks });
    for (const c of checks) triggered.set(c, [...(triggered.get(c) ?? []), u.host]);
  }
  for (const [cid, hosts] of triggered) {
    const meta = rules.url_checks.checks[cid];
    findings.push({ id: `url_${cid}`, category: "url", weight: meta.weight, title: tr(meta.title, lang),
      explain: tr(meta.explain, lang), evidence: [...new Set(hosts)].sort().slice(0, 3) });
  }

  const raw = findings.reduce((s, f) => s + f.weight, 0);
  findings.sort((a, b) => b.weight - a.weight);
  return { score: Math.max(0, Math.min(100, raw)), raw, findings, urls };
}

export function verdictFor(score: number, t = RULES.thresholds): Verdict {
  if (score >= t.dangerous) return "dangerous";
  if (score >= t.suspicious) return "suspicious";
  return "safe";
}

/** Offline scan: rules only (the ML model and the LLM run on the server). */
export function scanOffline(text: string, lang: Lang): ScanResult {
  const r = analyzeRules(text, lang);
  return {
    verdict: verdictFor(r.score),
    score: r.score,
    rule_score: r.score,
    ml_probability: null,
    findings: r.findings,
    urls: r.urls,
    categories: [...new Set(r.findings.filter((f) => f.weight > 0).map((f) => f.category))].sort(),
    ai: null,
    engines: { rules: true, ml: false, llm: false },
  };
}
