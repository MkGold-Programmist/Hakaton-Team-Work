// Общее состояние для всех страниц: игрок, прогресс, онлайн/офлайн.
import { createContext, useContext } from "react";
import type { BestScores, Module, ScanResult } from "./types";
import type { ScanLog } from "./lib/store";

export type Page = "home" | "scan" | "sim" | "lab" | "academy" | "challenge" | "intel" | "hunt" | "call" | "story" | "rogues" | "trainers" | "help" | "widget";

export interface AppState {
  online: boolean;
  engines: ScanResult["engines"] | null;
  nickname: string;
  setNickname: (n: string) => void;
  best: BestScores;
  scans: ScanLog[];
  record: (module: Module, itemId: string, score: number, serverBody?: Record<string, unknown>) => void;
  logScan: (r: ScanResult) => void;
  huntBest: number;
  avatar: number;
  setAvatar: (i: number) => void;
  recordHunt: (score: number) => void;
  go: (p: Page) => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("AppContext missing");
  return ctx;
}
