// Cyber Academy as a guided player: one idea per card with Khirad the owl, then a short quiz with
// instant feedback and a streak, then stars and the next lesson. Arrow keys flip the cards.
import { useEffect, useState } from "react";
import { useApp } from "../appContext";
import { Owl } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { Stars } from "../components/Stars";
import { HowTo, PageHead } from "../components/ui";
import { LESSONS, tr } from "../content";
import { useT } from "../i18n";
import { scoreQuiz } from "../lib/scoring";
import type { I18n, Lesson } from "../types";
import { api } from "../lib/api";

const starsOf = (score?: number) => (score === undefined ? 0 : score >= 100 ? 3 : score >= 67 ? 2 : score >= 34 ? 1 : 0);

function Bubble({ children, tone = "" }: { children: React.ReactNode; tone?: string }) {
  return (
    <div className={`owl-say ${tone}`}>
      <Owl size={46} />
      <div className="owl-bubble">{children}</div>
    </div>
  );
}

function LessonView({ lesson, onExit, onNext, quizOnly = false, note }: { lesson: Lesson; onExit: () => void; onNext?: () => void; quizOnly?: boolean; note?: string }) {
  const { t, lang } = useT();
  const app = useApp();
  const [mode, setMode] = useState<"learn" | "intro" | "quiz" | "done">(quizOnly ? "intro" : "learn");
  const [card, setCard] = useState(0);
  const [qi, setQi] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [streak, setStreak] = useState(0);
  const q = lesson.quiz[qi];
  const picked = answers[qi];
  const cards = lesson.points.length;

  // ← → flip the cards while learning.
  useEffect(() => {
    if (mode !== "learn") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setCard((c) => (c + 1 < cards ? c + 1 : (setMode("intro"), c)));
      if (e.key === "ArrowLeft") setCard((c) => Math.max(0, c - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, cards]);

  function pick(i: number) {
    if (picked !== undefined) return;
    setAnswers((a) => { const n = [...a]; n[qi] = i; return n; });
    setStreak((s) => (i === q.answer ? s + 1 : 0));
  }
  function next() {
    if (qi + 1 < lesson.quiz.length) return setQi(qi + 1);
    const r = scoreQuiz(lesson, answers);
    if (!quizOnly) app.record("academy", lesson.id, r.score, { lesson_id: lesson.id, answers }); // AI quizzes are practice only
    setMode("done");
  }
  function restart() {
    setAnswers([]); setQi(0); setStreak(0); setCard(0); setMode(quizOnly ? "intro" : "learn");
  }

  // progress across the whole lesson: cards, then questions
  const total = cards + lesson.quiz.length;
  const done = mode === "learn" ? card : mode === "intro" ? cards : mode === "quiz" ? cards + qi : total;

  return (
    <div className="lesson-player">
      <div className="lp-top">
        <button className="link" onClick={onExit}><Icon name="arrow" size={16} style={{ transform: "rotate(180deg)" }} /> {t("back")}</button>
        <div className="lp-progress" aria-label={`${done}/${total}`}>
          {Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? "on" : i === done ? "now" : ""} />)}
        </div>
      </div>
      <h1 className="lp-title"><span aria-hidden>{lesson.icon}</span> {tr(lesson.title, lang)}</h1>

      {mode === "learn" && (
        <div className="lp-stage">
          <article key={card} className="lp-card">
            <small>{t("les_card")} {card + 1} {t("of")} {cards}</small>
            <p>{tr(lesson.points[card], lang)}</p>
          </article>
          <Bubble>{card === 0 ? t("les_owl_start") : card + 1 === cards ? t("les_owl_last") : t("les_owl_mid")}</Bubble>
          <div className="lp-nav">
            <button className="btn" onClick={() => setCard(card - 1)} disabled={card === 0}>{t("les_prev")}</button>
            <button className="btn primary big" onClick={() => (card + 1 < cards ? setCard(card + 1) : setMode("intro"))}>
              {t("les_got")} <Icon name="arrow" size={18} />
            </button>
          </div>
          <p className="fine center">{t("les_keys")}</p>
        </div>
      )}

      {mode === "intro" && (
        <div className="lp-stage center">
          {note && <p className="note small">{note}</p>}
          <Bubble>
            <b>{t("les_quiz_intro")}</b>
            <br />
            {t("les_quiz_intro_d").replace("{n}", String(lesson.quiz.length))}
          </Bubble>
          <div className="lp-nav">
            {!quizOnly && <button className="btn" onClick={() => { setCard(0); setMode("learn"); }}>{t("les_reread")}</button>}
            <button className="btn primary big" onClick={() => setMode("quiz")}>{t("les_start_quiz")} <Icon name="arrow" size={18} /></button>
          </div>
        </div>
      )}

      {mode === "quiz" && (
        <div className="lp-stage">
          <article key={`q${qi}`} className="lp-card quiz">
            <div className="lp-q-head">
              <small>{t("question")} {qi + 1} {t("of")} {lesson.quiz.length}</small>
              {streak > 1 && <span className="streak"><Icon name="bolt" size={15} /> {streak} {t("les_streak")}</span>}
            </div>
            <h2>{tr(q.q, lang)}</h2>
            <div className="options">
              {q.options.map((o, i) => {
                const state = picked === undefined ? "" : i === q.answer ? "right" : i === picked ? "wrong shake" : "dim";
                return (
                  <button key={i} className={`option ${state}`} onClick={() => pick(i)} disabled={picked !== undefined}>
                    <span className="opt-key">{String.fromCharCode(65 + i)}</span><span>{tr(o, lang)}</span>
                    {picked !== undefined && i === q.answer && <Icon name="safe" size={20} className="opt-mark" />}
                  </button>
                );
              })}
            </div>
          </article>
          {picked !== undefined && (
            <>
              <Bubble tone={picked === q.answer ? "ok" : "bad"}>
                <b>{picked === q.answer ? t("les_owl_right") : t("les_owl_wrong")}</b> {tr(q.explain, lang)}
              </Bubble>
              <div className="lp-nav">
                <span />
                <button className="btn primary big" onClick={next}>{qi + 1 < lesson.quiz.length ? t("next") : t("finish")} <Icon name="arrow" size={18} /></button>
              </div>
            </>
          )}
        </div>
      )}

      {mode === "done" && (() => {
        const r = scoreQuiz(lesson, answers);
        const s = starsOf(r.score);
        return (
          <div className="lp-stage center lp-done">
            <div className="lp-stars"><Stars n={s} size={44} /></div>
            <div className={`big-score ${r.score === 100 ? "ok" : r.score >= 50 ? "mid" : "bad"}`}>{r.score}<small>/100</small></div>
            <Bubble tone={s >= 2 ? "ok" : ""}>{s === 3 ? t("les_great") : s >= 1 ? t("les_ok") : t("les_try")}</Bubble>
            <div className="lp-nav center">
              <button className="btn" onClick={restart}>{t("again")}</button>
              {onNext ? <button className="btn primary big" onClick={onNext}>{t("les_next_lesson")} <Icon name="arrow" size={18} /></button>
                : <button className="btn primary big" onClick={onExit}>{t("back")}</button>}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg className="mini-ring" width="44" height="44" viewBox="0 0 44 44" aria-hidden>
      <circle cx="22" cy="22" r={r} className="mr-track" />
      <circle cx="22" cy="22" r={r} className="mr-fill" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 22 22)" />
    </svg>
  );
}

const same = (x: string): I18n => ({ ru: x, tg: x, en: x });

/** A practice quiz from the AI (online) or from the lessons' own questions (offline / AI unavailable). */
function AiQuiz({ onReady }: { onReady: (l: Lesson, note?: string) => void }) {
  const { t, lang } = useT();
  const app = useApp();
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const topics = t("aq_topics").split("|");

  async function make(subject: string) {
    setBusy(true);
    let lesson: Lesson;
    let note: string | undefined;
    try {
      if (!app.online) throw new Error("offline");
      const r = await api.quiz(subject, lang, 5);
      lesson = { id: `ai-${Date.now()}`, level: 0, icon: "✨", title: same(r.title), points: [],
        quiz: r.quiz.map((q) => ({ q: same(q.q), options: q.options.map(same), answer: q.answer, explain: same(q.explain) })) };
      if (r.source === "bank") note = t("aq_bank");
    } catch {
      const pool = LESSONS.flatMap((l) => l.quiz).sort(() => Math.random() - 0.5).slice(0, 5);
      lesson = { id: `ai-${Date.now()}`, level: 0, icon: "✨", title: same(t("aq_title")), points: [], quiz: pool };
      note = t("aq_bank");
    }
    setBusy(false);
    onReady(lesson, note);
  }

  return (
    <div className="card ai-quiz" data-aos="fade-up">
      <div className="aq-head">
        <span className="aq-spark" aria-hidden><Icon name="sparkles" size={26} /></span>
        <div><h2>{t("aq_title")}</h2><p className="muted small">{t("aq_sub")}</p></div>
      </div>
      <div className="aq-topics">
        {topics.map((tp) => <button key={tp} className="chip" disabled={busy} onClick={() => make(tp)}>{tp}</button>)}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); make(topic); }}>
        <input className="aq-input" value={topic} maxLength={120} placeholder={t("aq_ph")} onChange={(e) => setTopic(e.target.value)} aria-label={t("aq_ph")} />
        <button className="btn primary" disabled={busy}>{busy ? <><span className="spinner" /> {t("aq_making")}</> : <><Icon name="sparkles" size={17} /> {t("aq_go")}</>}</button>
      </form>
    </div>
  );
}

export default function Academy() {
  const { t, lang } = useT();
  const app = useApp();
  const [active, setActive] = useState<number | null>(null);
  const [practice, setPractice] = useState<{ lesson: Lesson; note?: string } | null>(null);
  if (practice) return <LessonView key={practice.lesson.id} lesson={practice.lesson} note={practice.note} quizOnly onExit={() => setPractice(null)} />;
  if (active !== null) {
    const lesson = LESSONS[active];
    return <LessonView key={lesson.id} lesson={lesson} onExit={() => setActive(null)}
      onNext={active + 1 < LESSONS.length ? () => setActive(active + 1) : undefined} />;
  }
  const done = LESSONS.filter((l) => (app.best.academy?.[l.id] ?? 0) > 0).length;
  const recommended = LESSONS.findIndex((l) => (app.best.academy?.[l.id] ?? 0) < 100);
  return (
    <div>
      <PageHead title={t("ac_title")} sub={t("ac_sub")}>
        <div className="progress-pill">{done}/{LESSONS.length}</div>
      </PageHead>
      <HowTo steps={t("help_ac")} />
      <AiQuiz onReady={(lesson, note) => setPractice({ lesson, note })} />
      <div className="lessons">
        {LESSONS.map((l, i) => {
          const best = app.best.academy?.[l.id];
          return (
            <button key={l.id} data-aos="fade-up" data-aos-delay={i * 60} className={`lesson-tile ${i === recommended ? "rec" : ""}`} onClick={() => setActive(i)}>
              <span className="lt-icon" aria-hidden>{l.icon}</span>
              <span className="lt-body">
                <small>{t("level")} {l.level} · {l.points.length} {t("les_cards").toLowerCase()} · {l.quiz.length} {t("question").toLowerCase()}</small>
                <b>{i + 1}. {tr(l.title, lang)}</b>
                <span className="clamp">{tr(l.points[0], lang)}</span>
              </span>
              <span className="lt-side">
                {i === recommended && <span className="badge new">{t("les_recommended")}</span>}
                {best !== undefined ? <><ProgressRing value={best} /><Stars n={starsOf(best)} size={13} /></> : <Icon name="arrow" size={20} className="more-go" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
