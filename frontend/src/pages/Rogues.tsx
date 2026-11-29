// «Лица обмана» — flip cards. Front: the trustworthy mask. Back: the hooded person behind it,
// their typical phrases and how to recognise them, with a link to the matching trainer.
import { useState } from "react";
import { useApp } from "../appContext";
import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { PageHead } from "../components/ui";
import { tr } from "../content";
import { ROGUE_LOOKS } from "../data/characters";
import { ROGUES, type Rogue } from "../data/rogues";
import { useT } from "../i18n";
import { handoff } from "../lib/handoff";

function RogueCard({ r }: { r: Rogue }) {
  const { t, lang } = useT();
  const app = useApp();
  const [open, setOpen] = useState(false);
  const looks = ROGUE_LOOKS[r.id];
  const train = () => {
    handoff.openItem(r.page, r.item, "rogues");
    app.go(r.page);
  };
  return (
    <div className={`rogue ${open ? "open" : ""}`}>
      <div className="rogue-inner">
        <button className="rogue-face rogue-front" onClick={() => setOpen(true)} aria-expanded={open} disabled={open}>
          <Avatar look={looks.mask} size={128} />
          <small>{t("rog_pretends")}</small>
          <h3>{tr(r.mask, lang)}</h3>
          <q>{tr(r.phrases[0], lang)}</q>
          <span className="rogue-cta"><Icon name="scan" size={16} /> {t("rog_flip")}</span>
        </button>
        <div className="rogue-face rogue-back" aria-hidden={!open}>
          <div className="rogue-back-head">
            <Avatar look={looks.real} size={64} />
            <div>
              <small>{t("rog_really")}</small>
              <h3>{tr(r.real, lang)}</h3>
            </div>
          </div>
          <h4>{t("rog_says")}</h4>
          <ul className="rogue-says">{r.phrases.map((p) => <li key={p.ru}>«{tr(p, lang)}»</li>)}</ul>
          <h4>{t("rog_signs")}</h4>
          <ul className="rogue-signs">{r.signs.map((s) => <li key={s.ru}><Icon name="flag" size={14} /> {tr(s, lang)}</li>)}</ul>
          <div className="row">
            <button className="btn primary" onClick={train} tabIndex={open ? 0 : -1}>{t("rog_train")} <Icon name="arrow" size={16} /></button>
            <button className="btn ghost" onClick={() => setOpen(false)} tabIndex={open ? 0 : -1}>{t("rog_back")}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Rogues() {
  const { t } = useT();
  return (
    <div>
      <PageHead title={t("rog_title")} sub={t("rog_sub")} />
      <div className="rogues">{ROGUES.map((r, i) => <div key={r.id} data-aos="zoom-in-up" data-aos-delay={(i % 3) * 80}><RogueCard r={r} /></div>)}</div>
    </div>
  );
}
