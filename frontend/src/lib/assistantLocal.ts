// Offline brain of the «Хирад» owl helper: used when the server or the AI is unavailable.
// A forwarded message is checked with the same rule engine as the scanner; questions are matched to the
// most common situations by keywords in all three languages.
import type { TKey } from "../i18n";
import type { Lang, ScanResult } from "../types";
import { scanOffline } from "./analyzer";

export type Action = "scan" | "hunt" | "call" | "sim" | "lab" | "academy" | "help";
export const ACTIONS: Action[] = ["scan", "hunt", "call", "sim", "lab", "academy", "help"];

interface Intent { key: TKey; words: string[]; actions: Action[] }

// Order matters: the most urgent situation wins.
const INTENTS: Intent[] = [
  { key: "as_paid", actions: ["help", "lab"], words: ["перевел", "перевёл", "перевела", "отправил деньги", "отправила деньги", "заплатил", "заплатила", "списали", "украли деньги", "пул фиристод", "пул гузарон", "пулро гирифт", "sent money", "paid", "transferred", "money was taken"] },
  { key: "as_hacked", actions: ["lab"], words: ["взлом", "взломали", "угнали", "чужой вход", "ҳак", "hacked", "stolen account", "someone logged"] },
  { key: "as_code", actions: ["call"], words: ["код", "смс", "sms", "cvv", "code", "пароль из"] },
  { key: "as_call", actions: ["call"], words: ["звон", "позвонил", "позвонили", "занг", "call", "calling", "служба безопасности"] },
  { key: "as_family", actions: ["academy"], words: ["мама", "папа", "родител", "бабуш", "дедуш", "модар", "падар", "волидайн", "бибӣ", "parents", "mom", "dad", "grandma", "family", "семья", "оила"] },
  { key: "as_job", actions: ["sim"], words: ["работа", "вакан", "заработ", "кор дар", "маош", "job", "vacancy", "salary"] },
  { key: "as_password", actions: ["academy"], words: ["пароль", "парол", "password", "2fa", "двухфактор", "дуқадам"] },
];

const URL_HINT = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(tj|ru|com|xyz|top|click|site|online|info|me)\b)/i;

/** Long text or text with a link reads like a forwarded message rather than a question. */
export function looksForwarded(text: string): boolean {
  return text.length >= 25 && (URL_HINT.test(text) || text.length >= 80 || text.includes("\n"));
}

export interface LocalAnswer { key?: TKey; actions: Action[]; scan?: ScanResult }

export function answerLocally(text: string, lang: Lang): LocalAnswer {
  if (looksForwarded(text)) {
    const scan = scanOffline(text, lang);
    if (scan.score >= 25 || scan.urls.length) return { scan, actions: ["scan"] };
  }
  const low = text.toLowerCase().replace(/ё/g, "е");
  const hit = INTENTS.find((i) => i.words.some((w) => low.includes(w.replace(/ё/g, "е"))));
  return hit ? { key: hit.key, actions: hit.actions } : { key: "as_default", actions: ["scan", "hunt"] };
}

export const VERDICT_KEY: Record<ScanResult["verdict"], TKey> = {
  safe: "as_v_safe",
  suspicious: "as_v_suspicious",
  dangerous: "as_v_dangerous",
};
