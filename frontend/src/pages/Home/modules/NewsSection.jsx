import { AI_NEWS, NEWS_SOURCE } from '@/data/homeContent';
import ArrowLink from '@/components/ui/ArrowLink';
import useInsights from '../useInsights';
import styles from '../HomePage.module.css';

const shortDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short' });
const fullDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** „27. NOV." wie im Design */
const formatNewsDate = (iso) => (iso ? shortDate.format(new Date(iso)).toUpperCase() : 'NEU');

/**
 * „Aktuelle KI-Erkenntnisse"
 * Mit Live-Daten aus Artificial Analysis (insights.news), sonst Beispieldaten.
 */
export default function NewsSection() {
  const insights = useInsights();
  const live = insights?.news?.length > 0;
  const items = live
    ? insights.news.map((n) => ({
        key: n.title,
        date: formatNewsDate(n.date),
        title: n.title,
        description: n.description,
        href: n.url ?? NEWS_SOURCE.modelsHref,
      }))
    : AI_NEWS.map((n) => ({ key: n.title, ...n }));

  let note = NEWS_SOURCE.note;
  if (live && insights.asOf) {
    note = `Artificial Analysis · Stand: ${fullDate.format(new Date(insights.asOf))} · wird täglich automatisch aktualisiert`;
  } else if (insights?.status === 'refreshing') {
    note = 'Aktuelle Daten von Artificial Analysis werden geladen …';
  }

  return (
    <section className={`${styles.section} ${styles.sectionTight}`} aria-labelledby="erkenntnisse">
      <div className={`${styles.sectionHeader} ${styles.sectionHeaderPad}`}>
        <h3 id="erkenntnisse" className="t-heading c-ink">
          Aktuelle KI-Erkenntnisse
        </h3>
        <ArrowLink href={NEWS_SOURCE.href} arrow="↗">
          {NEWS_SOURCE.label}
        </ArrowLink>
      </div>

      <div className={styles.cardRow}>
        {items.map((n) => (
          <a key={n.key} href={n.href} target="_blank" rel="noreferrer" className={`${styles.newsCard} ${styles.flex1}`}>
            <div className={styles.newsMeta}>
              <span className="t-mono">{n.date}</span>
              <span className="t-heading" aria-hidden="true">
                ↗
              </span>
            </div>
            <div className={styles.stack4}>
              <p className="t-body c-ink">{n.title}</p>
              <p className="t-small c-muted">{n.description}</p>
            </div>
          </a>
        ))}
      </div>

      <p className="t-small c-muted">{note}</p>
    </section>
  );
}
