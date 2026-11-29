// Типы данных (те же поля, что в ответах сервера).
export type Lang = "ru" | "tg" | "en";
export type I18n = Record<Lang, string>;

export interface Rule {
  id: string;
  category: string;
  weight: number;
  keywords?: string[];
  regex?: string;
  title: I18n;
  explain: I18n;
}

export interface UrlCheckMeta {
  weight: number;
  title: I18n;
  explain: I18n;
}

export interface RulesFile {
  thresholds: { suspicious: number; dangerous: number };
  rules: Rule[];
  url_checks: {
    shorteners: string[];
    risky_tlds: string[];
    host_keywords: string[];
    checks: Record<string, UrlCheckMeta>;
  };
}

export interface Option {
  id: string;
  points: number;
  text: I18n;
  feedback: I18n;
}

export interface Step {
  messages: { text: I18n }[];
  question: I18n;
  options: Option[];
}

export interface Scenario {
  id: string;
  category: string;
  difficulty: number;
  channel: string;
  title: I18n;
  sender: I18n;
  steps: Step[];
  red_flags: I18n[];
}

export interface IncidentAction {
  id: string;
  kind: "critical" | "useful" | "harmful";
  deadline?: number;
  label: I18n;
  explain: I18n;
}

export interface Incident {
  id: string;
  difficulty: number;
  title: I18n;
  briefing: I18n;
  actions: IncidentAction[];
}

export interface IncidentScoring {
  critical: number;
  critical_late: number;
  useful: number;
  harmful: number;
}

export interface QuizQuestion {
  q: I18n;
  options: I18n[];
  answer: number;
  explain: I18n;
}

export interface Lesson {
  id: string;
  level: number;
  icon: string;
  title: I18n;
  points: I18n[];
  quiz: QuizQuestion[];
}

export interface ChallengeItem {
  id: string;
  scam: boolean;
  text: I18n;
  explain: I18n;
}

export type Verdict = "safe" | "suspicious" | "dangerous";

export interface Finding {
  id: string;
  category: string;
  weight: number;
  title: string;
  explain: string;
  evidence: string[];
}

export interface UrlReport {
  url: string;
  host: string;
  checks: string[];
}

export interface ScanResult {
  verdict: Verdict;
  score: number;
  rule_score: number;
  ml_probability: number | null;
  findings: Finding[];
  urls: UrlReport[];
  categories: string[];
  ai: { summary: string; advice: string[] } | null;
  engines: { rules: boolean; ml: boolean; llm: boolean };
}

export interface CallOption {
  id: string;
  points: number;
  next: string | null;
  text: I18n;
  feedback: I18n;
}

export interface CallBeat {
  id: string;
  pressure: number;
  tactic: I18n;
  lines: I18n[];
  options: CallOption[];
}

export interface Call {
  id: string;
  difficulty: number;
  title: I18n;
  caller: I18n;
  number: string;
  briefing: I18n;
  start: string;
  beats: CallBeat[];
  red_flags: I18n[];
}

export type Module = "simulation" | "incident" | "academy" | "blitz" | "call";
export type BestScores = Partial<Record<Module, Record<string, number>>>;

export interface CyberIQ {
  value: number;
  level: "novice" | "careful" | "defender" | "guardian" | "expert";
  parts: Record<Module, number>;
}
