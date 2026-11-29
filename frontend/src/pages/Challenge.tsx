import { useEffect, useRef, useState } from "react";
import { useApp } from "../appContext";
import { HowTo, PageHead, shuffle } from "../components/ui";
import { Icon } from "../components/Icon";
import { CHALLENGE, tr } from "../content";
import { useT, type TKey } from "../i18n";
import { api, wsUrl, type BoardRow } from "../lib/api";
import { cyberIQ, scoreBlitz } from "../lib/scoring";
import DuelTab from "./Duel";
import type { ChallengeItem, I18n } from "../types";

const BLITZ_SIZE = 8;

function useCountdown(seconds: number, key: unknown, onZero: () => void) {
  const [left, setLeft] = useState(seconds);
  const cb = useRef(onZero);
  cb.current = onZero;
  useEffect(() => {
    if (key === null) return;
    const end = Date.now() + seconds * 1000;
    setLeft(seconds);
    const id = setInterval(() => {
      const l = Math.max(0, (end - Date.now()) / 1000);
      setLeft(l);
      if (l <= 0) { clearInterval(id); cb.current(); }
    }, 200);
    return () => clearInterval(id);
  }, [seconds, key]);
  return left;
}

function Timer({ left, total }: { left: number; total: number }) {
  return <div className="timer"><div style={{ width: `${(100 * left) / total}%` }} className={left < 5 ? "hot" : ""} /><span>{Math.ceil(left)}</span></div>;
}

/* ---------------- Blitz (solo, works offline) ---------------- */
function Blitz() {
  const { t, lang } = useT();
  const app = useApp();
  const dur = CHALLENGE.time_per_question;
  const [items, setItems] = useState<ChallengeItem[] | null>(null);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<{ id: string; scam: boolean }[]>([]);
  const [shown, setShown] = useState<boolean | null>(null); // the answer given for the current card
  const item = items?.[i];
  const finished = items !== null && answers.length === items.length && shown === null;

  const answer = (scam: boolean) => {
    if (!item || shown !== null) return;
    setShown(scam);
    setAnswers((a) => [...a, { id: item.id, scam }]);
  };
  // Time out = wrong answer.
  const left = useCountdown(dur, items && shown === null && !finished ? `${i}` : null, () => item && answer(!item.scam));

  function next() {
    setShown(null);
    if (items && i + 1 < items.length) setI(i + 1);
    else {
      const r = scoreBlitz(answers);
      app.record("blitz", "blitz", r.score, { answers });
    }
  }

  if (!items) {
    return (
      <div className="card center">
        <p>{t("blitz_rules")}</p>
        <button className="btn primary big" onClick={() => { setItems(shuffle(CHALLENGE.items).slice(0, BLITZ_SIZE)); setI(0); setAnswers([]); setShown(null); }}>{t("start")}</button>
      </div>
    );
  }
  if (finished) {
    const r = scoreBlitz(answers);
    return (
      <div className="card result-card">
        <div className={`big-score ${r.score >= 80 ? "ok" : r.score >= 50 ? "mid" : "bad"}`}>{r.correct}<small>/{r.total}</small></div>
        <button className="btn primary" onClick={() => setItems(null)}>{t("again")}</button>
      </div>
    );
  }
  const right = shown !== null && item && shown === item.scam;
  return (
    <div className="card blitz">
      <div className="blitz-top"><span>{i + 1}/{items.length}</span>{shown === null && <Timer left={left} total={dur} />}</div>
      <div className="bubble them big">{tr(item!.text, lang)}</div>
      {shown === null ? (
        <div className="duel">
          <button className="btn danger big" onClick={() => answer(true)}>⛔ {t("scam")}</button>
          <button className="btn ok big" onClick={() => answer(false)}>✅ {t("safe")}</button>
        </div>
      ) : (
        <div className={`feedback ${right ? "right" : "wrong"}`}>
          <b>{right ? `✅ ${t("correct")}` : `❌ ${t("wrong")}`} · {item!.scam ? t("scam") : t("safe")}</b>
          <p>{tr(item!.explain, lang)}</p>
          <button className="btn primary" onClick={next}>{i + 1 < items.length ? t("next") : t("finish")}</button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Live room (WebSocket) ---------------- */
interface LobbyPlayer { id: string; name: string; host: boolean }
interface Rank { id: string; name: string; score: number; rank: number }
type Phase =
  | { kind: "idle" }
  | { kind: "lobby" }
  | { kind: "question"; index: number; total: number; text: I18n; duration: number }
  | { kind: "reveal"; scam: boolean; explain: I18n; last: boolean; board: Rank[] }
  | { kind: "finished"; board: Rank[] };

function Live() {
  const { t, lang } = useT();
  const app = useApp();
  const ws = useRef<WebSocket | null>(null);
  const [code, setCode] = useState("");
  const [me, setMe] = useState<string | null>(null);
  const [players, setPlayers] = useState<LobbyPlayer[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [mine, setMine] = useState<{ answered: boolean; points: number | null }>({ answered: false, points: null });
  const [progress, setProgress] = useState({ answered: 0, total: 0 });
  const [error, setError] = useState("");

  useEffect(() => () => ws.current?.close(), []);
  const qKey = phase.kind === "question" ? phase.index : null;
  const left = useCountdown(phase.kind === "question" ? phase.duration : 15, qKey, () => undefined);
  const isHost = players.some((p) => p.id === me && p.host);

  function connect(roomCode: string, hostKey?: string) {
    setError("");
    const sock = new WebSocket(wsUrl(roomCode));
    ws.current = sock;
    sock.onopen = () => sock.send(JSON.stringify({ type: "join", name: app.nickname, host_key: hostKey }));
    sock.onerror = () => setError(t("connection_lost"));
    sock.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.type === "joined") { setMe(m.player_id); setCode(roomCode); setPhase({ kind: "lobby" }); }
      else if (m.type === "lobby") setPlayers(m.players);
      else if (m.type === "question") { setMine({ answered: false, points: null }); setProgress({ answered: 0, total: 0 }); setPhase({ kind: "question", index: m.index, total: m.total, text: m.text, duration: m.duration }); }
      else if (m.type === "answer_ack") setMine({ answered: true, points: m.points });
      else if (m.type === "progress") setProgress({ answered: m.answered, total: m.total });
      else if (m.type === "reveal") setPhase({ kind: "reveal", scam: m.scam, explain: m.explain, last: m.last, board: m.leaderboard });
      else if (m.type === "finished") setPhase({ kind: "finished", board: m.leaderboard });
      else if (m.type === "error") setError(m.message);
    };
  }

  const send = (msg: object) => ws.current?.readyState === WebSocket.OPEN && ws.current.send(JSON.stringify(msg));

  if (!app.online) return <div className="card"><p className="note">{t("live_offline")}</p></div>;
  if (!app.nickname) return <div className="card"><p className="note">{t("need_nick")}</p><button className="btn" onClick={() => app.go("home")}>{t("nav_home")}</button></div>;

  const Board = ({ rows }: { rows: Rank[] }) => (
    <ol className="board">{rows.map((r) => <li key={r.id} className={r.id === me ? "me" : ""}><span>{r.rank}</span><b>{r.name}</b><em>{r.score}</em></li>)}</ol>
  );

  if (phase.kind === "idle") {
    return (
      <div className="card live-start">
        <button className="btn primary big" onClick={async () => {
          try { const r = await api.createRoom(); connect(r.code, r.host_key); } catch { setError(t("err_generic")); }
        }}>➕ {t("create_room")}</button>
        <div className="or">— / —</div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (code.trim().length === 4) connect(code.trim().toUpperCase()); }}>
          <input className="code-input" value={code} maxLength={4} placeholder="ABCD" onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label={t("room_code")} />
          <button className="btn">{t("join_room")}</button>
        </form>
        {error && <p className="note warn">{error}</p>}
      </div>
    );
  }

  return (
    <div className="card live">
      <div className="live-head"><span>{t("room_code")}</span><b className="room-code">{code}</b><span>{players.length} {t("players").toLowerCase()}</span></div>
      {error && <p className="note warn">{error}</p>}

      {phase.kind === "lobby" && (
        <>
          <ul className="players">{players.map((p) => <li key={p.id} className={p.id === me ? "me" : ""}>{p.host ? "👑 " : ""}{p.name}</li>)}</ul>
          {isHost ? <button className="btn primary big" onClick={() => send({ type: "next" })}>{t("start_game")}</button> : <p className="muted">{t("waiting_host")}</p>}
        </>
      )}

      {phase.kind === "question" && (
        <>
          <div className="blitz-top"><span>{phase.index + 1}/{phase.total}</span><Timer left={left} total={phase.duration} /></div>
          <div className="bubble them big">{tr(phase.text, lang)}</div>
          {!mine.answered ? (
            <div className="duel">
              <button className="btn danger big" onClick={() => send({ type: "answer", scam: true })}>⛔ {t("scam")}</button>
              <button className="btn ok big" onClick={() => send({ type: "answer", scam: false })}>✅ {t("safe")}</button>
            </div>
          ) : <p className="center">⏳ {t("answered")}: {progress.answered}/{progress.total}</p>}
        </>
      )}

      {phase.kind === "reveal" && (
        <>
          <div className={`feedback ${mine.points ? "right" : "wrong"}`}>
            <b>{phase.scam ? `⛔ ${t("scam")}` : `✅ ${t("safe")}`} · {t("you_got")} +{mine.points ?? 0}</b>
            <p>{tr(phase.explain, lang)}</p>
          </div>
          <Board rows={phase.board} />
          {isHost && <button className="btn primary" onClick={() => send({ type: "next" })}>{phase.last ? t("finish") : t("next_question")}</button>}
        </>
      )}

      {phase.kind === "finished" && (
        <>
          <h2>🏁 {t("game_over")}</h2>
          <Board rows={phase.board} />
          <button className="btn" onClick={() => { ws.current?.close(); setPhase({ kind: "idle" }); setPlayers([]); setCode(""); }}>{t("back")}</button>
        </>
      )}
    </div>
  );
}

/* ---------------- Leaderboard ---------------- */
function Leaderboard() {
  const { t } = useT();
  const app = useApp();
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  useEffect(() => {
    if (app.online) api.leaderboard().then(setRows).catch(() => setRows([]));
  }, [app.online]);
  const local: BoardRow[] = app.nickname ? [{ rank: 1, nickname: app.nickname, ...cyberIQ(app.best) }] : [];
  const data = app.online ? rows ?? [] : local;
  return (
    <div className="card">
      <h3>{app.online ? t("global_board") : t("local_board")}</h3>
      {data.length === 0 ? <p className="muted">{t("no_data")}</p> : (
        <ol className="board">
          {data.map((r) => (
            <li key={r.nickname} className={r.nickname === app.nickname ? "me" : ""}>
              <span>{r.rank}</span><b>{r.nickname}</b><small>{t(`lvl_${r.level}` as TKey)}</small><em>{r.value}</em>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function Challenge() {
  const { t } = useT();
  const [tab, setTab] = useState<"duel" | "blitz" | "live" | "board">("duel");
  return (
    <div>
      <PageHead title={t("chg_title")} sub={t("chg_sub")} />
      <HowTo steps={t("help_chg")} />
      <div className="tabs">
        <button className={tab === "duel" ? "active" : ""} onClick={() => setTab("duel")}><Icon name="challenge" size={16} /> {t("du_tab")}</button>
        <button className={tab === "blitz" ? "active" : ""} onClick={() => setTab("blitz")}><Icon name="bolt" size={16} /> {t("blitz")}</button>
        <button className={tab === "live" ? "active" : ""} onClick={() => setTab("live")}><Icon name="live" size={16} /> {t("live")}</button>
        <button className={tab === "board" ? "active" : ""} onClick={() => setTab("board")}><Icon name="challenge" size={16} /> {t("leaderboard")}</button>
      </div>
      {tab === "duel" && <DuelTab />}
      {tab === "blitz" && <Blitz />}
      {tab === "live" && <Live />}
      {tab === "board" && <Leaderboard />}
    </div>
  );
}
