// Где именно в тексте сработало правило + логика игры «Найди обман».
import { RULES, tr } from "../rules";
import type { Lang, RulesFile } from "../types";
import { checkUrl, extractUrls, normalize } from "./analyzer";

export interface Hit {
  id: string;        // id правила или "url_<проверка>"
  weight: number;    // > 0 — подозрительно, < 0 — успокаивает
  title: string;
  explain: string;
}

export interface Segment {
  text: string;
  start: number;
  hits: Hit[];       // пусто — обычный текст
}

function sameLengthNormalize(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const low = normalize(text[i]);
    out += low.length === 1 ? low : text[i];
  }
  return out;
}

interface Span { start: number; end: number; hit: Hit }

export function findSpans(text: string, lang: Lang, rules: RulesFile = RULES): Span[] {
  const norm = sameLengthNormalize(text);
  const spans: Span[] = [];

  for (const rule of rules.rules) {
    const hit: Hit = { id: rule.id, weight: rule.weight, title: tr(rule.title, lang), explain: tr(rule.explain, lang) };
    for (const kw of rule.keywords ?? []) {
      const needle = normalize(kw);
      if (!needle) continue;
      let from = 0;
      for (;;) {
        const at = norm.indexOf(needle, from);
        if (at < 0) break;
        spans.push({ start: at, end: at + needle.length, hit });
        from = at + needle.length;
      }
    }
    if (rule.regex) {
      for (const m of text.matchAll(new RegExp(rule.regex, "gi"))) {
        if (m.index !== undefined && m[0]) spans.push({ start: m.index, end: m.index + m[0].length, hit });
      }
    }
  }

  let from = 0;
  for (const u of extractUrls(text)) {
    const at = text.indexOf(u.url, from);
    if (at < 0) continue;
    from = at + u.url.length;
    for (const c of checkUrl(u, rules.url_checks)) {
      const meta = rules.url_checks.checks[c];
      spans.push({ start: at, end: at + u.url.length,
        hit: { id: `url_${c}`, weight: meta.weight, title: tr(meta.title, lang), explain: tr(meta.explain, lang) } });
    }
  }
  return spans;
}

export function xray(text: string, lang: Lang, rules: RulesFile = RULES): Segment[] {
  const spans = findSpans(text, lang, rules);
  const cuts = new Set<number>([0, text.length]);
  for (const s of spans) { cuts.add(s.start); cuts.add(s.end); }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    const hits: Hit[] = [];
    for (const s of spans) {
      if (s.start <= start && s.end >= end && !hits.some((h) => h.id === s.hit.id)) hits.push(s.hit);
    }
    hits.sort((a, b) => b.weight - a.weight);
    const prev = segments[segments.length - 1];
    if (prev && sameHits(prev.hits, hits)) prev.text += text.slice(start, end);
    else segments.push({ text: text.slice(start, end), start, hits });
  }
  return segments;
}

function sameHits(a: Hit[], b: Hit[]) {
  return a.length === b.length && a.every((h, i) => h.id === b[i].id);
}

export function tone(hits: Hit[]): "bad" | "warn" | "good" | "" {
  if (!hits.length) return "";
  const top = hits[0].weight;
  if (top >= 25) return "bad";
  if (top > 0) return "warn";
  return "good";
}

/* ---------- «Найди обман» ---------- */

export interface Word { text: string; start: number; end: number; isSpace: boolean }

export function words(text: string): Word[] {
  const out: Word[] = [];
  for (const m of text.matchAll(/\s+|\S+/g)) {
    const start = m.index ?? 0;
    out.push({ text: m[0], start, end: start + m[0].length, isSpace: /^\s+$/.test(m[0]) });
  }
  return out;
}

export function flaggedWords(text: string, lang: Lang): Map<number, Hit[]> {
  const spans = findSpans(text, lang).filter((s) => s.hit.weight > 0);
  const map = new Map<number, Hit[]>();
  words(text).forEach((w, i) => {
    if (w.isSpace) return;
    const hits: Hit[] = [];
    for (const s of spans) if (s.start < w.end && s.end > w.start && !hits.some((h) => h.id === s.hit.id)) hits.push(s.hit);
    if (hits.length) map.set(i, hits);
  });
  return map;
}

export interface HuntResult { found: number; missed: number; extra: number; score: number; groups: number[][] }

export function flagGroups(flagged: Map<number, Hit[]>): number[][] {
  const groups: number[][] = [];
  for (const i of [...flagged.keys()].sort((a, b) => a - b)) {
    const last = groups[groups.length - 1];
    if (last && i - last[last.length - 1] === 2) last.push(i); // между ними только пробел
    else groups.push([i]);
  }
  return groups;
}

/** Балл = найдено / (все признаки + лишние отметки). */
export function scoreHunt(flagged: Map<number, Hit[]>, marked: Set<number>): HuntResult {
  const groups = flagGroups(flagged);
  const found = groups.filter((g) => g.some((i) => marked.has(i))).length;
  const extra = [...marked].filter((i) => !flagged.has(i)).length;
  const total = groups.length + extra;
  return { found, missed: groups.length - found, extra, groups, score: total === 0 ? 100 : Math.round((100 * found) / total) };
}
