// Главная: быстрая проверка, «Что случилось?», путь обучения.
import { useState } from "react";
import { useApp, type Page } from "../appContext";
import { Ring } from "../components/ui";
import { Icon, IconTile, type IconName } from "../components/Icon";
import { Avatar, Owl } from "../components/Avatar";
import { FAMILY, PLAYER_AVATARS } from "../data/characters";
import { XRayText } from "../components/XRay";
import { SCENARIOS, tr } from "../content";
import { useT, type TKey } from "../i18n";
import { handoff } from "../lib/handoff";
import { APK_URL } from "../lib/pwa";
import { cyberIQ } from "../lib/scoring";
import type { Module } from "../types";

const MODULES: Module[] = ["simulation", "incident", "academy", "call", "blitz"];
const DEMO = SCENARIOS.find((s) => s.id === "bank_sms") ?? SCENARIOS[0];

// Порядок обучения: проверить → найти самому → потренироваться → знать, что делать.
const PATH: { page: Page; n: 1 | 2 | 3 | 4; icon: IconName }[] = [
  { page: "scan", n: 1, icon: "scan" },
  { page: "hunt", n: 2, icon: "hunt" },
  { page: "call", n: 3, icon: "call" },
  { page: "lab", n: 4, icon: "lab" },
];

export default function Home() {
  const { t, lang } = useT();
  const app = useApp();
  const iq = cyberIQ(app.best);
  const [nick, setNick] = useState(app.nickname);
  const [draft, setDraft] = useState("");
  const valid = /^[\p{L}\p{N} ._-]{2,24}$/u.test(nick.trim());

  function check(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    handoff.put(draft);
    app.go("scan");
  }

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <h1>{t("home_h1")}</h1>
          <p className="lead">{t("home_lead")}</p>
          <form className="hero-form" onSubmit={check}>
            <label htmlFor="quick" className="sr-only">{t("scan_ph")}</label>
            <textarea id="quick" rows={3} value={draft} placeholder={t("scan_ph")} onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) check(e); }} />
            <button className="btn primary big" disabled={!draft.trim()}>{t("scan_btn")}</button>
          </form>
        </div>
        <figure className="hero-demo">
          <div className="sms">
            <div className="sms-from"><Icon name="mail" size={15} /> {tr(DEMO.sender, lang)}</div>
            <XRayText text={tr(DEMO.steps[0].messages[0].text, lang)} compact />
          </div>
          <figcaption>{t("home_demo")}. {t("xray_hint")}</figcaption>
        </figure>
      </section>

      <section className="sos" aria-labelledby="sos-h" data-aos="fade-up">
        <div className="sos-head">
          <Owl size={44} />
          <div>
            <h2 id="sos-h">{t("sos_title")}</h2>
            <p className="muted">{t("sos_sub")}</p>
          </div>
        </div>
        <div className="sos-grid">
          <button className="sos-tile" onClick={() => app.go("scan")}><IconTile name="mail" size={24} /><b>{t("sos_msg")}</b></button>
          <button className="sos-tile" onClick={() => window.dispatchEvent(new CustomEvent("assistant:ask", { detail: t("sos_call_q") }))}>
            <IconTile name="call" tone="warn" size={24} /><b>{t("sos_call")}</b>
          </button>
          <button className="sos-tile" onClick={() => { window.location.hash = "help?s=paid"; window.scrollTo({ top: 0 }); }}><IconTile name="lab" tone="bad" size={24} /><b>{t("sos_lost")}</b></button>
          <button className="sos-tile" onClick={() => app.go("story")}><IconTile name="flag" size={24} /><b>{t("sos_learn")}</b></button>
        </div>
      </section>

      <section className="app-banner" data-aos="fade-up">
        <img src="/icons/icon-192.png" alt="" width={56} height={56} />
        <div className="app-banner-text">
          <b>{t("app_title")}</b>
          <span>{t("app_sub")}</span>
        </div>
        <div className="app-banner-actions">
          <a className="btn primary" href={APK_URL} download><Icon name="arrow" size={17} style={{ transform: "rotate(90deg)" }} /> {t("app_dl")}</a>
          <button className="btn ghost" onClick={() => app.go("widget")}>{t("app_more")}</button>
        </div>
      </section>

      <section className="call-promo story-promo" data-aos="fade-up">
        <div className="promo-family" aria-hidden>
          {(["anor", "chinor", "bodom", "zardolu"] as const).map((h) => <Avatar key={h} look={FAMILY[h]} size={64} />)}
        </div>
        <div className="promo-copy">
          <span className="badge new">{t("call_new")}</span>
          <h2>{t("story_title")}</h2>
          <p>{t("story_sub")}</p>
          <button className="btn primary big" onClick={() => app.go("story")}>{t("start")} <Icon name="arrow" size={18} /></button>
        </div>
      </section>

      <section className="path" aria-labelledby="path-h" data-aos="fade-up">
        <h2 id="path-h">{t("home_path")}</h2>
        <ol>
          {PATH.map((p) => (
            <li key={p.page} data-aos="fade-up" data-aos-delay={p.n * 70}>
              <button className="path-step" onClick={() => app.go(p.page)}>
                <span className="path-top">
                  <IconTile name={p.icon} />
                  <span className="path-n" aria-hidden>{p.n}</span>
                </span>
                <span className="path-body">
                  <b>{t(`path${p.n}_t` as TKey)}</b>
                  <span>{t(`path${p.n}_d` as TKey)}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section className="me" data-aos="fade-up">
        <div className="card me-iq">
          <div className="me-ava"><Avatar look={PLAYER_AVATARS[app.avatar] ?? PLAYER_AVATARS[0]} size={92} /></div>
          <Ring value={iq.value} label={t("cyber_iq")} sub={t(`lvl_${iq.level}` as TKey)} size={132} />
          <div className="me-side">
            <form className="nick" onSubmit={(e) => { e.preventDefault(); if (valid) app.setNickname(nick.trim()); }}>
              <label htmlFor="nick">{app.nickname ? `${t("hello")}, ${app.nickname}!` : t("nickname")}</label>
              <div className="row">
                <input id="nick" value={nick} maxLength={24} placeholder={t("nickname_ph")} onChange={(e) => setNick(e.target.value)} />
                <button className="btn" disabled={!valid || nick.trim() === app.nickname}>{t("save")}</button>
              </div>
            </form>
            <div className="avatars" role="radiogroup" aria-label={t("avatar_pick")}>
              <span className="avatars-label">{t("avatar_pick")}</span>
              {PLAYER_AVATARS.map((look, i) => (
                <button key={i} role="radio" aria-checked={app.avatar === i} className={app.avatar === i ? "on" : ""} onClick={() => app.setAvatar(i)}>
                  <Avatar look={look} size={44} />
                </button>
              ))}
            </div>
            <ul className="iq-parts">
              {MODULES.map((m) => (
                <li key={m}><span>{t(`part_${m}` as TKey)}</span><div className="mini"><div style={{ width: `${iq.parts[m]}%` }} /></div><b>{iq.parts[m]}</b></li>
              ))}
            </ul>
            <p className="muted small">{t("iq_hint")}</p>
          </div>
        </div>
        <div className="more">
          <h2>{t("home_more")}</h2>
          <button className="more-item" onClick={() => app.go("sim")}><IconTile name="sim" size={19} /><span>{t("sim_title")}</span><Icon name="arrow" size={18} className="more-go" /></button>
          <button className="more-item" onClick={() => app.go("academy")}><IconTile name="academy" size={19} /><span>{t("ac_title")}</span><Icon name="arrow" size={18} className="more-go" /></button>
          <button className="more-item" onClick={() => app.go("challenge")}><IconTile name="challenge" size={19} /><span>{t("chg_title")}</span><Icon name="arrow" size={18} className="more-go" /></button>
          <button className="more-item" onClick={() => app.go("intel")}><IconTile name="intel" size={19} /><span>{t("intel_title")}</span><Icon name="arrow" size={18} className="more-go" /></button>
          <button className="more-item" onClick={() => app.go("widget")}><IconTile name="widget" size={19} /><span>{t("home_widget")}</span><Icon name="arrow" size={18} className="more-go" /></button>
        </div>
      </section>
    </div>
  );
}
