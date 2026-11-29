import { useEffect, useRef, useState } from "react";
import { useApp } from "../appContext";
import { HowTo, PageHead, RiskGauge } from "../components/ui";
import { Icon } from "../components/Icon";
import { Breakdown, XRayText } from "../components/XRay";
import { handoff } from "../lib/handoff";
import { CHALLENGE, RULES, tr } from "../content";
import { useT, type TKey } from "../i18n";
import { scanOffline } from "../lib/analyzer";
import { api } from "../lib/api";
import { toJpegBase64 } from "../lib/image";
import { ReportPlan } from "../components/ReportPlan";
import type { ScanResult } from "../types";

const EXAMPLES = ["c1", "c2", "c9", "c6"].map((id) => CHALLENGE.items.find((i) => i.id === id)!);
const ADVICE: Record<ScanResult["verdict"], TKey[]> = {
  safe: ["adv_safe_1", "adv_safe_2"],
  suspicious: ["adv_sus_1", "adv_sus_2", "adv_sus_3"],
  dangerous: ["adv_dan_1", "adv_dan_2", "adv_dan_3", "adv_dan_4"],
};

interface BarcodeDetectorLike { detect(src: ImageBitmapSource): Promise<{ rawValue: string }[]> }

export default function Scanner() {
  const { t, lang } = useT();
  const app = useApp();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [note, setNote] = useState("");
  const [scanned, setScanned] = useState("");
  const [aiState, setAiState] = useState<"idle" | "loading" | "none">("idle");
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Text typed on the home screen: check it right away.
  useEffect(() => {
    const v = handoff.take();
    if (v) { setText(v); run(v); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(value = text) {
    const input = value.trim().slice(0, 4000);
    if (!input) return;
    setBusy(true);
    setNote("");
    let r: ScanResult;
    try {
      r = app.online ? await api.scan(input, lang) : scanOffline(input, lang);
    } catch {
      r = scanOffline(input, lang); // server hiccup: never leave the user without an answer
    }
    setResult(r);
    setScanned(input);
    if (!app.online) app.logScan(r);
    setBusy(false);
    // The verdict is already on screen; the AI explanation arrives a few seconds later.
    if (app.online && app.engines?.llm && !r.ai) {
      setAiState("loading");
      try {
        const { ai } = await api.explain(input, lang);
        setResult((cur) => (cur && cur === r ? { ...cur, ai } : cur));
        setAiState(ai ? "idle" : "none");
      } catch {
        setAiState("none");
      }
    } else setAiState("idle");
  }

  /** A photo: QR code → its link; otherwise (online, with an AI key) read the text off the screenshot. */
  async function onImage(file: File) {
    setNote("");
    const qr = await readQr(file);
    if (qr) {
      setText(qr);
      return run(qr);
    }
    if (!app.online || !app.engines?.llm) return setNote(t("shot_need_server"));
    setReading(true);
    try {
      const img = await toJpegBase64(file);
      const { text: found, result: r } = await api.scanImage(img.base64, img.mime, lang);
      setText(found);
      setScanned(found);
      setResult(r);
      setAiState(r.ai ? "idle" : "none");
    } catch (e) {
      setNote((e as { status?: number }).status === 422 ? t("shot_no_text") : t("shot_failed"));
    } finally {
      setReading(false);
    }
  }

  async function readQr(file: File): Promise<string | null> {
    const Detector = (window as unknown as { BarcodeDetector?: new (o: object) => BarcodeDetectorLike }).BarcodeDetector;
    if (!Detector) return null;
    try {
      const codes = await new Detector({ formats: ["qr_code"] }).detect(await createImageBitmap(file));
      return codes[0]?.rawValue ?? null;
    } catch {
      return null;
    }
  }

  const catLabel = (c: string) => t(`cat_${c}` as TKey) || c;

  return (
    <div>
      <PageHead title={t("scan_title")} sub={t("scan_sub")} />
      <HowTo steps={t("help_scan")} />
      <div className="card scan-box">
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={t("scan_ph")} rows={5} maxLength={4000}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) run(); }} />
        <div className="scan-actions">
          <button className="btn primary" onClick={() => run()} disabled={busy || !text.trim()}>{busy ? "…" : t("scan_btn")}</button>
          <button className="btn" onClick={() => fileRef.current?.click()} disabled={reading}>
            <Icon name={reading ? "hourglass" : "image"} size={18} />{reading ? t("shot_reading") : t("shot_btn")}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onImage(f); e.target.value = ""; }} />
        </div>
        <div className="examples">
          <span>{t("scan_examples")}:</span>
          {EXAMPLES.map((ex, i) => (
            <button key={ex.id} className="chip" onClick={() => { const v = tr(ex.text, lang); setText(v); run(v); }}>#{i + 1} {tr(ex.text, lang).slice(0, 34)}…</button>
          ))}
        </div>
        {note && <p className="note warn">{note}</p>}
        {text.trim() && text !== scanned && (
          <div className="live-xray">
            <h3>{t("xray_title")}</h3>
            <p className="muted small">{t("xray_live")}</p>
            <XRayText text={text} />
          </div>
        )}
      </div>

      {result && (
        <div className={`card verdict-card v-${result.verdict}`} aria-live="polite">
          <div className="verdict-head">
            <span className={`verdict-icon vi-${result.verdict}`}><Icon name={result.verdict} size={30} /></span>
            <div>
              <h2>{t(`verdict_${result.verdict}` as TKey)}</h2>
              <div className="engine-tags">
                <span>{t("engines")}:</span>
                <em className="on">{t("eng_rules")}</em>
                <em className={result.engines.ml ? "on" : ""}>{t("eng_ml")}{result.ml_probability !== null ? ` ${Math.round(result.ml_probability * 100)}%` : ""}</em>
                <em className={result.ai ? "on" : ""}>{t("eng_llm")}</em>
              </div>
            </div>
          </div>
          <RiskGauge score={result.score} verdict={result.verdict} />

          <h3>{t("xray_title")}</h3>
          <p className="muted small">{t("xray_hint")}</p>
          <XRayText text={scanned} />

          <h3>{t("bd_title")}</h3>
          <Breakdown findings={result.findings} score={result.score} ruleScore={result.rule_score} />

          {!result.ai && aiState === "loading" && (
            <div className="ai-box loading"><h4><Icon name="sparkles" size={18} /> {t("ai_label")}</h4><p className="muted">{t("ai_thinking")}</p></div>
          )}
          {result.ai && (
            <div className="ai-box">
              <h4><Icon name="sparkles" size={18} /> {t("ai_label")}</h4>
              <p>{result.ai.summary}</p>
              {result.ai.advice.length > 0 && <ul>{result.ai.advice.map((a) => <li key={a}>{a}</li>)}</ul>}
            </div>
          )}

          <h3>{t("advice")}</h3>
          <ol className="advice">{ADVICE[result.verdict].map((k) => <li key={k}>{t(k)}</li>)}</ol>

          {result.verdict !== "safe" && <div className="card report-card"><ReportPlan scan={result} text={scanned} /></div>}

          <details className="more-details">
          <summary>{t("findings")} ({result.findings.length})</summary>
          {result.findings.length === 0 && <p className="muted">{t("no_findings")}</p>}
          <ul className="findings">
            {result.findings.map((f) => (
              <li key={f.id} className={f.weight < 0 ? "good" : f.weight >= 25 ? "high" : "mid"}>
                <div className="f-head">
                  <b>{f.title}</b>
                  <span className="tag">{catLabel(f.category)} · {f.weight > 0 ? "+" : ""}{f.weight}</span>
                </div>
                <p>{f.explain}</p>
                {f.evidence.length > 0 && <div className="evidence">{f.evidence.map((e) => <code key={e}>{e}</code>)}</div>}
              </li>
            ))}
          </ul>

          {result.urls.length > 0 && (
            <>
              <h3>{t("links")}</h3>
              <ul className="urls">
                {result.urls.map((u) => (
                  <li key={u.url}>
                    <code>{u.host}</code>
                    {u.checks.length ? u.checks.map((c) => <span key={c} className="tag bad">{tr(RULES.url_checks.checks[c].title, lang)}</span>)
                      : <span className="tag ok">{t("link_ok")}</span>}
                  </li>
                ))}
              </ul>
            </>
          )}

          </details>
          <p className="fine"><Icon name="lock" size={14} /> {t("privacy")}</p>
        </div>
      )}
    </div>
  );
}
