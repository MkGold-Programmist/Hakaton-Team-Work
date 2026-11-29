// CYBERGUARD TJ widget: a light 4:3 checker other sites can embed (see public/embed.js).
// Plain TypeScript, no React, and only the scanner's rules: it loads fast inside any page.
// Text is checked by the server when it answers, otherwise right here in the browser.
// A photo: a QR code is read locally; a screenshot's text is read by the server (Gemini).
import "./widget.css";
import { api, ApiError } from "../lib/api";
import { scanOffline } from "../lib/analyzer";
import { toJpegBase64 } from "../lib/image";
import { tone, xray } from "../lib/xray";
import type { Lang, ScanResult } from "../types";

type Dict = Record<string, string>;
const T: Record<Lang, Dict> = {
  ru: {
    title: "Проверка сообщения", ph: "Вставьте SMS, сообщение или ссылку…", check: "Проверить", photo: "Фото",
    checking: "Проверяю…", reading: "Читаю фото…", safe: "Признаков обмана нет", suspicious: "Подозрительно",
    dangerous: "Похоже на мошенничество", risk: "Риск", signs: "Что насторожило", again: "Проверить другое",
    more: "Подробнее", privacy: "Текст не сохраняется", site: "Открыть сайт",
    adv_safe: "Если сообщение неожиданное — проверьте через официальный номер.",
    adv_suspicious: "Не переходите по ссылкам и не отвечайте. Свяжитесь с организацией сами.",
    adv_dangerous: "Не переходите, не звоните и не платите. Если ввели данные — сразу звоните в банк по номеру на карте.",
    shot_server: "Фото с текстом проверяет сервер, а он сейчас недоступен. Вставьте текст вручную.",
    shot_empty: "На фото нет текста. Попробуйте более чёткий скриншот.", err: "Не получилось. Попробуйте ещё раз.",
    offline: "без интернета", tap: "Нажмите на подчёркнутое слово",
  },
  tg: {
    title: "Санҷиши паём", ph: "SMS, паём ё истинодро гузоред…", check: "Санҷидан", photo: "Акс",
    checking: "Месанҷам…", reading: "Аксро мехонам…", safe: "Нишонаҳои фиреб нест", suspicious: "Шубҳанок",
    dangerous: "Ба фиреб монанд аст", risk: "Хатар", signs: "Чӣ шубҳа овард", again: "Дигарашро санҷидан",
    more: "Муфассал", privacy: "Матн нигоҳ дошта намешавад", site: "Кушодани сомона",
    adv_safe: "Агар паём ногаҳонӣ бошад — бо рақами расмӣ санҷед.",
    adv_suspicious: "Ба истинодҳо нагузаред ва ҷавоб надиҳед. Худатон бо ташкилот тамос гиред.",
    adv_dangerous: "Нагузаред, занг назанед ва пул надиҳед. Агар маълумот ворид кардед — фавран ба бонк занг занед.",
    shot_server: "Акси матндорро сервер месанҷад, вале ҳоло дастрас нест. Матнро дастӣ гузоред.",
    shot_empty: "Дар акс матн нест. Скриншоти равшантар кӯшиш кунед.", err: "Нашуд. Боз кӯшиш кунед.",
    offline: "бе интернет", tap: "Ба калимаи хаттдор пахш кунед",
  },
  en: {
    title: "Message check", ph: "Paste an SMS, a message or a link…", check: "Check", photo: "Photo",
    checking: "Checking…", reading: "Reading the photo…", safe: "No signs of a scam", suspicious: "Suspicious",
    dangerous: "Looks like a scam", risk: "Risk", signs: "What raised concern", again: "Check another",
    more: "Details", privacy: "Text is not stored", site: "Open the site",
    adv_safe: "If it was unexpected, check via the official number.",
    adv_suspicious: "Don't click or reply. Contact the organisation yourself.",
    adv_dangerous: "Don't click, call back or pay. If you entered details, call your bank using the number on the card.",
    shot_server: "Photos with text are read by the server, which is unavailable now. Paste the text instead.",
    shot_empty: "No text found in the photo. Try a sharper screenshot.", err: "Something failed. Try again.",
    offline: "offline", tap: "Tap an underlined word",
  },
};

const params = new URLSearchParams(location.search);
let lang: Lang = (["ru", "tg", "en"].includes(params.get("lang") ?? "") ? params.get("lang") : "ru") as Lang;
const theme = params.get("theme");
if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
document.documentElement.lang = lang;

const root = document.getElementById("w")!;
const t = (k: string) => T[lang][k] ?? T.ru[k] ?? k;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const SITE = `${location.origin}/`;

const ICON = {
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  safe: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
  suspicious: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  dangerous: '<path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z"/><path d="M12 8v5M12 16h.01"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
};
const icon = (n: keyof typeof ICON, s = 18) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

let draft = "";
let online = true;

function header() {
  return `<header class="w-head">
    <span class="w-logo">${icon("shield", 20)}</span>
    <div class="w-title"><b>CYBERGUARD <i>TJ</i></b><small>${t("title")}${online ? "" : ` · ${t("offline")}`}</small></div>
    <div class="w-lang" role="group" aria-label="Language">${(["tg", "ru", "en"] as Lang[])
      .map((l) => `<button data-lang="${l}" class="${l === lang ? "on" : ""}" aria-pressed="${l === lang}">${l === "tg" ? "ТҶ" : l.toUpperCase()}</button>`).join("")}</div>
  </header>`;
}

function renderInput(note = "") {
  root.innerHTML = `${header()}
  <main class="w-body">
    <label class="w-sr" for="w-text">${t("ph")}</label>
    <textarea id="w-text" placeholder="${t("ph")}" maxlength="4000">${esc(draft)}</textarea>
    ${note ? `<p class="w-note">${esc(note)}</p>` : ""}
    <div class="w-row">
      <button class="w-btn ghost" id="w-photo">${icon("image")} ${t("photo")}</button>
      <input type="file" id="w-file" accept="image/*" hidden>
      <button class="w-btn primary" id="w-check" ${draft.trim() ? "" : "disabled"}>${t("check")}</button>
    </div>
  </main>
  <footer class="w-foot"><span>🔒 ${t("privacy")}</span><a href="${SITE}" target="_blank" rel="noopener">${t("site")} ${icon("out", 13)}</a></footer>`;
  const ta = root.querySelector<HTMLTextAreaElement>("#w-text")!;
  const btn = root.querySelector<HTMLButtonElement>("#w-check")!;
  ta.addEventListener("input", () => { draft = ta.value; btn.disabled = !draft.trim(); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) check(draft); });
  btn.addEventListener("click", () => check(draft));
  const file = root.querySelector<HTMLInputElement>("#w-file")!;
  root.querySelector("#w-photo")!.addEventListener("click", () => file.click());
  file.addEventListener("change", () => { const f = file.files?.[0]; if (f) photo(f); file.value = ""; });
}

function renderBusy(label: string) {
  root.innerHTML = `${header()}<main class="w-body w-center"><span class="w-spin" aria-hidden="true"></span><p>${label}</p></main>`;
}

function renderResult(r: ScanResult, text: string) {
  const v = r.verdict;
  const marks = xray(text, lang).map((s) => {
    const k = tone(s.hits);
    if (!k) return esc(s.text);
    const why = s.hits.map((h) => h.title).join(" · ");
    return `<button class="w-mark m-${k}" data-why="${esc(why)}" title="${esc(why)}">${esc(s.text)}</button>`;
  }).join("");
  const signs = r.findings.filter((f) => f.weight > 0).slice(0, 3);
  root.innerHTML = `${header()}
  <main class="w-body">
    <div class="w-verdict v-${v}">
      <span class="w-vi">${icon(v, 24)}</span>
      <div><b>${t(v)}</b><div class="w-bar"><i style="width:${r.score}%"></i></div></div>
      <em>${r.score}<small>/100</small></em>
    </div>
    <div class="w-text">${marks}</div>
    <p class="w-why" id="w-why">${signs.length ? `${t("signs")}: ${signs.map((f) => esc(f.title)).join(" · ")}` : t(`adv_${v}`)}</p>
    ${signs.length ? `<p class="w-adv">${t(`adv_${v}`)}</p>` : ""}
    <div class="w-row">
      <button class="w-btn ghost" id="w-again">${t("again")}</button>
      <a class="w-btn primary" href="${SITE}#scan" target="_blank" rel="noopener">${t("more")} ${icon("out", 14)}</a>
    </div>
  </main>`;
  root.querySelector("#w-again")!.addEventListener("click", () => { draft = ""; renderInput(); });
  root.querySelectorAll<HTMLButtonElement>(".w-mark").forEach((b) =>
    b.addEventListener("click", () => { root.querySelector("#w-why")!.textContent = b.dataset.why ?? ""; }));
  // Let the host page react if it wants to (e.g. show its own banner). Only the verdict leaves the widget.
  try { parent.postMessage({ type: "cyberguard:verdict", verdict: v, score: r.score }, "*"); } catch { /* not embedded */ }
}

async function check(value: string) {
  const text = value.trim().slice(0, 4000);
  if (!text) return;
  renderBusy(t("checking"));
  let r: ScanResult;
  try {
    r = await api.scan(text, lang);
    online = true;
  } catch {
    r = scanOffline(text, lang); // no server: the same rules, right here
    online = false;
  }
  renderResult(r, text);
}

async function readQr(file: File): Promise<string | null> {
  const D = (window as unknown as { BarcodeDetector?: new (o: object) => { detect(s: ImageBitmapSource): Promise<{ rawValue: string }[]> } }).BarcodeDetector;
  if (!D) return null;
  try { return (await new D({ formats: ["qr_code"] }).detect(await createImageBitmap(file)))[0]?.rawValue ?? null; } catch { return null; }
}

async function photo(file: File) {
  const qr = await readQr(file);
  if (qr) { draft = qr; return check(qr); }
  renderBusy(t("reading"));
  try {
    const img = await toJpegBase64(file);
    const { text, result } = await api.scanImage(img.base64, img.mime, lang);
    draft = text;
    renderResult(result, text);
  } catch (e) {
    renderInput((e as ApiError).status === 422 ? t("shot_empty") : t("shot_server"));
  }
}

root.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-lang]");
  if (!b) return;
  lang = b.dataset.lang as Lang;
  document.documentElement.lang = lang;
  const ta = root.querySelector<HTMLTextAreaElement>("#w-text");
  if (ta) draft = ta.value;
  if (root.querySelector(".w-verdict") && draft) check(draft); else renderInput();
});

// Text handed over in the address (from the site or a share): /widget.html?text=…
const pre = params.get("text");
if (pre) { draft = pre; check(pre); } else renderInput();
