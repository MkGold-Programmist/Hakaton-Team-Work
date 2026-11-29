// Страница «Виджет и приложение»: живой виджет 4×3, код для сайтов, установка.
import { useState } from "react";
import { PageHead } from "../components/ui";
import { Icon, IconTile, type IconName } from "../components/Icon";
import { useT, type TKey } from "../i18n";
import { isIos, usePwa } from "../lib/pwa";
import type { Lang } from "../types";

type Mode = "inline" | "button";

const APK = "https://github.com/MkGold-Programmist/Hakaton-Team-Work/releases/download/android-latest/cyberguard-tj.apk";

/** Как выглядит Android-виджет 4×3 на рабочем столе. */
function PhoneWidgetMock() {
  const { t } = useT();
  return (
    <div className="pw-phone" aria-hidden>
      <div className="pw-clock"><b>09:41</b><span>Душанбе · +12°</span></div>
      <div className="pw-widget">
        <div className="pw-head"><span className="pw-logo"><Icon name="shield" size={18} /></span><div><b>CYBERGUARD TJ</b><small>{t("wgm_sub")}</small></div></div>
        <div className="pw-paste"><Icon name="mail" size={20} /> {t("wgm_paste")}</div>
        <div className="pw-tiles">
          <span><Icon name="sim" size={20} />{t("wgm_type")}</span>
          <span><Icon name="image" size={20} />{t("wgm_photo")}</span>
          <span><Icon name="widget" size={20} />QR</span>
        </div>
        <div className="pw-last"><Icon name="dangerous" size={14} /> {t("wgm_last")}</div>
      </div>
      <div className="pw-apps">{[0, 1, 2, 3].map((i) => <i key={i} />)}</div>
    </div>
  );
}
type WTheme = "auto" | "light" | "dark";

function CopyCode({ code }: { code: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); } catch {
      const ta = document.createElement("textarea"); ta.value = code; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1600);
  };
  return (
    <div className="wg-code">
      <pre><code>{code}</code></pre>
      <button className="btn ghost small-btn" onClick={copy}>{done ? t("wg_copied") : t("wg_copy")}</button>
    </div>
  );
}

export default function Widget() {
  const { t, lang } = useT();
  const pwa = usePwa();
  const [mode, setMode] = useState<Mode>("inline");
  const [wLang, setWLang] = useState<Lang>(lang);
  const [theme, setTheme] = useState<WTheme>("auto");
  const origin = window.location.origin;
  const src = `/widget.html?lang=${wLang}${theme === "auto" ? "" : `&theme=${theme}`}`;
  const attrs = [mode === "button" ? ' data-mode="button"' : "", wLang !== "ru" ? ` data-lang="${wLang}"` : "", theme !== "auto" ? ` data-theme="${theme}"` : ""].join("");
  const snippet = `<script src="${origin}/embed.js"${attrs} async></script>`;
  const iframe = `<iframe src="${origin}${src}" title="CYBERGUARD TJ" style="width:100%;max-width:460px;aspect-ratio:4/3;border:0;border-radius:18px" loading="lazy"></iframe>`;

  const perks: { icon: IconName; key: TKey }[] = [
    { icon: "lock", key: "wg_p_offline" },
    { icon: "send", key: "wg_p_share" },
    { icon: "bolt", key: "wg_p_fast" },
    { icon: "shield", key: "wg_p_private" },
  ];

  return (
    <div className="wg-page">
      <PageHead title={t("wg_title")} sub={t("wg_sub")} />

      <section className="card pw-section" data-aos="fade-up">
        <PhoneWidgetMock />
        <div className="pw-text">
          <h2>{t("wg_phone")}</h2>
          <p className="muted">{t("wg_phone_sub")}</p>
          <a className="btn primary big" href={APK}><Icon name="arrow" size={18} style={{ transform: "rotate(90deg)" }} /> {t("wg_apk")}</a>
          <p className="small muted">{t("wg_apk_note")}</p>
          <p className="wg-hint"><Icon name="sparkles" size={16} /> {t("wg_iphone")}</p>
          <code className="pw-url">{origin}/widget.html</code>
        </div>
      </section>

      <section className="wg-grid">
        <div className="card wg-preview" data-aos="fade-up">
          <div className="wg-bar">
            <b>{t("wg_preview")}</b>
            <div className="seg" role="group" aria-label={t("wg_theme")}>
              {(["auto", "light", "dark"] as WTheme[]).map((v) => (
                <button key={v} className={theme === v ? "active" : ""} onClick={() => setTheme(v)}>
                  <Icon name={v === "auto" ? "auto" : v === "light" ? "sun" : "moon"} size={15} label={t(`theme_${v}` as TKey)} />
                </button>
              ))}
            </div>
            <div className="seg" role="group" aria-label="Language">
              {(["tg", "ru", "en"] as Lang[]).map((l) => (
                <button key={l} className={wLang === l ? "active" : ""} onClick={() => setWLang(l)}>{l === "tg" ? "ТҶ" : l.toUpperCase()}</button>
              ))}
            </div>
          </div>
          <div className="wg-frame">
            <iframe key={src} src={src} title="CYBERGUARD TJ widget" />
          </div>
          <p className="muted small">{t("wg_ratio")} · <a href={src} target="_blank" rel="noopener">{t("wg_open")} <Icon name="arrow" size={13} /></a></p>
        </div>

        <div className="card wg-embed" data-aos="fade-up" data-aos-delay="80">
          <h2>{t("wg_embed")}</h2>
          <p className="muted">{t("wg_embed_sub")}</p>
          <div className="seg wg-mode" role="group">
            <button className={mode === "inline" ? "active" : ""} onClick={() => setMode("inline")}>{t("wg_inline")}</button>
            <button className={mode === "button" ? "active" : ""} onClick={() => setMode("button")}>{t("wg_button")}</button>
          </div>
          <p className="small">{t(mode === "inline" ? "wg_inline_sub" : "wg_button_sub")}</p>
          <CopyCode code={snippet} />
          <details className="wg-more">
            <summary>{t("wg_iframe")}</summary>
            <CopyCode code={iframe} />
          </details>
          <ul className="wg-steps">
            <li>{t("wg_s1")}</li>
            <li>{t("wg_s2")}</li>
            <li>{t("wg_s3")}</li>
          </ul>
        </div>
      </section>

      <section className="card wg-pwa" data-aos="fade-up">
        <div className="wg-pwa-head">
          <img src="/icons/icon-192.png" alt="" width={64} height={64} />
          <div>
            <h2>{t("wg_pwa")}</h2>
            <p className="muted">{t("wg_pwa_sub")}</p>
          </div>
          {pwa.installed ? (
            <span className="wg-done"><Icon name="safe" size={18} /> {t("wg_installed")}</span>
          ) : pwa.canInstall ? (
            <button className="btn primary" onClick={pwa.install}><Icon name="plane" size={17} /> {t("wg_install")}</button>
          ) : null}
        </div>
        {!pwa.installed && !pwa.canInstall && (
          <p className="wg-hint"><Icon name="sparkles" size={16} /> {t(isIos() ? "wg_ios" : "wg_manual")}</p>
        )}
        <div className="wg-perks">
          {perks.map((p) => (
            <div key={p.key} className="wg-perk"><IconTile name={p.icon} size={19} /><span>{t(p.key)}</span></div>
          ))}
        </div>
      </section>
    </div>
  );
}
