// «Онлайн-комната» over plain HTTP: create a room, friends join by a 4-letter code, the host moves the game on,
// everyone answers on their phone. The page polls the room about once a second, so it works on any hosting
// (including serverless, where WebSocket is not available). Rejoins the same room after a page reload.
import { useEffect, useRef, useState } from "react";
import { useApp } from "../appContext";
import { Icon } from "../components/Icon";
import { tr } from "../content";
import { useT } from "../i18n";
import { ApiError, liveApi, type LiveState } from "../lib/api";

const SESSION_KEY = "cyberguard-tj:live";
interface Seat { code: string; playerId: string }

function loadSeat(): Seat | null {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; }
}
function saveSeat(s: Seat | null) {
  try { if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); else sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}

export default function LiveRoom() {
  const { t, lang } = useT();
  const app = useApp();
  const [seat, setSeat] = useState<Seat | null>(loadSeat);
  const [view, setView] = useState<LiveState | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState(app.nickname || "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(0);
  const deadline = useRef(0);

  // Poll the room once a second (skipped while the tab is hidden); stop when the game is finished.
  useEffect(() => {
    if (!seat) return;
    let alive = true;
    let timer = 0;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const v = await liveApi.state(seat.code, seat.playerId);
          if (!alive) return;
          setView(v);
          setErr("");
          if (v.state === "question") { deadline.current = Date.now() + v.remaining_ms; setLeft(v.remaining_ms / 1000); }
          if (v.state === "finished") return;
        } catch (e) {
          if ((e as ApiError).status === 404) { saveSeat(null); setSeat(null); setErr(t("lr_gone")); return; }
          setErr(t("lr_retry"));
        }
      }
      if (alive) timer = window.setTimeout(tick, 1000);
    };
    tick();
    return () => { alive = false; window.clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seat]);

  // Smooth local countdown between polls.
  useEffect(() => {
    if (view?.state !== "question") return;
    const id = window.setInterval(() => setLeft(Math.max(0, deadline.current - Date.now()) / 1000), 200);
    return () => window.clearInterval(id);
  }, [view?.state, view?.index]);

  if (!app.online) return <div className="card"><p className="note">{t("live_offline")}</p></div>;

  async function enter(roomCode: string, hostKey?: string) {
    const nick = name.trim() || app.nickname || "Player";
    const j = await liveApi.join(roomCode, nick, hostKey);
    const s = { code: j.code, playerId: j.player_id };
    saveSeat(s);
    setSeat(s);
  }
  async function create() {
    setBusy(true); setErr("");
    try { const r = await liveApi.create(); await enter(r.code, r.host_key); } catch { setErr(t("err_generic")); } finally { setBusy(false); }
  }
  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await enter(code.trim().toUpperCase()); } catch (e2) {
      setErr((e2 as ApiError).status === 404 ? t("lr_gone") : (e2 as ApiError).status === 409 ? t("lr_full") : t("err_generic"));
    } finally { setBusy(false); }
  }
  async function next() {
    if (!seat) return;
    try { const v = await liveApi.next(seat.code, seat.playerId); if (v.state === "question") { deadline.current = Date.now() + v.remaining_ms; setLeft(v.remaining_ms / 1000); } setView(v); } catch { setErr(t("lr_retry")); }
  }
  async function answer(scam: boolean) {
    if (!seat || !view) return;
    setView({ ...view, you: { ...view.you, answered: true } }); // instant feedback, the poll confirms
    try { const r = await liveApi.answer(seat.code, seat.playerId, scam); setView((v) => v && { ...v, you: { ...v.you, answered: true, points: r.points } }); }
    catch { /* too late or already answered: the next poll shows the truth */ }
  }
  function leave() { saveSeat(null); setSeat(null); setView(null); }

  if (!seat) {
    return (
      <div className="card live-start" data-aos="fade-up">
        <label className="lr-name">{t("nickname")}
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder={t("nickname_ph")} />
        </label>
        <button className="btn primary big" onClick={create} disabled={busy}><Icon name="live" size={20} /> {t("create_room")}</button>
        <div className="or">— {t("lr_or")} —</div>
        <form className="row" onSubmit={join}>
          <input className="code-input" value={code} maxLength={4} placeholder="ABCD" onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label={t("room_code")} />
          <button className="btn" disabled={busy || code.trim().length !== 4}>{t("join_room")}</button>
        </form>
        {err && <p className="note warn">{err}</p>}
        <p className="fine">{t("lr_how")}</p>
      </div>
    );
  }

  if (!view) return <div className="card center"><span className="spinner" /> {err && <p className="note warn">{err}</p>}</div>;
  const me = view.players.find((p) => p.id === seat.playerId);
  const Board = () => (
    <ol className="duel-board">
      {view.players.map((p) => (
        <li key={p.id} className={p.id === seat.playerId ? "me" : ""}>
          <span className="place">{p.rank}</span><span className="lr-ava" aria-hidden>{p.host ? "👑" : p.name.slice(0, 1).toUpperCase()}</span>
          <b>{p.name}</b><small /><em>{p.score}</em>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="card live">
      <div className="live-head">
        <span>{t("room_code")}</span><b className="room-code">{view.code}</b>
        <span>{view.players.length} {t("players").toLowerCase()}</span>
      </div>
      {err && <p className="note warn small">{err}</p>}

      {view.state === "lobby" && (
        <>
          <ul className="players">{view.players.map((p) => <li key={p.id} className={p.id === seat.playerId ? "me" : ""}>{p.host ? "👑 " : ""}{p.name}</li>)}</ul>
          <p className="muted small center">{t("lr_invite")}</p>
          {view.you.is_host
            ? <button className="btn primary big" onClick={next} disabled={view.players.length < 1}>{t("start_game")}</button>
            : <p className="center"><span className="dot-pulse" /> {t("waiting_host")}</p>}
        </>
      )}

      {view.state === "question" && view.question && (
        <>
          <div className="blitz-top"><span>{view.index + 1}/{view.total}</span>
            <div className="timer"><div style={{ width: `${(100 * left) / view.duration}%` }} className={left < 5 ? "hot" : ""} /><span>{Math.ceil(left)}</span></div>
          </div>
          <div key={view.index} className="bubble them big pop-in">{tr(view.question, lang)}</div>
          {!view.you.answered ? (
            <div className="duel">
              <button className="btn danger big" onClick={() => answer(true)}><Icon name="dangerous" size={20} /> {t("scam")}</button>
              <button className="btn ok big" onClick={() => answer(false)}><Icon name="safe" size={20} /> {t("safe")}</button>
            </div>
          ) : <p className="center">⏳ {t("answered")}: {view.answered}/{view.players.length}</p>}
          {view.you.is_host && <button className="btn ghost small-btn" onClick={next}>{t("lr_skip")}</button>}
        </>
      )}

      {view.state === "reveal" && view.reveal && (
        <>
          <div className={`feedback ${view.you.points ? "right" : "wrong"}`}>
            <b>{view.reveal.scam ? `⛔ ${t("scam")}` : `✅ ${t("safe")}`} · {t("you_got")} +{view.you.points ?? 0}</b>
            <p>{tr(view.reveal.explain, lang)}</p>
          </div>
          <Board />
          {view.you.is_host
            ? <button className="btn primary" onClick={next}>{view.reveal.last ? t("finish") : t("next_question")}</button>
            : <p className="center muted small"><span className="dot-pulse" /> {t("waiting_host")}</p>}
        </>
      )}

      {view.state === "finished" && (
        <>
          <h2 className="du-verdict center">🏁 {t("game_over")}</h2>
          {me && <p className="center">{t("lr_place")}: <b>{me.rank}</b> · {me.score}</p>}
          <Board />
        </>
      )}
      <div className="row center-row"><button className="btn ghost small-btn" onClick={leave}>{t("lr_leave")}</button></div>
    </div>
  );
}
