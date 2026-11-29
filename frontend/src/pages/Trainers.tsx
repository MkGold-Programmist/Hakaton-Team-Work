// Hub of all trainers, so the main menu stays short and nobody has to guess where things are.
import { useApp, type Page } from "../appContext";
import { Icon, IconTile, type IconName } from "../components/Icon";
import { PageHead } from "../components/ui";
import { useT, type TKey } from "../i18n";

const ITEMS: { page: Page; icon: IconName; title: TKey; desc: TKey; tone?: "accent" | "bad" | "warn" }[] = [
  { page: "story", icon: "flag", title: "story_title", desc: "story_sub" },
  { page: "call", icon: "call", title: "call_title", desc: "path3_d" },
  { page: "hunt", icon: "hunt", title: "hunt_title", desc: "path2_d" },
  { page: "sim", icon: "sim", title: "sim_title", desc: "sim_sub" },
  { page: "rogues", icon: "shield", title: "rog_title", desc: "rog_sub", tone: "warn" },
  { page: "lab", icon: "lab", title: "lab_title", desc: "lab_sub", tone: "bad" },
];

export default function Trainers() {
  const { t } = useT();
  const app = useApp();
  return (
    <div>
      <PageHead title={t("tr_title")} sub={t("tr_sub")} />
      <div className="hub">
        {ITEMS.map((it, i) => (
          <button key={it.page} data-aos="fade-up" data-aos-delay={i * 60} className={`hub-card ${i === 0 ? "wide" : ""}`} onClick={() => app.go(it.page)}>
            <IconTile name={it.icon} tone={it.tone} size={24} />
            <span className="hub-text">
              <b>{t(it.title)}</b>
              <span>{t(it.desc)}</span>
            </span>
            <Icon name="arrow" size={20} className="more-go" />
          </button>
        ))}
      </div>
    </div>
  );
}
