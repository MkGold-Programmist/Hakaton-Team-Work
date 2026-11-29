import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import AOS from "aos";
import { AppContext, type AppState, type Page } from "./appContext";
import { DICTS, LangContext, type TKey } from "./i18n";
import { api } from "./lib/api";
import { handoff } from "./lib/handoff";
import { takeShared } from "./lib/pwa";
import { load, mergeBest, save, type Saved, type Theme } from "./lib/store";
import type { BestScores, Lang, Module, ScanResult } from "./types";
import Home from "./pages/Home";
import Scanner from "./pages/Scanner";
import Assistant from "./components/Assistant";
// Pages load on demand (code splitting): the first screen downloads only Home and the scanner.
const Simulator = lazy(() => import("./pages/Simulator"));
const IncidentLab = lazy(() => import("./pages/IncidentLab"));
const Academy = lazy(() => import("./pages/Academy"));
const Challenge = lazy(() => import("./pages/Challenge"));
const Intel = lazy(() => import("./pages/Intel"));
const Hunt = lazy(() => import("./pages/Hunt"));
const CallPage = lazy(() => import("./pages/Call"));
const Story = lazy(() => import("./pages/Story"));
const Rogues = lazy(() => import("./pages/Rogues"));
const Trainers = lazy(() => import("./pages/Trainers"));
const Help = lazy(() => import("./pages/Help"));
const Widget = lazy(() => import("./pages/Widget"));

import { Icon, type IconName } from "./components/Icon";

const PAGES: { id: Page; key: TKey; icon: IconName }[] = [
  { id: "home", key: "nav_home", icon: "home" },
  { id: "scan", key: "nav_scan", icon: "scan" },
  { id: "hunt", key: "nav_hunt", icon: "hunt" },
  { id: "call", key: "nav_call", icon: "call" },
  { id: "sim", key: "nav_sim", icon: "sim" },
  { id: "lab", key: "nav_lab", icon: "lab" },
  { id: "academy", key: "nav_academy", icon: "academy" },
  { id: "challenge", key: "nav_challenge", icon: "challenge" },
  { id: "intel", key: "nav_intel", icon: "intel" },
  { id: "story", key: "nav_story", icon: "flag" },
  { id: "trainers", key: "nav_trainers", icon: "bolt" },
  { id: "rogues", key: "nav_rogues", icon: "shield" },
  { id: "help", key: "nav_help", icon: "lab" },
  { id: "widget", key: "nav_widget", icon: "widget" },
];

// Shared from another app (PWA share_target: SMS → Share → CYBERGUARD): open the scanner with that text.
const shared = takeShared();
if (shared) handoff.put(shared);

// Phones get the five most used sections; the rest are one tap away on the home screen.
const MOBILE: Page[] = ["home", "scan", "story", "trainers", "challenge"];
// Short top menu: the trainers live in one hub page.
const NAV: Page[] = ["scan", "story", "trainers", "rogues", "academy", "challenge"];
const IN_TRAINERS: Page[] = ["hunt", "call", "sim", "lab"];
const navActive = (id: Page, page: Page) => id === page || (id === "trainers" && IN_TRAINERS.includes(page));

const THEMES: { id: Theme; icon: IconName; key: TKey }[] = [
  { id: "light", icon: "sun", key: "theme_light" },
  { id: "auto", icon: "auto", key: "theme_auto" },
  { id: "dark", icon: "moon", key: "theme_dark" },
];

const pageFromHash = (): Page => {
  const h = window.location.hash.replace("#", "").split("?")[0] as Page; // "#challenge?duel=ABC123"
  return PAGES.some((p) => p.id === h) ? h : "home";
};

function unionBest(a: BestScores, b: BestScores): BestScores {
  let out = a;
  for (const [m, items] of Object.entries(b) as [
    Module,
    Record<string, number>
  ][]) {
    for (const [id, s] of Object.entries(items)) out = mergeBest(out, m, id, s);
  }
  return out;
}

export default function App() {
  const [saved, setSaved] = useState<Saved>(() => load());
  const [page, setPage] = useState<Page>(pageFromHash);
  const [engines, setEngines] = useState<ScanResult["engines"] | null>(null);
  const [checked, setChecked] = useState(false); // the first health check has finished
  const [stripHidden, setStripHidden] = useState(false);
  const lang = saved.lang;
  const t = (k: TKey) => DICTS[lang][k];

  useEffect(() => save(saved), [saved]);
  // Theme: "auto" leaves it to prefers-color-scheme; light/dark are forced through data-theme.
  useEffect(() => {
    const root = document.documentElement;
    if (saved.theme === "auto") delete root.dataset.theme;
    else root.dataset.theme = saved.theme;
  }, [saved.theme]);
  useEffect(() => {
    document.documentElement.lang = lang === "tg" ? "tg" : lang;
  }, [lang]);
  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Detect the backend once, then re-check every 30 s (it may be started mid-demo).
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const h = await api.health();
      if (alive) {
        setEngines(h ? h.engines : null);
        setChecked(true);
      }
    };
    check();
    // Re-check every 30 s, but not while the tab is hidden (saves battery and serverless invocations).
    const id = setInterval(() => { if (document.visibilityState === "visible") check(); }, 30000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  const online = engines !== null;

  // Pull server progress for this nickname when we come onl  ine.
  useEffect(() => {
    if (!online || !saved.nickname) return;
    api
      .player(saved.nickname)
      .then((p) => setSaved((s) => ({ ...s, best: unionBest(s.best, p.best) })))
      .catch(() => undefined);
  }, [online, saved.nickname]);

  useEffect(() => {
    const id = window.setTimeout(() => AOS.refreshHard(), 80);
    return () => window.clearTimeout(id);
  }, [page]);

  const go = useCallback((p: Page) => {
    window.location.hash = p === "home" ? "" : p;
    setPage(p);
    window.scrollTo({ top: 0 });
  }, []);

  const record = useCallback<AppState["record"]>(
    (module, itemId, score, serverBody) => {
      setSaved((s) => ({
        ...s,
        best: mergeBest(s.best, module, itemId, score),
        runs: s.nickname
          ? [...s.runs, { nickname: s.nickname, module, score }]
          : s.runs,
      }));
      if (online && saved.nickname && serverBody) {
        api
          .submit(module, { nickname: saved.nickname, ...serverBody })
          .then((r) =>
            setSaved((s) => ({
              ...s,
              best: unionBest(s.best, r.progress.best),
            }))
          )
          .catch(() => undefined);
      }
    },
    [online, saved.nickname]
  );

  const logScan = useCallback((r: ScanResult) => {
    setSaved((s) => ({
      ...s,
      scans: [
        ...s.scans,
        {
          verdict: r.verdict,
          categories: r.categories,
          day: new Date().toISOString().slice(0, 10),
        },
      ],
    }));
  }, []);

  const ctx = useMemo<AppState>(
    () => ({
      online,
      engines,
      nickname: saved.nickname,
      best: saved.best,
      scans: saved.scans,
      setNickname: (n) => setSaved((s) => ({ ...s, nickname: n })),
      record,
      logScan,
      go,
      huntBest: saved.hunt,
      avatar: saved.avatar,
      setAvatar: (i) => setSaved((s) => ({ ...s, avatar: i })),
      recordHunt: (score) =>
        setSaved((s) => ({ ...s, hunt: Math.max(s.hunt, score) })),
    }),
    [
      online,
      engines,
      saved.nickname,
      saved.best,
      saved.scans,
      saved.hunt,
      saved.avatar,
      record,
      logScan,
      go,
    ]
  );

  const setLang = (l: Lang) => setSaved((s) => ({ ...s, lang: l }));

  return (
    <LangContext.Provider value={lang}>
      <AppContext.Provider value={ctx}>
        <div className="shell">
          <header className="topbar">
            <button
              className="brand"
              onClick={() => go("home")}
              aria-label="CYBERGUARD TJ"
            >
              <span className="brand-mark" aria-hidden>
                <svg viewBox="0 0 32 32" width="32" height="32">
                  <path
                    d="M16 2 4 6.5v8.2c0 7.6 5.1 13.2 12 15.3 6.9-2.1 12-7.7 12-15.3V6.5L16 2Z"
                    fill="var(--accent)"
                  />
                  <path
                    d="m10.5 16 4 4 7-8"
                    fill="none"
                    stroke="var(--accent-ink)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="brand-text">
                CYBERGUARD <b>TJ</b>
              </span>
            </button>
            <nav className="topnav" aria-label="main">
              {NAV.map((id) => PAGES.find((p) => p.id === id)!).map((p) => (
                <button
                  key={p.id}
                  className={navActive(p.id, page) ? "active" : ""}
                  aria-current={navActive(p.id, page) ? "page" : undefined}
                  onClick={() => go(p.id)}
                >
                  <Icon name={p.icon} size={17} />
                  {t(p.key)}
                </button>
              ))}
            </nav>
            <div className="topbar-right">
              <span
                className={`status ${online ? "on" : checked ? "off" : "wait"}`}
                title={online ? t("online") : t("offline_hint")}
              >
                <i />
                {online ? t("online") : checked ? t("offline") : t("connecting")}
              </span>
              <div
                className="seg theme-switch"
                role="group"
                aria-label={t("theme")}
              >
                {THEMES.map((th) => (
                  <button
                    key={th.id}
                    className={saved.theme === th.id ? "active" : ""}
                    onClick={() => setSaved((s) => ({ ...s, theme: th.id }))}
                    title={t(th.key)}
                    aria-label={t(th.key)}
                    aria-pressed={saved.theme === th.id}
                  >
                    <Icon name={th.icon} size={16} />
                  </button>
                ))}
              </div>
              <div className="seg langs" role="group" aria-label="language">
                {(["tg", "ru", "en"] as Lang[]).map((l) => (
                  <button
                    key={l}
                    className={l === lang ? "active" : ""}
                    onClick={() => setLang(l)}
                  >
                    {l === "tg" ? "ТҶ" : l.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </header>

          {!online && checked && !stripHidden && (
            <div className="offline-strip" role="status">
              <span>{t("offline_short")}</span>
              <button className="link" onClick={() => setStripHidden(true)}>
                {t("hide")}
              </button>
            </div>
          )}
          <main className="content">
            <Suspense fallback={<div className="page-loading" aria-busy="true"><span className="spinner" /></div>}>
            {page === "home" && <Home />}
            {page === "scan" && <Scanner />}
            {page === "sim" && <Simulator />}
            {page === "lab" && <IncidentLab />}
            {page === "academy" && <Academy />}
            {page === "challenge" && <Challenge />}
            {page === "intel" && <Intel />}
            {page === "hunt" && <Hunt />}
            {page === "call" && <CallPage />}
            {page === "story" && <Story />}
            {page === "rogues" && <Rogues />}
            {page === "trainers" && <Trainers />}
            {page === "help" && <Help />}
            {page === "widget" && <Widget />}
            </Suspense>
          </main>

          <Assistant />

          <nav className="bottomnav" aria-label="mobile">
            {MOBILE.map((id) => PAGES.find((p) => p.id === id)!).map((p) => (
              <button
                key={p.id}
                className={navActive(p.id, page) ? "active" : ""}
                onClick={() => go(p.id)}
              >
                <Icon name={p.icon} size={22} />
                <small>{t(p.key)}</small>
              </button>
            ))}
          </nav>
        </div>
      </AppContext.Provider>
    </LangContext.Provider>
  );
}
