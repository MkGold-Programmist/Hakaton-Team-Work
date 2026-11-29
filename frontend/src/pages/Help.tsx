// A standalone «Where to report» page: the same plan, opened from the home «What happened?» tiles and the helper.
import { PageHead } from "../components/ui";
import { ReportPlan } from "../components/ReportPlan";
import { useT } from "../i18n";

export default function Help() {
  const { t } = useT();
  const initial = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("s");
  return (
    <div className="help-page">
      <PageHead title={t("rp_title")} sub={t("rp_sub")} />
      <div className="card" data-aos="fade-up">
        <ReportPlan initial={initial === "paid" || initial === "clicked" ? initial : "seen"} />
      </div>
    </div>
  );
}
