// Only the scanner's rules and the translation helper: small enough for the embeddable widget,
// which must not pull in lessons, scenarios or the site's texts.
import rulesJson from "../../shared/rules.json";
import type { I18n, Lang, RulesFile } from "./types";

export const RULES = rulesJson as unknown as RulesFile;

export function tr(obj: I18n | undefined, lang: Lang): string {
  if (!obj) return "";
  return obj[lang] || obj.ru || Object.values(obj)[0] || "";
}
