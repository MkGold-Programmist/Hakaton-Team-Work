import { Icon } from "./Icon";
import { Owl } from "./Avatar";
// «Хирад» (Tajik: wisdom) — the owl helper in the corner of every page.
// Online with an AI key: answers come from the server (Gemini or another LLM), and a forwarded message is checked
// by the scanner first. Otherwise it answers locally with the same rule engine and ready-made advice.
import { useEffect, useRef, useState } from "react";
import { useApp } from "../appContext";
import { useT, type TKey } from "../i18n";
import { ACTIONS, answerLocally, VERDICT_KEY, type Action } from "../lib/assistantLocal";
import { api, type ChatTurn } from "../lib/api";
import { handoff } from "../lib/handoff";
import type { ScanResult } from "../types";

interface Msg {
  role: "user" | "assistant";
  text?: string;      // free text (user input or an AI reply)
  key?: TKey;         // local ready-made answer, re-translated when the language changes
  note?: TKey;        // small note above the answer (e.g. "the AI didn't answer")
  scan?: ScanResult;
  source?: string;    // the checked message, to open it in the scanner
  actions?: Action[];
}


export default function Assistant() {
  const { t, lang } = useT();
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const ai = app.online && !!app.engines?.llm;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);
  useEffect(() => {
    // On phones the panel is a full-screen sheet: lock the page behind it and don't pop the keyboard up uninvited.
    document.body.classList.toggle("as-open", open);
    if (open && window.matchMedia("(min-width: 901px)").matches) inputRef.current?.focus();
    return () => document.body.classList.remove("as-open");
  }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Other parts of the site can ask a question for the user (e.g. the «What happened?» buttons).
  const sendRef = useRef<(text: string) => void>(() => undefined);
  useEffect(() => {
    const onAsk = (e: Event) => {
      setOpen(true);
      const text = (e as CustomEvent<string>).detail;
      if (text) setTimeout(() => sendRef.current(text), 50);
    };
    window.addEventListener("assistant:ask", onAsk);
    return () => window.removeEventListener("assistant:ask", onAsk);
  }, []);

  const textOf = (m: Msg) => m.text ?? (m.key ? t(m.key) : m.scan ? t(VERDICT_KEY[m.scan.verdict]) : "");

  async function send(raw: string) {
    const text = raw.trim().slice(0, 2000);
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    let reply: Msg;
    const local = (note?: TKey, serverScan?: ScanResult | null): Msg => {
      const a = answerLocally(text, lang);
      const scan = serverScan ?? a.scan;
      return { role: "assistant", key: scan ? undefined : a.key, scan, source: scan ? text : undefined, actions: a.actions, note };
    };
    if (ai) {
      try {
        const history: ChatTurn[] = next.slice(-8).map((m) => ({ role: m.role, content: textOf(m).slice(0, 2000) || "…" }));
        const r = await api.assistant(history, lang);
        reply = r.reply
          ? { role: "assistant", text: r.reply, scan: r.scan ?? undefined, source: r.scan ? text : undefined,
              actions: r.actions.filter((x): x is Action => (ACTIONS as string[]).includes(x)) }
          : local("as_error", r.scan);
      } catch {
        reply = local("as_error");
      }
    } else {
      reply = local();
    }
    setMsgs((m) => [...m, reply]);
    setBusy(false);
  }

  sendRef.current = send;

  function go(a: Action) {
    setOpen(false);
    app.go(a);
  }
  function openInScanner(text: string) {
    handoff.put(text);
    go("scan");
  }

  return (
    <>
      {!open && (
        <button className="as-fab" onClick={() => setOpen(true)} aria-label={t("as_open")}>
          <span className="as-fab-ico" aria-hidden><Owl size={34} /></span>
          <span className="as-fab-text">{t("as_name")}</span>
        </button>
      )}
      {open && (
        <section className="as-panel" role="dialog" aria-label={`${t("as_name")} — ${t("as_role")}`}>
          <header className="as-head">
            <span className="as-ava" aria-hidden><Owl size={36} /></span>
            <div>
              <b>{t("as_name")}</b>
              <small><i className={ai ? "on" : ""} />{t("as_role")} · {ai ? t("as_ai") : t("as_local")}</small>
            </div>
            <button className="as-x" onClick={() => setOpen(false)} aria-label={t("as_close")}><Icon name="close" size={18} /></button>
          </header>

          <div className="as-list" ref={listRef} aria-live="polite">
            <div className="as-msg bot"><p>{t("as_hello")}</p></div>
            {msgs.length === 0 && (
              <div className="as-quick">
                {(["as_q1", "as_q2", "as_q3", "as_q4"] as TKey[]).map((k) => (
                  <button key={k} className="chip" onClick={() => send(t(k))}>{t(k)}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`as-msg ${m.role === "user" ? "me" : "bot"}`}>
                {m.note && <small className="as-note">{t(m.note)}</small>}
                {m.scan && (
                  <div className={`as-scan v-${m.scan.verdict}`}>
                    <div className="as-scan-head">
                      <Icon name={m.scan.verdict} size={17} />
                      <b>{t("as_checked")}: {t(`verdict_${m.scan.verdict}` as TKey)}</b>
                      <em>{m.scan.score}/100</em>
                    </div>
                    {m.scan.findings.filter((f) => f.weight > 0).length > 0 && (
                      <ul>{m.scan.findings.filter((f) => f.weight > 0).slice(0, 3).map((f) => <li key={f.id}>{f.title}</li>)}</ul>
                    )}
                  </div>
                )}
                {textOf(m) && <p>{textOf(m)}</p>}
                {(m.actions?.length || m.source) && (
                  <div className="as-actions">
                    {m.source && <button className="chip strong" onClick={() => openInScanner(m.source!)}>{t("as_open_scan")}</button>}
                    {m.actions?.filter((a) => !(a === "scan" && m.source)).map((a) => (
                      <button key={a} className="chip" onClick={() => go(a)}>{t(`act_${a}` as TKey)}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="as-msg bot typing"><span /><span /><span /><small className="sr-only">{t("as_typing")}</small></div>}
          </div>

          <form className="as-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <textarea ref={inputRef} rows={2} value={input} maxLength={2000} placeholder={t("as_ph")} aria-label={t("as_ph")}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} />
            <button className="btn primary" disabled={busy || !input.trim()} aria-label={t("as_send")}><Icon name="send" size={18} /></button>
          </form>
          <p className="as-privacy"><Icon name="lock" size={12} /> {t("as_privacy")}</p>
        </section>
      )}
    </>
  );
}
