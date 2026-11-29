// Статистика проверок (без текстов сообщений).
import { useEffect, useState } from "react";
import { useApp } from "../appContext";
import { Bar, PageHead } from "../components/ui";
import { useT, type TKey } from "../i18n";
import { api, type IntelStats } from "../lib/api";
import type { ScanLog } from "../lib/store";

function fromLocal(scans: ScanLog[]): IntelStats {
  const verdicts: Record<string, number> = { safe: 0, suspicious: 0, dangerous: 0 };
  const cats = new Map<string, number>();
  const days = new Map<string, number>();
  for (const s of scans) {
    verdicts[s.verdict] = (verdicts[s.verdict] ?? 0) + 1;
    for (const c of s.categories) cats.set(c, (cats.get(c) ?? 0) + 1);
    days.set(s.day, (days.get(s.day) ?? 0) + 1);
  }
  return {
    total: scans.length,
    verdicts,
    categories: [...cats].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    per_day: [...days].map(([day, count]) => ({ day, count })).sort((a, b) => a.day.localeCompare(b.day)).slice(-7),
  };
}

export default function Intel() {
  const { t } = useT();
  const app = useApp();
  const [server, setServer] = useState<IntelStats | null>(null);
  useEffect(() => {
    if (app.online) api.intel().then(setServer).catch(() => setServer(null));
  }, [app.online]);
  const s = app.online && server ? server : fromLocal(app.scans);
  const vmax = Math.max(1, ...Object.values(s.verdicts));
  const cmax = Math.max(1, ...s.categories.map((c) => c.count));
  const dmax = Math.max(1, ...s.per_day.map((d) => d.count));

  return (
    <div>
      <PageHead title={t("intel_title")} sub={t("intel_sub")}>
        <div className="progress-pill">{s.total} {t("total_scans").toLowerCase()}</div>
      </PageHead>
      <p className="note">{app.online && server ? t("intel_server") : t("intel_local")}</p>
      {s.total === 0 ? (
        <div className="card center"><p className="muted">{t("no_data")}</p><button className="btn primary" onClick={() => app.go("scan")}>{t("nav_scan")} →</button></div>
      ) : (
        <div className="grid two">
          <div className="card">
            <h3>{t("by_verdict")}</h3>
            <Bar label={t("verdict_dangerous")} value={s.verdicts.dangerous ?? 0} max={vmax} tone="bad" />
            <Bar label={t("verdict_suspicious")} value={s.verdicts.suspicious ?? 0} max={vmax} tone="warn" />
            <Bar label={t("verdict_safe")} value={s.verdicts.safe ?? 0} max={vmax} tone="ok" />
          </div>
          <div className="card">
            <h3>{t("by_category")}</h3>
            {s.categories.map((c) => <Bar key={c.category} label={t(`cat_${c.category}` as TKey) ?? c.category} value={c.count} max={cmax} />)}
          </div>
          <div className="card span2">
            <h3>{t("by_day")}</h3>
            <div className="columns">
              {s.per_day.map((d) => (
                <div key={d.day} className="col"><div style={{ height: `${(100 * d.count) / dmax}%` }} /><b>{d.count}</b><small>{d.day.slice(5)}</small></div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
