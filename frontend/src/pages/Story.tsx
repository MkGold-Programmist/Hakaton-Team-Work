// «История семьи Каримовых» — a level map. Each level is one family member's scam story and opens the
// matching trainer; passing it (60+) unlocks the next. Progress comes from the same best scores as Cyber IQ.
import { useApp, type Page } from "../appContext";
import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { tr } from "../content";
import { FAMILY, PLAYER_AVATARS } from "../data/characters";
import { HEROES, LEVELS, starsFor, type Level, type StoryHero } from "../data/story";
import { useT } from "../i18n";
import { handoff } from "../lib/handoff";

function Stars({ n, size = 16 }: { n: number; size?: number }) {
  return (
    <span className="stars" aria-label={`${n}/3`}>
      {[0, 1, 2].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" className={i < n ? "on" : ""} aria-hidden>
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}

export default function Story() {
  const { t, lang } = useT();
  const app = useApp();

  const scoreOf = (l: Level): number | undefined =>
    l.module === "hunt" ? (app.huntBest || undefined) : l.module === "blitz" ? app.best.blitz?.blitz : app.best[l.module]?.[l.item!];
  const stars = LEVELS.map((l) => starsFor(scoreOf(l)));
  const passed = stars.filter((s) => s > 0).length;
  const current = stars.findIndex((s) => s === 0); // first level not yet passed; -1 = all done
  const totalStars = stars.reduce((a, b) => a + b, 0);

  function play(l: Level) {
    if (l.item) handoff.openItem(l.page as Page, l.item, "story");
    app.go(l.page as Page);
  }

  return (
    <div className="story">
      <section className="story-head card">
        <Avatar look={PLAYER_AVATARS[app.avatar] ?? PLAYER_AVATARS[0]} size={76} />
        <div className="story-head-text">
          <h1>{t("story_title")}</h1>
          <p className="muted">{t("story_sub")}</p>
          <div className="story-meter">
            <div className="story-bar"><div style={{ width: `${(100 * passed) / LEVELS.length}%` }} /></div>
            <span><b>{passed}/{LEVELS.length}</b> {t("story_progress").toLowerCase()}</span>
            <span className="story-total"><Stars n={1} size={15} /> <b>{totalStars}</b>/{LEVELS.length * 3}</span>
          </div>
        </div>
      </section>

      <section className="family" aria-label={t("story_family")}>
        {(Object.keys(FAMILY) as StoryHero[]).map((h) => (
          <figure key={h}>
            <Avatar look={FAMILY[h]} size={64} />
            <figcaption>{tr(HEROES[h], lang)}</figcaption>
          </figure>
        ))}
      </section>

      {current === -1 && <p className="note ok story-done">🎉 {t("story_done_all")}</p>}

      <ol className="trail">
        {LEVELS.map((l, i) => {
          const s = stars[i];
          const locked = current !== -1 && i > current;
          const now = i === current;
          return (
            <li key={l.id} className={`stop ${i % 2 ? "right" : "left"} ${locked ? "locked" : ""} ${now ? "now" : ""} ${s ? "passed" : ""}`}>
              <span className="stop-node" aria-hidden>
                {locked ? <Icon name="lock" size={18} /> : s ? <Icon name="safe" size={20} /> : i + 1}
              </span>
              <article className="stop-card">
                <header>
                  <Avatar look={FAMILY[l.hero]} size={52} />
                  <div>
                    <small>{t("story_level")} {i + 1} · {tr(HEROES[l.hero], lang)}</small>
                    <h3>{tr(l.title, lang)}</h3>
                  </div>
                  {now && <span className="badge new">{t("story_now")}</span>}
                </header>
                {!locked && <p>{tr(l.story, lang)}</p>}
                <footer>
                  {locked ? <span className="muted small">{t("story_locked")}</span> : (
                    <>
                      <Stars n={s} />
                      <button className={`btn ${s ? "" : "primary"}`} onClick={() => play(l)}>
                        {s ? t("story_again") : t("story_play")} <Icon name="arrow" size={17} />
                      </button>
                    </>
                  )}
                </footer>
                {now && <p className="fine">{t("story_need")}</p>}
              </article>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
