// «Входящий звонок» — a voice scam-call trainer. The phone rings, the "scammer" speaks (browser speech
// synthesis + subtitles), pressure grows every second, and the red "Hang up" button is always there.
// After the call: a debrief of the scammer's tricks and the point of no return.
// Scoring mirrors backend score_call(): the worst reply on the path.
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../appContext";
import { handoff } from "../lib/handoff";
import { Dots, HowTo, PageHead } from "../components/ui";
import { Icon } from "../components/Icon";
import { Avatar, type Look } from "../components/Avatar";
import { ROGUE_LOOKS } from "../data/characters";

// The friendly face the scammer shows on the caller screen (same masks as in «Faces of fraud»).
const CALLER_LOOK: Record<string, Look> = {
  bank_security: ROGUE_LOOKS.bank.mask,
  relative_police: ROGUE_LOOKS.police.mask,
  sim_operator: { ...ROGUE_LOOKS.bank.mask, bg: "#e6f2da", tie: "#0f7a4f", hair: "bun", hairColor: "#3a2618" },
};
import { CALLS, tr } from "../content";
import { useT } from "../i18n";
import { canSpeak, loadSound, ring, saveSound, speak } from "../lib/phone";
import { scoreCall } from "../lib/scoring";
import type { Call as CallT, CallBeat, CallOption } from "../types";

const CHARS_PER_SEC = 17; // subtitle speed, close to calm speech

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

const tone = (points: number) => (points >= 90 ? "right" : points >= 50 ? "partial" : "wrong");

/** A heart-rate line that beats faster as the pressure grows. */
function Pulse({ pressure }: { pressure: number }) {
  const { t } = useT();
  const bpm = Math.round(72 + pressure * 0.68);
  return (
    <div className="pulse" style={{ ["--beat" as string]: `${(60 / bpm).toFixed(2)}s` }}>
      <svg viewBox="0 0 120 30" aria-hidden preserveAspectRatio="none">
        <polyline points="0,15 30,15 36,15 40,4 45,27 50,9 54,15 120,15" />
      </svg>
      <span>{t("call_pulse")}: <b>{bpm}</b></span>
    </div>
  );
}

function Pressure({ value }: { value: number }) {
  const { t } = useT();
  return (
    <div className="pressure">
      <div className="pressure-head"><span>{t("call_pressure")}</span><b>{Math.round(value)}%</b></div>
      <div className="pressure-bar"><div style={{ width: `${value}%` }} className={value > 70 ? "hot" : value > 40 ? "warm" : "cool"} /></div>
    </div>
  );
}

function PhoneCall({ call, onExit }: { call: CallT; onExit: () => void }) {
  const { t, lang } = useT();
  const app = useApp();
  const beats = useMemo(() => new Map(call.beats.map((b) => [b.id, b])), [call]);
  const [phase, setPhase] = useState<"ring" | "talk" | "ended">("ring");
  const [declined, setDeclined] = useState(false);
  const [sound, setSound] = useState(loadSound);
  const [beatId, setBeatId] = useState<string>(call.start);
  const [answers, setAnswers] = useState<string[]>([]);
  const [chosen, setChosen] = useState<CallOption | null>(null);
  const [spoken, setSpoken] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [answeredAt, setAnsweredAt] = useState(0);
  const [beatAt, setBeatAt] = useState(0);
  const recorded = useRef(false);
  const now = useNow(phase === "talk");

  const beat = beats.get(beatId) as CallBeat;
  const line = beat.lines.map((l) => tr(l, lang)).join(" ");

  // Ringtone while ringing.
  useEffect(() => {
    if (phase !== "ring" || !sound) return;
    return ring();
  }, [phase, sound]);

  // Voice for each beat.
  useEffect(() => {
    if (phase !== "talk" || chosen) return;
    setSpoken(false);
    setSkipped(false);
    if (!sound) return;
    return speak(line, lang, () => setSpoken(true));
  }, [phase, beatId, chosen, sound, line, lang]);

  useEffect(() => () => { if (canSpeak()) window.speechSynthesis.cancel(); }, []);

  const typed = phase === "talk" ? Math.floor(((now - beatAt) / 1000) * CHARS_PER_SEC) : 0;
  const fullyShown = spoken || skipped || typed >= line.length;
  const pressure = phase !== "talk" ? 0 : chosen ? beat.pressure : Math.min(100, beat.pressure + ((now - beatAt) / 1000) * 1.2);

  function answer() {
    setPhase("talk");
    setAnsweredAt(Date.now());
    setBeatAt(Date.now());
  }

  function choose(opt: CallOption) {
    if (canSpeak()) window.speechSynthesis.cancel();
    const next = [...answers, opt.id];
    setAnswers(next);
    if (opt.id === "hangup") return finish(next);
    setChosen(opt);
  }

  function hangUp() {
    // While reading feedback the scammer is about to speak again: hanging up now = hanging up on the next beat.
    if (chosen) {
      if (chosen.next === null) return finish(answers);
      const nextBeat = beats.get(chosen.next)!;
      setBeatId(nextBeat.id);
      setChosen(null);
      return finish([...answers, "hangup"]);
    }
    choose(beat.options.find((o) => o.id === "hangup")!);
  }

  function goOn() {
    if (!chosen) return;
    if (chosen.next === null) return finish(answers);
    setBeatId(chosen.next);
    setChosen(null);
    setBeatAt(Date.now());
  }

  function finish(path: string[]) {
    if (canSpeak()) window.speechSynthesis.cancel();
    setAnswers(path);
    setChosen(null);
    setPhase("ended");
    if (!recorded.current) {
      recorded.current = true;
      const r = scoreCall(call, path);
      app.record("call", call.id, r.score, { call_id: call.id, answers: path });
    }
  }

  function toggleSound() {
    setSound((s) => {
      saveSound(!s);
      if (s && canSpeak()) window.speechSynthesis.cancel();
      return !s;
    });
  }

  const soundBtn = (
    <button className="btn ghost small-btn" onClick={toggleSound} aria-pressed={sound}>
      <Icon name={sound ? "volume" : "mute"} size={17} /> {sound ? t("call_sound_on") : t("call_sound_off")}
    </button>
  );

  /* ---------------- debrief ---------------- */
  if (phase === "ended") {
    const r = scoreCall(call, answers);
    return (
      <div className="call-debrief">
        <button className="link" onClick={onExit}>← {t("back")}</button>
        <div className="card result-card">
          <p className="muted">{t("call_end")} · {mmss(Date.now() - answeredAt)}</p>
          <div className={`big-score ${r.score >= 80 ? "ok" : r.score >= 40 ? "mid" : "bad"}`}>{r.score}<small>/100</small></div>
          <h2>{tr(call.title, lang)}</h2>
          {answers.length === 1 && answers[0] === "hangup" && <p className="note ok">{t("call_hung_early")}</p>}
          <p className="muted small">{t("call_score_hint")}</p>
        </div>

        <h2 className="section-h">{t("call_debrief")}</h2>
        <ol className="debrief">
          {r.path.map((step, i) => {
            const b = beats.get(step.beat)!;
            const o = b.options.find((x) => x.id === step.option)!;
            const ponr = r.point_of_no_return === step.beat;
            return (
              <li key={i} className={`d-${tone(step.points)} ${ponr ? "ponr" : ""}`}>
                <div className="d-scammer">
                  <span className="d-label">{t("call_tactic")}</span>
                  <b>{tr(b.tactic, lang)}</b>
                  <q>{tr(b.lines[0], lang)}</q>
                </div>
                <div className="d-you">
                  <span className="d-label">{t("call_you")} · {step.points}/100{ponr ? ` · ${t("call_ponr")}` : ""}</span>
                  <b>{tr(o.text, lang)}</b>
                  <p>{tr(o.feedback, lang)}</p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="card">
          <h3><Icon name="flag" size={18} /> {t("red_flags")}</h3>
          <ul className="flags">{call.red_flags.map((f) => <li key={f.ru}>{tr(f, lang)}</li>)}</ul>
          <div className="row" style={{ marginTop: "1rem" }}>
            <button className="btn primary" onClick={() => { recorded.current = false; setAnswers([]); setBeatId(call.start); setDeclined(false); setPhase("ring"); }}>{t("again")}</button>
            <button className="btn" onClick={onExit}>{t("back")}</button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- ringing ---------------- */
  if (phase === "ring") {
    return (
      <div className="call-wrap">
        <div className="call-top"><button className="link" onClick={onExit}>← {t("back")}</button>{soundBtn}</div>
        <div className="handset ringing">
          <p className="hs-status">{t("call_incoming")}</p>
          <div className="caller-ava" aria-hidden>{CALLER_LOOK[call.id] ? <Avatar look={CALLER_LOOK[call.id]} size={108} /> : <Icon name="call" size={42} />}</div>
          <h2 className="caller-name">{tr(call.caller, lang)}</h2>
          <p className="caller-num">{call.number}</p>
          <p className="spoof">⚠️ {t("call_spoof")}</p>
          {declined && <p className="note warn">{t("call_declined")}</p>}
          <div className="hs-actions">
            <button className="round decline" onClick={() => setDeclined(true)} aria-label={t("call_decline")}><span aria-hidden><Icon name="close" size={28} /></span>{t("call_decline")}</button>
            <button className="round accept" onClick={answer} aria-label={t("call_answer")}><span aria-hidden><Icon name="call" size={28} /></span>{t("call_answer")}</button>
          </div>
        </div>
        <p className="muted small center">{tr(call.briefing, lang)}</p>
      </div>
    );
  }

  /* ---------------- talking ---------------- */
  const replies = beat.options.filter((o) => o.id !== "hangup");
  return (
    <div className="call-wrap talking">
      <div className="call-top"><button className="link" onClick={onExit}>← {t("back")}</button>{soundBtn}</div>
      <div className="call-grid">
        <div className="handset">
          <div className="hs-head">
            <div className="caller-ava small" aria-hidden>{CALLER_LOOK[call.id] ? <Avatar look={CALLER_LOOK[call.id]} size={44} /> : <Icon name="call" size={20} />}</div>
            <div>
              <b>{tr(call.caller, lang)}</b>
              <span className="hs-timer">{mmss(now - answeredAt)}</span>
            </div>
          </div>
          <div className="subtitles" aria-live="polite">
            {chosen ? <p className="sub-you"><span>{t("call_you")}:</span> {tr(chosen.text, lang)}</p>
              : <p>{fullyShown ? line : line.slice(0, typed)}<span className="caret" aria-hidden /></p>}
          </div>
          <Pulse pressure={pressure} />
          <button className="round decline big-hang" onClick={hangUp}><span aria-hidden><Icon name="call" size={30} /></span>{t("call_hangup")}</button>
          {!canSpeak() && <p className="fine center">{t("call_no_voice")}</p>}
        </div>

        <div className="call-side">
          <Pressure value={pressure} />
          {!chosen ? (
            <div className="card">
              <h3>{t("call_reply")}</h3>
              {!fullyShown ? (
                <button className="btn" onClick={() => setSkipped(true)}>{t("call_skip")}</button>
              ) : (
                <div className="options">
                  {replies.map((o, i) => (
                    <button key={o.id} className="option" onClick={() => choose(o)}>
                      <span className="opt-key">{i + 1}</span><span>{tr(o.text, lang)}</span>
                    </button>
                  ))}
                  <button className="option hang-opt" onClick={hangUp}>
                    <span className="opt-key"><Icon name="call" size={15} /></span><span>{tr(beat.options.find((o) => o.id === "hangup")!.text, lang)}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className={`feedback ${tone(chosen.points)}`}>
              <span className="d-label">{t("call_tactic")}</span>
              <b>{tr(beat.tactic, lang)}</b>
              <p>{tr(chosen.feedback, lang)}</p>
              <div className="row">
                <button className="btn primary" onClick={goOn}>{chosen.next ? t("call_listen") : t("finish")}</button>
                {chosen.next && <button className="btn danger" onClick={hangUp}>{t("call_hangup")}</button>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CallPage() {
  const { t, lang } = useT();
  const app = useApp();
  // Opened from the story or the rogues gallery: start that item right away, «Back» returns there.
  const [start] = useState(() => handoff.takeItem("call"));
  const [active, setActive] = useState<CallT | null>(() => (start ? CALLS.find((x) => x.id === start.id) ?? null : null));
  const exit = () => (start?.back ? app.go(start.back) : setActive(null));
  if (active) return <PhoneCall key={active.id} call={active} onExit={exit} />;
  return (
    <div>
      <PageHead title={t("call_title")} sub={t("call_sub")} />
      <HowTo steps={t("help_call")} />
      <div className="grid cards">
        {CALLS.map((c) => {
          const best = app.best.call?.[c.id];
          return (
            <button key={c.id} className="card scenario call-card" onClick={() => setActive(c)}>
              <div className="sc-top"><span className="ch"><Icon name="call" size={15} /> {tr(c.caller, lang)}</span><Dots n={c.difficulty} of={3} /></div>
              <h3>{tr(c.title, lang)}</h3>
              <p className="muted clamp">{tr(c.briefing, lang)}</p>
              <div className="sc-foot">
                <span>{c.beats.length} {t("step").toLowerCase()}</span>
                {best !== undefined ? <span className={`badge ${best >= 80 ? "ok" : "mid"}`}>{t("best")}: {best}</span> : <span className="go">{t("call_start")}</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
