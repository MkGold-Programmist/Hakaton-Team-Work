// Backend client. Every call has a timeout so the UI falls back to offline mode quickly.
import type { BestScores, CyberIQ, Lang, ScanResult } from "../types";

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const API_BASE = (env?.VITE_API_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit, timeoutMs = 6000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API_BASE + path, {
      ...init,
      signal: ctrl.signal,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
    if (!res.ok) throw new Error(`${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const post = <T>(path: string, body: unknown, timeoutMs?: number) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) }, timeoutMs);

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
  async health(): Promise<Health | null> {
    try {
      const h = await request<Health>("/api/health", undefined, 2000);
      return h.status === "ok" ? h : null;
    } catch {
      return null;
    }
  },
  scan: (text: string, lang: Lang) => post<ScanResult>("/api/scan", { text, lang }, 15000),
  submit: (kind: "simulation" | "incident" | "academy" | "blitz" | "call", body: Record<string, unknown>) =>
    post<{ score: number; progress: Progress }>(`/api/${kind}/submit`, body),
  player: (nickname: string) => post<Progress & { nickname: string }>("/api/players", { nickname }),
  leaderboard: () => request<BoardRow[]>("/api/leaderboard"),
  intel: () => request<IntelStats>("/api/intel/stats"),
  createRoom: () => post<{ code: string; host_key: string }>("/api/challenge/rooms", {}),
};

export function wsUrl(code: string): string {
  const base = API_BASE || window.location.origin;
  const u = new URL(base);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = `/ws/challenge/${encodeURIComponent(code)}`;
  return u.toString();
}
