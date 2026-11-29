// «Дуэль с другом»: sign in (nickname + PIN), create a duel and share its code or link, the friend answers
// the same 8 messages, both see who won and a per-message review. Works over plain HTTP (no WebSocket),
// so it also runs on serverless hosting. The page polls for the opponent's result.
import { useEffect, useRef, useState } from "react";
import { useApp } from "../appContext";
import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { tr } from "../content";
import { PLAYER_AVATARS } from "../data/characters";
import { useT } from "../i18n";
import { api, ApiError, type DuelView } from "../lib/api";
import { setAuth, useAuth, type Auth } from "../lib/auth";

function AuthCard() {
  const { t } = useT();
  const app = useApp();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [nick, setNick] = useState(app.nickname);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const valid = /^[\p{L}\p{N} ._-]{2,24}$/u.test(nick.trim()) && /^\S{4,32}$/.test(pin);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setErr("");
    try {
      const r = mode === "register" ? await api.register(nick.trim(), pin) : await api.login(nick.trim(), pin);
      setAuth({ nickname: r.nickname, token: r.token });
      app.setNickname(r.nickname);
    } catch (e2) {
      const st = (e2 as ApiError).status;
      setErr(st === 409 ? t("du_taken") : st === 401 ? t("du_wrong") : st === 429 ? t("du_slow") : t("err_generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit} data-aos="fade-up">
      <div className="auth-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "on" : ""} onClick={() => setMode("register")}>{t("du_register")}</button>
        <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>{t("du_login")}</button>
      </div>
      <p className="muted small">{mode === "register" ? t("du_register_d") : t("du_login_d")}</p>
      <label>{t("nickname")}<input value={nick} maxLength={24} onChange={(e) => setNick(e.target.value)} placeholder={t("nickname_ph")} autoComplete="username" /></label>
      <label>{t("du_pin")}<input value={pin} type="password" maxLength={32} onChange={(e) => setPin(e.target.value)} placeholder="••••" autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
      {err && <p className="note warn">{err}</p>}
      <button className="btn primary big" disabled={!valid || busy}>{busy ? "…" : mode === "register" ? t("du_register") : t("du_login")}</button>
      <p className="fine"><Icon name="lock" size={13} /> {t("du_privacy")}</p>
    </form>
  );
}

function Play({ duel, auth, onDone }: { duel: DuelView; auth: Auth; onDone: (v: DuelView) => void }) {
  const { t, lang } = useT();
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<{ id: string; scam: boolean | null; ms: number }[]>([]);
  const [left, setLeft] = useState(duel.seconds);
  const started = useRef(Date.now());
  const sent = useRef(false);
  const item = duel.items[i];

  async function finish(all: typeof answers) {
    if (sent.current) return;
    sent.current = true;
    try {
      onDone(await api.submitDuel(duel.code, all, auth.token));
    } catch {
      onDone(await api.duel(duel.code, auth.token));
    }
  }
  function answer(scam: boolean | null) {
    const next = [...answers, { id: item.id, scam, ms: Date.now() - started.current }];
    setAnswers(next);
    if (i + 1 < duel.items.length) {
      setI(i + 1);
      started.current = Date.now();
      setLeft(duel.seconds);
    } else finish(next);
  }
  useEffect(() => {
    const id = window.setInterval(() => {
      const l = duel.seconds - (Date.now() - started.current) / 1000;
      setLeft(Math.max(0, l));
      if (l <= 0) answer(null); // time is up: no answer
    }, 200);
    return () => window.clearInterval(id);
  });

  if (!item) return <div className="card center"><p>…</p></div>;
  return (
    <div className="card duel-play">
      <div className="blitz-top">
        <span>{i + 1}/{duel.items.length}</span>
        <div className="timer"><div style={{ width: `${(100 * left) / duel.seconds}%` }} className={left < 5 ? "hot" : ""} /><span>{Math.ceil(left)}</span></div>
      </div>
      <div key={item.id} className="bubble them big pop-in">{tr(item.text, lang)}</div>
      <div className="duel">
        <button className="btn danger big" onClick={() => answer(true)}><Icon name="dangerous" size={20} /> {t("scam")}</button>
        <button className="btn ok big" onClick={() => answer(false)}><Icon name="safe" size={20} /> {t("safe")}</button>
      </div>
      <p className="fine center">{t("du_speed")}</p>
    </div>
  );
}

function Result({ duel, auth, onBack }: { duel: DuelView; auth: Auth | null; onBack: () => void }) {
  const { t, lang } = useT();
  const [view, setView] = useState(duel);
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}#challenge?duel=${view.code}`;

  // Waiting for the friend: refresh every 5 s.
  useEffect(() => {
    if (view.results.length > 1) return;
    const id = window.setInterval(() => api.duel(view.code, auth?.token).then(setView).catch(() => undefined), 5000);
    return () => window.clearInterval(id);
  }, [view.code, view.results.length, auth?.token]);

  async function share() {
    const text = `${t("du_share_text")} ${view.code}\n${link}`;
    try {
      if (navigator.share) await navigator.share({ title: "CYBERGUARD TJ", text });
      else { await navigator.clipboard.writeText(text); setCopied(true); }
    } catch {
      /* user cancelled */
    }
  }

  const leader = view.results[0];
  const me = view.results.find((r) => r.you);
  const draw = view.results.length > 1 && view.results[0].score === view.results[1].score;
  const won = !draw && me && leader && me.nickname === leader.nickname && view.results.length > 1;
  return (
    <div className="duel-result">
      <div className="card center duel-score" data-aos="zoom-in">
        <p className="muted">{t("du_code")}</p>
        <button className="room-code copy-code" onClick={share} title={t("du_share")}>{view.code} <Icon name="send" size={20} /></button>
        {copied && <p className="note ok small">{t("du_copied")}</p>}
        {view.results.length < 2
          ? <p className="du-wait"><span className="dot-pulse" /> {t("du_waiting")}</p>
          : <h2 className="du-verdict">{draw ? `🤝 ${t("du_draw")}` : won ? `🏆 ${t("du_won")}` : t("du_lost")}</h2>}
        <ol className="duel-board">
          {view.results.map((r, k) => (
            <li key={r.nickname} className={r.you ? "me" : ""} style={{ animationDelay: `${k * 120}ms` }}>
              <span className="place">{k + 1}</span>
              <Avatar look={PLAYER_AVATARS[(r.nickname.length * 7) % PLAYER_AVATARS.length]} size={40} />
              <b>{r.nickname}</b>
              <small>{r.correct}/{view.items.length}</small>
              <em>{r.score}</em>
            </li>
          ))}
        </ol>
        <div className="row center-row">
          <button className="btn primary" onClick={share}><Icon name="send" size={17} /> {t("du_share")}</button>
          <button className="btn" onClick={onBack}>{t("back")}</button>
        </div>
      </div>
      {view.you_played && view.your_answers && (
        <div className="card">
          <h3>{t("du_review")}</h3>
          <ul className="duel-review">
            {view.items.map((it, k) => {
              const a = view.your_answers![k];
              return (
                <li key={it.id} className={a?.right ? "ok" : "bad"}>
                  <Icon name={a?.right ? "safe" : "dangerous"} size={18} />
                  <div>
                    <p>{tr(it.text, lang)}</p>
                    <small><b>{it.scam ? t("scam") : t("safe")}</b> — {it.explain ? tr(it.explain, lang) : ""}</small>
                  </div>
                  <em>+{a?.points ?? 0}</em>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function DuelTab() {
  const { t } = useT();
  const app = useApp();
  const auth = useAuth();
  const [code, setCode] = useState(() => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("duel") ?? "");
  const [duel, setDuel] = useState<DuelView | null>(null);
  const [phase, setPhase] = useState<"lobby" | "play" | "result">("lobby");
  const [mine, setMine] = useState<DuelView[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (auth && app.online) api.myDuels(auth.token).then(setMine).catch((e) => { if ((e as ApiError).status === 401) setAuth(null); });
  }, [auth, app.online, phase]);

  if (!app.online) return <div className="card"><p className="note">{t("du_offline")}</p></div>;
  if (!auth) return <AuthCard />;

  async function create() {
    setErr("");
    try { const d = await api.createDuel(auth!.token); setDuel(d); setPhase("play"); } catch { setErr(t("err_generic")); }
  }
  async function join(e?: React.FormEvent) {
    e?.preventDefault();
    setErr("");
    try {
      const d = await api.duel(code.trim().toUpperCase(), auth!.token);
      setDuel(d);
      setPhase(d.you_played ? "result" : "play");
    } catch (e2) {
      setErr((e2 as ApiError).status === 404 ? t("du_not_found") : t("err_generic"));
    }
  }
  function open(d: DuelView) { setDuel(d); setPhase(d.you_played ? "result" : "play"); }

  if (phase === "play" && duel) return <Play duel={duel} auth={auth} onDone={(v) => { setDuel(v); setPhase("result"); }} />;
  if (phase === "result" && duel) return <Result duel={duel} auth={auth} onBack={() => { setPhase("lobby"); setDuel(null); }} />;

  return (
    <div className="duel-lobby">
      <div className="card me-bar" data-aos="fade-up">
        <Avatar look={PLAYER_AVATARS[app.avatar] ?? PLAYER_AVATARS[0]} size={48} />
        <div><small className="muted">{t("du_signed")}</small><b>{auth.nickname}</b></div>
        <button className="btn ghost small-btn" onClick={() => { api.logout(auth.token).catch(() => undefined); setAuth(null); }}>{t("du_logout")}</button>
      </div>
      <div className="duel-actions">
        <div className="card duel-new" data-aos="fade-up" data-aos-delay="60">
          <h3><Icon name="bolt" size={20} /> {t("du_new")}</h3>
          <p className="muted small">{t("du_new_d")}</p>
          <button className="btn primary big" onClick={create}>{t("du_create")}</button>
        </div>
        <form className="card duel-join" onSubmit={join} data-aos="fade-up" data-aos-delay="120">
          <h3><Icon name="live" size={20} /> {t("du_join")}</h3>
          <p className="muted small">{t("du_join_d")}</p>
          <div className="row">
            <input className="code-input" value={code} maxLength={6} placeholder="ABC123" onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label={t("du_code")} />
            <button className="btn" disabled={code.trim().length !== 6}>{t("join_room")}</button>
          </div>
        </form>
      </div>
      {err && <p className="note warn">{err}</p>}
      {mine.length > 0 && (
        <div className="card" data-aos="fade-up">
          <h3>{t("du_mine")}</h3>
          <ul className="duel-list">
            {mine.map((d) => {
              const me = d.results.find((r) => r.you);
              const rival = d.results.find((r) => !r.you);
              return (
                <li key={d.code}>
                  <button onClick={() => open(d)}>
                    <code>{d.code}</code>
                    <span>{me ? me.score : "—"} : {rival ? `${rival.score} (${rival.nickname})` : t("du_waiting_short")}</span>
                    <Icon name="arrow" size={18} className="more-go" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
