import { useState } from "react";
import { useApp } from "../appContext";
import { HowTo, PageHead } from "../components/ui";
import { LESSONS, tr } from "../content";
import { useT } from "../i18n";
import { scoreQuiz } from "../lib/scoring";
import type { Lesson } from "../types";

function LessonView({ lesson, onExit }: { lesson: Lesson; onExit: () => void }) {
  const { t, lang } = useT();
  const app = useApp();
  const [mode, setMode] = useState<"read" | "quiz" | "done">("read");
  const [qi, setQi] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const q = lesson.quiz[qi];
  const picked = answers[qi];

  function pick(i: number) {
    if (picked !== undefined) return;
    setAnswers((a) => { const n = [...a]; n[qi] = i; return n; });
  }
  function next() {
    if (qi + 1 < lesson.quiz.length) return setQi(qi + 1);
    const r = scoreQuiz(lesson, answers);
    app.record("academy", lesson.id, r.score, { lesson_id: lesson.id, answers });
    setMode("done");
  }

  return (
    <div className="lesson">
      <button className="link" onClick={onExit}>← {t("back")}</button>
      <h1>{lesson.icon} {tr(lesson.title, lang)}</h1>

      {mode === "read" && (
        <div className="card">
          <h3>{t("key_points")}</h3>
          <ul className="points">{lesson.points.map((p) => <li key={p.ru}>{tr(p, lang)}</li>)}</ul>
          <button className="btn primary" onClick={() => setMode("quiz")}>{t("take_quiz")} →</button>
        </div>
      )}

      {mode === "quiz" && (
        <div className="card">
          <span className="muted">{t("question")} {qi + 1} {t("of")} {lesson.quiz.length}</span>
          <h2>{tr(q.q, lang)}</h2>
          <div className="options">
            {q.options.map((o, i) => {
              const state = picked === undefined ? "" : i === q.answer ? "right" : i === picked ? "wrong" : "dim";
              return <button key={i} className={`option ${state}`} onClick={() => pick(i)} disabled={picked !== undefined}>{tr(o, lang)}</button>;
            })}
          </div>
          {picked !== undefined && (
            <div className={`feedback ${picked === q.answer ? "right" : "wrong"}`}>
              <b>{picked === q.answer ? `✅ ${t("correct")}` : `❌ ${t("wrong")}`}</b>
              <p>{tr(q.explain, lang)}</p>
              <button className="btn primary" onClick={next}>{qi + 1 < lesson.quiz.length ? t("next") : t("finish")}</button>
            </div>
          )}
        </div>
      )}

      {mode === "done" && (() => {
        const r = scoreQuiz(lesson, answers);
        return (
          <div className="card result-card">
            <div className={`big-score ${r.score === 100 ? "ok" : r.score >= 50 ? "mid" : "bad"}`}>{r.score}<small>/100</small></div>
            <h3>{t("quiz_done")}</h3>
            <div className="row">
              <button className="btn" onClick={() => { setAnswers([]); setQi(0); setMode("quiz"); }}>{t("again")}</button>
              <button className="btn primary" onClick={onExit}>{t("back")}</button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

export default function Academy() {
  const { t, lang } = useT();
  const app = useApp();
  const [active, setActive] = useState<Lesson | null>(null);
  if (active) return <LessonView lesson={active} onExit={() => setActive(null)} />;
  const done = LESSONS.filter((l) => (app.best.academy?.[l.id] ?? 0) > 0).length;
  return (
    <div>
      <PageHead title={t("ac_title")} sub={t("ac_sub")}>
        <div className="progress-pill">{done}/{LESSONS.length}</div>
      </PageHead>
      <HowTo steps={t("help_ac")} />
      <div className="grid cards">
        {LESSONS.map((l, i) => {
          const best = app.best.academy?.[l.id];
          return (
            <button key={l.id} className="card scenario lesson-card" onClick={() => setActive(l)}>
              <div className="sc-top"><span className="lesson-icon">{l.icon}</span><span className="muted">{t("level")} {l.level}</span></div>
              <h3>{i + 1}. {tr(l.title, lang)}</h3>
              <p className="muted clamp">{tr(l.points[0], lang)}</p>
              <div className="sc-foot">
                <span>{l.quiz.length} {t("question").toLowerCase()}</span>
                {best !== undefined ? <span className={`badge ${best === 100 ? "ok" : "mid"}`}>{best}%</span> : <span className="go">{t("start")} →</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
