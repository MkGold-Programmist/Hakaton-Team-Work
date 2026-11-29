import type { ReactNode } from "react";
import { useT } from "../i18n";
import type { Verdict } from "../types";

export function Ring({ value, size = 132, label, sub }: { value: number; size?: number; label: string; sub?: string }) {
  const r = (size - 14) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  const color = v >= 60 ? "var(--ok)" : v >= 20 ? "var(--accent)" : "var(--muted)";
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-track" />
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-fill" stroke={color}
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="ring-label">
        <strong>{v}</strong>
        <span>{label}</span>
        {sub && <em>{sub}</em>}
      </div>
    </div>
  );
}

export function RiskGauge({ score, verdict }: { score: number; verdict: Verdict }) {
  const { t } = useT();
  return (
    <div className={`gauge v-${verdict}`}>
      <div className="gauge-bar"><div style={{ width: `${score}%` }} /></div>
      <div className="gauge-meta"><span>{t("risk")}</span><b>{score}/100</b></div>
    </div>
  );
}

export function Bar({ label, value, max, tone = "accent" }: { label: string; value: number; max: number; tone?: string }) {
  const pct = max ? Math.round((100 * value) / max) : 0;
  return (
    <div className="hbar">
      <span className="hbar-label">{label}</span>
      <div className="hbar-track"><div className={`hbar-fill t-${tone}`} style={{ width: `${pct}%` }} /></div>
      <b>{value}</b>
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  );
}

export function Dots({ n, of }: { n: number; of: number }) {
  return <span className="dots">{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? "on" : ""} />)}</span>;
}

export function shuffle<T>(arr: T[], seed = Math.random()): T[] {
  const a = [...arr];
  let s = Math.floor(seed * 2 ** 31) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "How it works": the 3 steps of a page, so nobody has to guess what to do. Steps come as "a|b|c". */
export function HowTo({ steps }: { steps: string }) {
  const { t } = useT();
  return (
    <details className="howto" open>
      <summary>{t("how")}</summary>
      <ol>{steps.split("|").map((s) => <li key={s}>{s}</li>)}</ol>
    </details>
  );
}
