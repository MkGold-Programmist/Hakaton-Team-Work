// Local persistence. Browser storage can be missing or throw (private mode, sandboxed frames),
// so every access is guarded and falls back to memory.
import type { BestScores, Lang, Module, Verdict } from "../types";

const KEY = "cyberguard-tj:v1";
const memory: Record<string, string> = {};

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return memory[KEY] ?? null;
  }
}
function write(value: string) {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    memory[KEY] = value;
  }
}

export interface ScanLog { verdict: Verdict; categories: string[]; day: string }
export interface LocalRun { nickname: string; module: Module; score: number }

export interface Saved {
  lang: Lang;
  nickname: string;
  best: BestScores;
  scans: ScanLog[];
  runs: LocalRun[];
  /** Best round score in «Spot the scam» (local only, not part of Cyber IQ). */
  hunt: number;
  /** Colour theme: follow the OS or force light/dark. */
  theme: Theme;
  /** Index in PLAYER_AVATARS. */
  avatar: number;
}

export type Theme = "auto" | "light" | "dark";

const DEFAULT: Saved = { lang: "ru", nickname: "", best: {}, scans: [], runs: [], hunt: 0, theme: "auto", avatar: 0 };

export function load(): Saved {
  try {
    const raw = read();
    return raw ? { ...DEFAULT, ...JSON.parse(raw) } : { ...DEFAULT };
  } catch {
    return { ...DEFAULT };
  }
}

export function save(s: Saved) {
  write(JSON.stringify({ ...s, scans: s.scans.slice(-500), runs: s.runs.slice(-200) }));
}

export function mergeBest(best: BestScores, module: Module, itemId: string, score: number): BestScores {
  const prev = best[module]?.[itemId] ?? 0;
  return { ...best, [module]: { ...(best[module] ?? {}), [itemId]: Math.max(prev, score) } };
}
