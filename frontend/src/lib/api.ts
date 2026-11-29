// Backend client. Every call has a timeout so the UI falls back to offline mode quickly.
import type { BestScores, CyberIQ, I18n, Lang, ScanResult } from "../types";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const API_BASE = (env?.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 6000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API_BASE + path, {
      ...init,
      signal: ctrl.signal,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
    if (!res.ok) throw new ApiError(res.status);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const post = <T>(path: string, body: unknown, timeoutMs?: number, token?: string) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} }, timeoutMs);
const get = <T>(path: string, token?: string) =>
  request<T>(path, { headers: token ? { authorization: `Bearer ${token}` } : {} });

export interface ChatTurn { role: "user" | "assistant"; content: string }
export interface AssistantReply { reply: string | null; actions: string[]; scan: ScanResult | null; source: "llm" | "none" }
export interface AuthResult { token: string; nickname: string; progress: Progress }
export interface DuelItem { id: string; text: I18n; scam: boolean | null; explain: I18n | null }
export interface DuelPlayer { nickname: string; score: number; correct: number; finished_at: string; you: boolean }
export interface DuelView {
  code: string; creator: string; seconds: number; items: DuelItem[]; results: DuelPlayer[];
  you_played: boolean; your_answers: { id: string; scam: boolean | null; right: boolean; points: number }[] | null;
}
export interface GenQuiz { source: "llm" | "bank"; title: string; quiz: { q: string; options: string[]; answer: number; explain: string }[] }
export interface Health { status: string; engines: ScanResult["engines"] }
export interface Progress { best: BestScores; cyber_iq: CyberIQ }
export interface BoardRow extends CyberIQ { rank: number; nickname: string }
export interface IntelStats {
  total: number;
  verdicts: Record<string, number>;
  categories: { category: string; count: number }[];
  per_day: { day: string; count: number }[];
}

export const api = {
  /** A sleeping serverless backend (Vercel) can take several seconds to wake up: wait long enough and retry once. */
  async health(): Promise<Health | null> {
    for (const timeout of [8000, 12000]) {
      try {
        const h = await request<Health>("/api/health", undefined, timeout);
        if (h.status === "ok") return h;
      } catch {
        /* try again */
      }
    }
    return null;
  },
  /** Instant verdict (rules + ML). The slower AI explanation is fetched separately with explain(). */
  scan: (text: string, lang: Lang) => post<ScanResult>("/api/scan", { text, lang, use_ai: false }, 15000),
  explain: (text: string, lang: Lang) => post<{ ai: ScanResult["ai"] }>("/api/scan/explain", { text, lang }, 30000),
  scanImage: (image_base64: string, mime: string, lang: Lang) =>
    post<{ text: string; result: ScanResult }>("/api/scan/image", { image_base64, mime, lang }, 45000),
  assistant: (messages: ChatTurn[], lang: Lang) => post<AssistantReply>("/api/assistant", { messages, lang }, 30000),
  submit: (kind: "simulation" | "incident" | "academy" | "blitz" | "call", body: Record<string, unknown>) =>
    post<{ score: number; progress: Progress }>(`/api/${kind}/submit`, body),
  player: (nickname: string) => post<Progress & { nickname: string }>("/api/players", { nickname }),
  leaderboard: () => request<BoardRow[]>("/api/leaderboard"),
  intel: () => request<IntelStats>("/api/intel/stats"),
  register: (nickname: string, pin: string) => post<AuthResult>("/api/auth/register", { nickname, pin }),
  login: (nickname: string, pin: string) => post<AuthResult>("/api/auth/login", { nickname, pin }),
  me: (token: string) => get<{ nickname: string; progress: Progress }>("/api/auth/me", token),
  logout: (token: string) => post<{ ok: boolean }>("/api/auth/logout", {}, undefined, token),
  createDuel: (token: string) => post<DuelView>("/api/duels", {}, undefined, token),
  duel: (code: string, token?: string) => get<DuelView>(`/api/duels/${encodeURIComponent(code)}`, token),
  myDuels: (token: string) => get<DuelView[]>("/api/duels/mine", token),
  submitDuel: (code: string, answers: { id: string; scam: boolean | null; ms: number }[], token: string) =>
    post<DuelView>(`/api/duels/${encodeURIComponent(code)}/submit`, { answers }, undefined, token),
  quiz: (topic: string, lang: Lang, count = 5) => post<GenQuiz>("/api/quiz/generate", { topic, lang, count }, 40000),
  createRoom: () => post<{ code: string; host_key: string }>("/api/challenge/rooms", {}),
};

export function wsUrl(code: string): string {
  const base = API_BASE || window.location.origin;
  const u = new URL(base);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = `/ws/challenge/${encodeURIComponent(code)}`;
  return u.toString();
}

export interface LivePlayer { id: string; name: string; score: number; rank: number; host: boolean }
export interface LiveState {
  code: string; state: "lobby" | "question" | "reveal" | "finished"; index: number; total: number; duration: number;
  players: LivePlayer[]; answered: number; remaining_ms: number;
  you: { is_host: boolean; answered: boolean; points: number | null | undefined };
  question: I18n | null; reveal: { scam: boolean; explain: I18n; last: boolean } | null;
}

/** Live rooms over plain HTTP (polling), so they work on serverless hosting too. */
export const liveApi = {
  create: () => post<{ code: string; host_key: string }>("/api/live", {}),
  join: (code: string, name: string, host_key?: string) =>
    post<{ player_id: string; is_host: boolean; code: string }>(`/api/live/${encodeURIComponent(code)}/join`, { name, host_key }),
  state: (code: string, player: string) =>
    request<LiveState>(`/api/live/${encodeURIComponent(code)}?player=${encodeURIComponent(player)}`, undefined, 8000),
  next: (code: string, player_id: string) => post<LiveState>(`/api/live/${encodeURIComponent(code)}/next`, { player_id }),
  answer: (code: string, player_id: string, scam: boolean) =>
    post<{ points: number }>(`/api/live/${encodeURIComponent(code)}/answer`, { player_id, scam }),
};
