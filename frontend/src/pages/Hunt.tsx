// «Найди обман» — the player becomes the checker: they mark the words that give a scam away,
// then the same rule engine as the scanner shows what they found, missed or marked for nothing.
import { useMemo, useState } from "react";
import { useApp } from "../appContext";
import { HowTo, PageHead, shuffle } from "../components/ui";
import { HitList } from "../components/XRay";
import { CHALLENGE, SCENARIOS, tr } from "../content";
import { useT } from "../i18n";
import { flaggedWords, scoreHunt, words, type Hit, type HuntResult } from "../lib/xray";
import type { I18n, Lang } from "../types";

const ROUND = 5;
const CLEAN_PER_ROUND = 1;

interface Card { id: string; text: I18n; scam: boolean }

const POOL: Card[] = [
  ...CHALLENGE.items.map((i) => ({ id: i.id, text: i.text, scam: i.scam })),
  ...SCENARIOS.map((s) => ({ id: `sc_${s.id}`, text: s.steps[0].messages[0].text, scam: true })),
];

/** Scam cards must have something to find; clean cards must have nothing. */
function makeRound(lang: Lang): Card[] {
  const ok = POOL.filter((c) => flaggedWords(tr(c.text, lang), lang).size > 0 === c.scam);
  const scams = shuffle(ok.filter((c) => c.scam)).slice(0, ROUND - CLEAN_PER_ROUND);
  const clean = shuffle(ok.filter((c) => !c.scam)).slice(0, CLEAN_PER_ROUND);
  return shuffle([...scams, ...clean]);
}

function Message({ card, onDone }: { card: Card; onDone: (r: HuntResult) => void }) {
  const { t, lang } = useT();
  const text = tr(card.text, lang);
  const ws = useMemo(() => words(text), [text]);
  const flagged = useMemo(() => flaggedWords(text, lang), [text, lang]);
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [result, setResult] = useState<HuntResult | null>(null);

  const toggle = (i: number) => {
    if (result) return;
    setMarked((m) => { const n = new Set(m); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  };
  const check = (clean = false) => {
    const m = clean ? new Set<number>() : marked;
    if (clean) setMarked(m);
    setResult(scoreHunt(flagged, m));
  };

  const hits: Hit[] = [];
  for (const list of flagged.values()) for (const h of list) if (!hits.some((x) => x.id === h.id)) hits.push(h);
  hits.sort((a, b) => b.weight - a.weight);

  return (
    <div className="hunt-card">
      <div className="sms hunt-sms">
        <p className="hunt-text">
          {ws.map((w, i) => {
            if (w.isSpace) return <span key={i}>{w.text}</span>;
            const isMarked = marked.has(i);
            const isFlag = flagged.has(i);
            let cls = "word";
            if (isMarked) cls += " marked";
            if (result && isFlag) cls += isMarked ? " found" : " missed";
            if (result && isMarked && !isFlag) cls += " extra";
            return (
              <button key={i} type="button" className={cls} aria-pressed={isMarked} disabled={!!result} onClick={() => toggle(i)}>
                {w.text}
              </button>
            );
          })}
        </p>
      </div>

      {!result ? (
        <>
          <p className="muted small">{t("hunt_tap")}</p>
          <div className="row">
            <button className="btn primary big" onClick={() => check()} disabled={marked.size === 0}>
              {t("hunt_check")}{marked.size ? ` (${marked.size})` : ""}
            </button>
            <button className="btn ok big" onClick={() => check(true)}>✅ {t("hunt_clean")}</button>
          </div>
        </>
      ) : (
        <div className="hunt-result">
          <p className="hunt-legend small">{t("hunt_legend")}</p>
          {card.scam ? (
            <>
              <div className="hunt-stats">
                <span className="st ok"><b>{result.found}</b>{t("hunt_found")}</span>
                <span className="st bad"><b>{result.missed}</b>{t("hunt_missed")}</span>
                <span className="st warn"><b>{result.extra}</b>{t("hunt_extra")}</span>
                <span className="st total"><b>{result.score}</b>/100</span>
              </div>
              <h3>{t("hunt_why")}</h3>
              <HitList hits={hits} />
            </>
          ) : (
            <p className={`note ${result.extra ? "warn" : "ok"}`}>{result.extra ? t("hunt_clean_bad") : t("hunt_clean_ok")}</p>
          )}
          <button className="btn primary" onClick={() => onDone(result)}>{t("next")}</button>
        </div>
      )}
    </div>
  );
}

export default function Hunt() {
  const { t, lang } = useT();
  const app = useApp();
  const [round, setRound] = useState<Card[] | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const i = scores.length;
  const finished = round !== null && i >= round.length;
  const total = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  function start() {
    setRound(makeRound(lang));
    setScores([]);
  }
  function done(r: HuntResult) {
    const next = [...scores, r.score];
    setScores(next);
    if (round && next.length === round.length) {
      app.recordHunt(Math.round(next.reduce((a, b) => a + b, 0) / next.length));
    }
  }

  return (
    <div>
      <PageHead title={t("hunt_title")} sub={t("hunt_sub")}>
        {app.huntBest > 0 && <div className="progress-pill">{t("hunt_best")}: {app.huntBest}</div>}
      </PageHead>
      <HowTo steps={t("help_hunt")} />

      {!round && (
        <div className="card center hunt-start">
          <p>{t("hunt_rules")}</p>
          <button className="btn primary big" onClick={start}>{t("hunt_start")}</button>
          <p className="fine">{t("hunt_note")}</p>
        </div>
      )}

      {round && !finished && (
        <div className="card">
          <div className="hunt-top">
            <span>{t("hunt_round")} {i + 1} {t("of")} {round.length}</span>
            <span className="dots">{round.map((_, k) => <i key={k} className={k < i ? "on" : k === i ? "now" : ""} />)}</span>
          </div>
          <Message key={`${round[i].id}-${lang}`} card={round[i]} onDone={done} />
        </div>
      )}

      {finished && (
        <div className="card result-card">
          <h2>{t("hunt_total")}</h2>
          <div className={`big-score ${total >= 80 ? "ok" : total >= 50 ? "mid" : "bad"}`}>{total}<small>/100</small></div>
          <div className="row">
            <button className="btn primary" onClick={start}>{t("again")}</button>
            <button className="btn" onClick={() => app.go("scan")}>{t("nav_scan")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
