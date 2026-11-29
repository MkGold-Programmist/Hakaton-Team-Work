// «Что делать и куда обращаться»: pick what happened, steps appear one by one, contacts, and a ready
// police-report draft filled from the scan (digits masked). Everything stays in the browser.
import { useMemo, useState } from "react";
import { useT, type TKey } from "../i18n";
import type { ScanResult } from "../types";
import { Icon, IconTile, type IconName } from "./Icon";

type Situation = "seen" | "clicked" | "paid";
const SITUATIONS: { id: Situation; icon: IconName; tone: "accent" | "warn" | "bad" }[] = [
  { id: "seen", icon: "mail", tone: "accent" },
  { id: "clicked", icon: "suspicious", tone: "warn" },
  { id: "paid", icon: "dangerous", tone: "bad" },
];
const CONTACTS: { key: TKey; icon: IconName }[] = [
  { key: "rp_c_police", icon: "lab" },
  { key: "rp_c_bank", icon: "lock" },
  { key: "rp_c_nbt", icon: "intel" },
  { key: "rp_c_operator", icon: "call" },
  { key: "rp_c_app", icon: "flag" },
];

export function ReportPlan({ scan, text, initial = "seen" }: { scan?: ScanResult | null; text?: string; initial?: Situation }) {
  const { t, lang } = useT();
  const [sit, setSit] = useState<Situation>(initial);
  const [draftOpen, setDraftOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const steps = t(`rp_${sit}` as TKey).split("|");

  const draft = useMemo(() => {
    const masked = text ? text.replace(/\d{3,}/g, (m) => "•".repeat(m.length)).replace(/\s+/g, " ").slice(0, 600) : "____________________";
    const links = scan?.urls.length ? scan.urls.map((u) => u.host).join(", ") : "____________________";
    const signs = scan ? scan.findings.filter((f) => f.weight > 0).map((f) => f.title).join("; ") || "—" : "____________________";
    const date = new Date().toLocaleDateString(lang === "en" ? "en-GB" : "ru-RU");
    return t("rp_template").replace("{date}", date).replace("{channel}", t("rp_channel_default"))
      .replace("{links}", links).replace("{text}", masked).replace("{signs}", signs);
  }, [scan, text, lang, t]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the text is still visible to select by hand */
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([draft], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "zayavlenie.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="report" aria-labelledby="rp-h">
      <h3 id="rp-h"><Icon name="shield" size={20} /> {t("rp_title")}</h3>
      <p className="muted small">{t("rp_sub")}</p>
      <div className="rp-sits" role="tablist">
        {SITUATIONS.map((s) => (
          <button key={s.id} role="tab" aria-selected={sit === s.id} className={`rp-sit ${sit === s.id ? "on" : ""}`} onClick={() => setSit(s.id)}>
            <IconTile name={s.icon} tone={s.tone} size={20} /> <span>{t(`rp_s_${s.id}` as TKey)}</span>
          </button>
        ))}
      </div>
      <ol key={sit} className={`rp-steps t-${sit}`}>
        {steps.map((st, i) => <li key={i} style={{ animationDelay: `${i * 90}ms` }}>{st}</li>)}
      </ol>
      <h4>{t("rp_contacts")}</h4>
      <ul className="rp-contacts">
        {CONTACTS.map((c) => {
          const [name, how] = t(c.key).split("|");
          return <li key={c.key}><IconTile name={c.icon} size={18} /><span><b>{name}</b><small>{how}</small></span></li>;
        })}
      </ul>
      <button className="btn" onClick={() => setDraftOpen((o) => !o)} aria-expanded={draftOpen}>
        <Icon name="sim" size={17} /> {t("rp_statement")}
      </button>
      {draftOpen && (
        <div className="rp-draft">
          <p className="muted small">{t("rp_statement_d")}</p>
          <textarea readOnly value={draft} rows={14} aria-label={t("rp_statement")} />
          <div className="row">
            <button className="btn primary" onClick={copy}><Icon name={copied ? "safe" : "sim"} size={17} /> {copied ? t("rp_copied") : t("rp_copy")}</button>
            <button className="btn" onClick={download}><Icon name="arrow" size={17} style={{ transform: "rotate(90deg)" }} /> {t("rp_download")}</button>
          </div>
        </div>
      )}
      <p className="fine">{t("rp_note")}</p>
    </section>
  );
}
