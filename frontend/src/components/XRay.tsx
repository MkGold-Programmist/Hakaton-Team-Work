import { useMemo, useState } from "react";
import { RULES } from "../content";
import { useT } from "../i18n";
import { tone, xray, type Hit } from "../lib/xray";
import type { Finding } from "../types";

/** The message with every suspicious phrase underlined. Tap a phrase to see why. */
export function XRayText({ text, compact = false }: { text: string; compact?: boolean }) {
  const { t, lang } = useT();
  const segments = useMemo(() => xray(text, lang), [text, lang]);
  const [open, setOpen] = useState<number | null>(null);
  const picked = segments.find((s) => s.start === open);
  const any = segments.some((s) => s.hits.length);

  return (
    <div className={`xray ${compact ? "compact" : ""}`}>
      <p className="xray-text">
        {segments.map((s) => {
          const k = tone(s.hits);
          if (!k) return <span key={s.start}>{s.text}</span>;
          return (
            <button key={s.start} type="button" className={`mark m-${k} ${open === s.start ? "open" : ""}`}
              onClick={() => setOpen(open === s.start ? null : s.start)} aria-expanded={open === s.start}>
              {s.text}
            </button>
          );
        })}
      </p>
      {picked && <HitList hits={picked.hits} />}
      {!compact && (
        <div className="legend">
          <span><i className="m-bad" />{t("legend_bad")}</span>
          <span><i className="m-warn" />{t("legend_warn")}</span>
          <span><i className="m-good" />{t("legend_good")}</span>
        </div>
      )}
      {!compact && !any && <p className="muted small">{t("xray_empty")}</p>}
    </div>
  );
}

export function HitList({ hits }: { hits: Hit[] }) {
  return (
    <ul className="hitlist">
      {hits.map((h) => (
        <li key={h.id} className={`m-${tone([h])}`}>
          <b>{h.title}</b> <span className="pts">{h.weight > 0 ? "+" : ""}{h.weight}</span>
          <p>{h.explain}</p>
        </li>
      ))}
    </ul>
  );
}

/** Shows the score as a sum: each sign is a block on a 0–100 track with the two thresholds marked. */
export function Breakdown({ findings, score, ruleScore }: { findings: Finding[]; score: number; ruleScore: number }) {
  const { t } = useT();
  const { suspicious: s, dangerous: d } = RULES.thresholds;
  const pos = findings.filter((f) => f.weight > 0);
  const neg = findings.filter((f) => f.weight < 0);
  const ml = Math.max(0, score - ruleScore);
  let left = 0;
  const blocks = pos.map((f) => {
    const w = Math.max(0, Math.min(f.weight, 100 - left));
    const b = { f, from: left, w };
    left += w;
    return b;
  });
  return (
    <div className="breakdown">
      <p className="muted small">{t("bd_hint").replace("{s}", String(s)).replace("{d}", String(d))}</p>
      <div className="bd-track" role="img" aria-label={`${score}/100`}>
        <div className="bd-zone z-safe" style={{ width: `${s}%` }}><span>{t("zone_safe")}</span></div>
        <div className="bd-zone z-sus" style={{ width: `${d - s}%` }}><span>{t("zone_sus")}</span></div>
        <div className="bd-zone z-dan" style={{ width: `${100 - d}%` }}><span>{t("zone_dan")}</span></div>
        <div className="bd-fill" style={{ width: `${score}%` }} />
        <div className="bd-pin" style={{ left: `${score}%` }}><b>{score}</b></div>
      </div>
      <ul className="bd-list">
        {blocks.map(({ f }) => <li key={f.id}><span>{f.title}</span><b>+{f.weight}</b></li>)}
        {neg.map((f) => <li key={f.id} className="good"><span>{f.title}</span><b>{f.weight}</b></li>)}
        {ml > 0 && <li><span>{t("bd_ml")}</span><b>+{ml}</b></li>}
        <li className="total"><span>{t("bd_total")} {pos.reduce((a, f) => a + f.weight, 0) + neg.reduce((a, f) => a + f.weight, 0) + ml > 100 ? "(max 100)" : ""}</span><b>{score}</b></li>
      </ul>
    </div>
  );
}
