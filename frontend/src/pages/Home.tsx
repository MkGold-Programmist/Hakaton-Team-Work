import { useState } from "react";
import { useApp, type Page } from "../appContext";
import { Ring } from "../components/ui";
import { Icon, IconTile, type IconName } from "../components/Icon";
import { XRayText } from "../components/XRay";
import { SCENARIOS, tr } from "../content";
import { useT, type TKey } from "../i18n";
import { handoff } from "../lib/handoff";
import { cyberIQ } from "../lib/scoring";
import type { Module } from "../types";

const MODULES: Module[] = ["simulation", "incident", "academy", "call", "blitz"];
const DEMO = SCENARIOS.find((s) => s.id === "bank_sms") ?? SCENARIOS[0];

// A real learning order: check → spot it yourself → practise → know what to do after.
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

      <section className="call-promo">
        <div className="promo-phone" aria-hidden>
          <div className="promo-ava"><Icon name="call" size={26} /></div>
          <span className="promo-name">{t("call_incoming")}</span>
        </div>
        <div className="promo-copy">
          <span className="badge new">{t("call_new")}</span>
          <h2>{t("home_call_t")}</h2>
          <p>{t("home_call_d")}</p>
          <button className="btn primary big" onClick={() => app.go("call")}>{t("call_start")}</button>
        </div>
      </section>

      <section className="path" aria-labelledby="path-h">
        <h2 id="path-h">{t("home_path")}</h2>
        <ol>
          {PATH.map((p) => (
            <li key={p.page}>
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

      <section className="me">
        <div className="card me-iq">
          <Ring value={iq.value} label={t("cyber_iq")} sub={t(`lvl_${iq.level}` as TKey)} size={132} />
          <div className="me-side">
            <form className="nick" onSubmit={(e) => { e.preventDefault(); if (valid) app.setNickname(nick.trim()); }}>
              <label htmlFor="nick">{app.nickname ? `${t("hello")}, ${app.nickname}!` : t("nickname")}</label>
              <div className="row">
                <input id="nick" value={nick} maxLength={24} placeholder={t("nickname_ph")} onChange={(e) => setNick(e.target.value)} />
                <button className="btn" disabled={!valid || nick.trim() === app.nickname}>{t("save")}</button>
              </div>
            </form>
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
        </div>
      </section>
    </div>
  );
}
