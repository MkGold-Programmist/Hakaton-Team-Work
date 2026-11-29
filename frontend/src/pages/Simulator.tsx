import { useState } from "react";
import { useApp } from "../appContext";
import { handoff } from "../lib/handoff";
import { Dots, HowTo, PageHead } from "../components/ui";
import { Icon, type IconName } from "../components/Icon";
import { SCENARIOS, tr } from "../content";
import { useT, type TKey } from "../i18n";
import { scoreSimulation } from "../lib/scoring";
import type { Scenario } from "../types";

const CHANNEL_ICON: Record<string, IconName> = { sms: "mail", call: "call", telegram: "plane", whatsapp: "sim", chat: "sim" };

function Play({ sc, onExit }: { sc: Scenario; onExit: () => void }) {
  const { t, lang } = useT();
  const app = useApp();
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const step = sc.steps[stepIdx];
  const chosen = answers[stepIdx];
  const chosenOpt = step?.options.find((o) => o.id === chosen);

  function choose(id: string) {
    if (chosen) return;
    setAnswers((a) => { const n = [...a]; n[stepIdx] = id; return n; });
  }

  function next() {
    if (stepIdx + 1 < sc.steps.length) return setStepIdx(stepIdx + 1);
    const r = scoreSimulation(sc, answers);
    app.record("simulation", sc.id, r.score, { scenario_id: sc.id, answers });
    setDone(true);
  }

  if (done) {
    const r = scoreSimulation(sc, answers);
    return (
      <div className="card result-card">
        <div className={`big-score ${r.score === 100 ? "ok" : r.score >= 40 ? "mid" : "bad"}`}>{r.score}<small>/100</small></div>
        <h2>{tr(sc.title, lang)}</h2>
        <h3><Icon name="flag" size={18} /> {t("red_flags")}</h3>
        <ul className="flags">{sc.red_flags.map((f) => <li key={f.ru}>{tr(f, lang)}</li>)}</ul>
        <div className="row">
          <button className="btn" onClick={() => { setStepIdx(0); setAnswers([]); setDone(false); }}>{t("again")}</button>
          <button className="btn primary" onClick={onExit}>{t("back")}</button>
        </div>
      </div>
    );
  }

  // Show every message up to the current step so the conversation reads naturally.
  const history = sc.steps.slice(0, stepIdx + 1);

  return (
    <div className="sim-layout">
      <div className="phone">
        <div className="phone-top">
          <span className="ch"><Icon name={CHANNEL_ICON[sc.channel]} size={15} /> {t(`ch_${sc.channel}` as TKey)}</span>
          <b>{tr(sc.sender, lang)}</b>
        </div>
        <div className="phone-body">
          {history.map((s, i) => (
            <div key={i}>
              {s.messages.map((m, j) => <div key={j} className="bubble them">{tr(m.text, lang)}</div>)}
              {answers[i] && <div className="bubble me">{tr(s.options.find((o) => o.id === answers[i])!.text, lang)}</div>}
            </div>
          ))}
        </div>
        <div className="phone-foot">{t("sim_fictional")}</div>
      </div>

      <div className="card decision">
        <div className="decision-top">
          <button className="link" onClick={onExit}>← {t("back")}</button>
          <span>{t("step")} {stepIdx + 1} {t("of")} {sc.steps.length}</span>
        </div>
        <h2>{tr(step.question, lang)}</h2>
        <div className="options">
          {step.options.map((o, i) => {
            const state = !chosen ? "" : o.id === chosen ? (o.points === 100 ? "right" : o.points > 0 ? "partial" : "wrong") : o.points === 100 ? "reveal" : "dim";
            return (
              <button key={o.id} className={`option ${state}`} onClick={() => choose(o.id)} disabled={!!chosen}>
                <span className="opt-key">{String.fromCharCode(65 + i)}</span>{tr(o.text, lang)}
              </button>
            );
          })}
        </div>
        {chosenOpt && (
          <div className={`feedback ${chosenOpt.points === 100 ? "right" : chosenOpt.points > 0 ? "partial" : "wrong"}`}>
            <b>{chosenOpt.points === 100 ? "✅" : chosenOpt.points > 0 ? "🟡" : "❌"} +{chosenOpt.points} {t("points")}</b>
            <p>{tr(chosenOpt.feedback, lang)}</p>
            <button className="btn primary" onClick={next}>{stepIdx + 1 < sc.steps.length ? t("next") : t("finish")}</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Simulator() {
  const { t, lang } = useT();
  const app = useApp();
  // Opened from the story or the rogues gallery: start that item right away, «Back» returns there.
  const [start] = useState(() => handoff.takeItem("sim"));
  const [active, setActive] = useState<Scenario | null>(() => (start ? SCENARIOS.find((x) => x.id === start.id) ?? null : null));
  const exit = () => (start?.back ? app.go(start.back) : setActive(null));
  if (active) return <Play key={active.id} sc={active} onExit={exit} />;
  return (
    <div>
      <PageHead title={t("sim_title")} sub={t("sim_sub")} />
      <HowTo steps={t("help_sim")} />
      <div className="grid cards">
        {SCENARIOS.map((sc) => {
          const best = app.best.simulation?.[sc.id];
          return (
            <button key={sc.id} className="card scenario" onClick={() => setActive(sc)}>
              <div className="sc-top"><span className="ch"><Icon name={CHANNEL_ICON[sc.channel]} size={15} /> {t(`ch_${sc.channel}` as TKey)}</span><Dots n={sc.difficulty} of={3} /></div>
              <h3>{tr(sc.title, lang)}</h3>
              <p className="muted clamp">{tr(sc.steps[0].messages[0].text, lang)}</p>
              <div className="sc-foot">
                <span>{sc.steps.length} {t("step").toLowerCase()}</span>
                {best !== undefined ? <span className={`badge ${best === 100 ? "ok" : "mid"}`}>{t("best")}: {best}</span> : <span className="go">{t("start")} →</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
