import { useState } from "react";
import { useApp } from "../appContext";
import { Ring } from "../components/ui";
import { useT, type TKey } from "../i18n";
import { cyberIQ } from "../lib/scoring";
import type { Module } from "../types";

const MODULES: Module[] = ["simulation", "incident", "academy", "blitz"];

export default function Home() {
  const { t } = useT();
  const app = useApp();
  const iq = cyberIQ(app.best);
  const [nick, setNick] = useState(app.nickname);
  const valid = /^[\p{L}\p{N} ._-]{2,24}$/u.test(nick.trim());

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">{t("tagline")}</span>
          <h1>CYBERGUARD <span>TJ</span></h1>
          <p className="lead">{t("slogan")}</p>
          <form className="nick" onSubmit={(e) => { e.preventDefault(); if (valid) app.setNickname(nick.trim()); }}>
            <label htmlFor="nick">{app.nickname ? `${t("hello")}, ${app.nickname}!` : t("nickname")}</label>
            <div className="row">
              <input id="nick" value={nick} maxLength={24} placeholder={t("nickname_ph")} onChange={(e) => setNick(e.target.value)} />
              <button className="btn" disabled={!valid || nick.trim() === app.nickname}>{t("save")}</button>
            </div>
          </form>
          {!app.online && <p className="note">{t("offline_hint")}</p>}
        </div>
        <div className="hero-iq card">
          <Ring value={iq.value} label={t("cyber_iq")} sub={t(`lvl_${iq.level}` as TKey)} size={150} />
          <ul className="iq-parts">
            {MODULES.map((m) => (
              <li key={m}><span>{t(`part_${m}` as TKey)}</span><div className="mini"><div style={{ width: `${iq.parts[m]}%` }} /></div><b>{iq.parts[m]}</b></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="pillars">
        <button className="pillar learn" onClick={() => app.go("academy")}>
          <span className="pill-icon">🎓</span><h3>{t("home_learn")}</h3><p>{t("home_learn_d")}</p><span className="go">{t("nav_academy")} →</span>
        </button>
        <button className="pillar detect" onClick={() => app.go("scan")}>
          <span className="pill-icon">🔍</span><h3>{t("home_detect")}</h3><p>{t("home_detect_d")}</p><span className="go">{t("nav_scan")} →</span>
        </button>
        <button className="pillar defend" onClick={() => app.go("sim")}>
          <span className="pill-icon">🛡️</span><h3>{t("home_defend")}</h3><p>{t("home_defend_d")}</p><span className="go">{t("nav_sim")} →</span>
        </button>
      </section>

      <section className="quick">
        <button className="card quick-item" onClick={() => app.go("lab")}><span>🚨</span>{t("lab_title")}</button>
        <button className="card quick-item" onClick={() => app.go("challenge")}><span>🏆</span>{t("chg_title")}</button>
        <button className="card quick-item" onClick={() => app.go("intel")}><span>📊</span>{t("intel_title")}</button>
      </section>
    </div>
  );
}
