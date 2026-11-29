// Только правила сканера — чтобы лёгкий виджет не грузил весь контент.
import rulesJson from "../../shared/rules.json";
import type { I18n, Lang, RulesFile } from "./types";

export const RULES = rulesJson as unknown as RulesFile;

export function tr(obj: I18n | undefined, lang: Lang): string {
  if (!obj) return "";
  return obj[lang] || obj.ru || Object.values(obj)[0] || "";
}
