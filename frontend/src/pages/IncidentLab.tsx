import { useMemo, useState } from "react";
import { useApp } from "../appContext";
import { handoff } from "../lib/handoff";
import { HowTo, PageHead, shuffle } from "../components/ui";
import { Icon, IconTile } from "../components/Icon";
import { INCIDENTS, INCIDENT_SCORING, tr } from "../content";
import { useT, type TKey } from "../i18n";
import { scoreIncident } from "../lib/scoring";
import type { Incident } from "../types";

const START_THREAT = 75;

function Run({ inc, onExit }: { inc: Incident; onExit: () => void }) {
  const { t, lang } = useT();
  const app = useApp();
  const [taken, setTaken] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [seed] = useState(Math.random);
  const actions = useMemo(() => shuffle(inc.actions, seed), [inc, seed]);
  const r = scoreIncident(inc, taken, INCIDENT_SCORING);

  const threat = Math.max(0, Math.min(100, r.timeline.reduce((th, e) =>
    th + (e.kind === "critical" ? (e.on_time ? -16 : -9) : e.kind === "useful" ? -4 : 15), START_THREAT)));
  const allCritical = r.missed_critical.length === 0;

  function take(id: string) {
    if (finished || taken.includes(id)) return;
    setTaken((x) => [...x, id]);
  }
  function finish() {
    setFinished(true);
    app.record("incident", inc.id, r.score, { incident_id: inc.id, actions: taken });
  }

  return (
    <div>
      <div className="lab-top">
        <button className="link" onClick={onExit}>← {t("back")}</button>
        <h2>{tr(inc.title, lang)}</h2>
      </div>
      <div className="card briefing"><Icon name="lab" size={20} /> <span>{tr(inc.briefing, lang)}</span></div>

      <div className="threat card">
        <div className="threat-head"><span>{t("threat")}</span><b>{threat}%</b></div>
        <div className="threat-bar"><div style={{ width: `${threat}%` }} className={threat > 60 ? "hot" : threat > 30 ? "warm" : "cool"} /></div>
      </div>

      <div className="lab-grid">
        <div>
          <h3>{t("actions")}</h3>
          <p className="muted small">{t("lab_hint")}</p>
          <div className="actions">
            {actions.map((a) => {
              const used = taken.includes(a.id);
              return (
                <button key={a.id} className={`action ${used ? `used k-${a.kind}` : ""}`} disabled={used || finished} onClick={() => take(a.id)}>
                  {a.label[lang]}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <h3>{t("timeline")}</h3>
          {r.timeline.length === 0 && <p className="muted">—</p>}
          <ol className="timeline">
            {r.timeline.map((e) => {
              const a = inc.actions.find((x) => x.id === e.id)!;
              return (
                <li key={e.id} className={`k-${e.kind}`}>
                  <div className="tl-head">
                    <b>{tr(a.label, lang)}</b>
                    <span className="tag">{t(`kind_${e.kind}` as TKey)}{e.kind === "critical" && !e.on_time ? ` · ${t("late")}` : ""} · {e.points > 0 ? "+" : ""}{e.points}</span>
                  </div>
                  <p>{tr(a.explain, lang)}</p>
                </li>
              );
            })}
          </ol>
          {allCritical && !finished && <p className="note ok">✅ {t("all_critical")}</p>}
          {!finished && taken.length > 0 && <button className="btn primary" onClick={finish}>{t("finish")}</button>}
        </div>
      </div>

      {finished && (
        <div className="card result-card">
          <div className={`big-score ${r.score >= 80 ? "ok" : r.score >= 40 ? "mid" : "bad"}`}>{r.score}<small>/100</small></div>
          {r.missed_critical.length > 0 && (
            <>
              <h3>{t("missed")}</h3>
              <ul className="flags">{r.missed_critical.map((id) => <li key={id}>{tr(inc.actions.find((a) => a.id === id)!.label, lang)}</li>)}</ul>
            </>
          )}
          <p className="note">⚖️ {t("lab_rule")}</p>
          <div className="row">
            <button className="btn" onClick={() => { setTaken([]); setFinished(false); }}>{t("again")}</button>
            <button className="btn primary" onClick={onExit}>{t("back")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function IncidentLab() {
  const { t, lang } = useT();
  const app = useApp();
  // Opened from the story or the rogues gallery: start that item right away, «Back» returns there.
  const [start] = useState(() => handoff.takeItem("lab"));
  const [active, setActive] = useState<Incident | null>(() => (start ? INCIDENTS.find((x) => x.id === start.id) ?? null : null));
  const exit = () => (start?.back ? app.go(start.back) : setActive(null));
  if (active) return <Run key={active.id} inc={active} onExit={exit} />;
  return (
    <div>
      <PageHead title={t("lab_title")} sub={t("lab_sub")} />
      <HowTo steps={t("help_lab")} />
      <div className="grid cards two">
        {INCIDENTS.map((inc) => {
          const best = app.best.incident?.[inc.id];
          return (
            <button key={inc.id} className="card scenario incident" onClick={() => setActive(inc)}>
              <h3><IconTile name="lab" tone="bad" size={18} /> {tr(inc.title, lang)}</h3>
              <p className="muted">{tr(inc.briefing, lang)}</p>
              <div className="sc-foot">
                <span>{inc.actions.length} {t("actions").toLowerCase()}</span>
                {best !== undefined ? <span className={`badge ${best >= 80 ? "ok" : "mid"}`}>{t("best")}: {best}</span> : <span className="go">{t("start")} →</span>}
              </div>
            </button>
          );
        })}
      </div>
      <p className="note">⚖️ {t("lab_rule")}</p>
    </div>
  );
}
