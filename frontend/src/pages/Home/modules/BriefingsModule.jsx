import { useEffect, useId, useState } from 'react';
import { getBriefings } from '@/services/smileApi';
import { BRIEFING_SOURCE_LABELS, formatBriefingTime } from '@/data/briefingTexts';
import homeStyles from '../HomePage.module.css';
import styles from './BriefingsModule.module.css';

/** One briefing card (Figma Make: ImpulseCard): source, time, title, summary, recommendation, optional „Warum?". */
function BriefingCard({ briefing }) {
  const titleId = useId();
  const whyId = useId();
  const [whyOpen, setWhyOpen] = useState(false);
  const hasWhy = Boolean(briefing.method || briefing.recommendedModel);
  const time = formatBriefingTime(briefing.occurredAt);

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.meta}>
        <span className={`t-label ${styles.chip}`}>{BRIEFING_SOURCE_LABELS[briefing.source] ?? briefing.source}</span>
        {time && <span className="t-mono c-muted">{time}</span>}
      </div>
      <div className={homeStyles.stack4}>
        <h4 id={titleId} className={`t-heading c-ink ${styles.title}`}>
          {briefing.title}
        </h4>
        <p className="t-small c-muted">{briefing.summary}</p>
      </div>
      <p className="t-body c-ink">{briefing.recommendation}</p>
      {hasWhy && (
        <div className={styles.footer}>
          <button
            type="button"
            className={`t-label c-akzent ${styles.whyToggle}`}
            aria-expanded={whyOpen}
            aria-controls={whyId}
            onClick={() => setWhyOpen((open) => !open)}
          >
            Warum?
          </button>
          <div id={whyId} hidden={!whyOpen} className="t-small c-muted">
            {briefing.method && <p>Methode: {briefing.method}</p>}
            {briefing.recommendedModel && <p>Modell: {briefing.recommendedModel}</p>}
          </div>
        </div>
      )}
    </article>
  );
}

/**
 * „Neu für dich": cards on new mails and appointments from GET /api/briefings.
 * The backend returns only cards of sources an admin granted (ADR 0003), so the module shows nothing without a grant,
 * without cards or on an error. It reloads when the window gets focus again, so a page left open shows new cards.
 */
export default function BriefingsModule() {
  const [briefings, setBriefings] = useState([]);

  // Load on start and whenever the window gets focus again, like the bell; no polling.
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getBriefings()
        .then((list) => {
          if (!cancelled) setBriefings(list ?? []);
        })
        .catch(() => {
          if (!cancelled) setBriefings([]);
        });
    load();
    window.addEventListener('focus', load);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', load);
    };
  }, []);

  if (briefings.length === 0) return null;

  return (
    <section className={homeStyles.section} aria-labelledby="neu-fuer-dich">
      <div className={homeStyles.sectionHeader}>
        <h3 id="neu-fuer-dich" className="t-heading c-ink">
          Neu für dich
        </h3>
      </div>
      <p className="t-small c-muted">Aus deinem verbundenen Microsoft-Konto · nur lesend.</p>
      <div className={styles.grid}>
        {briefings.map((briefing) => (
          <BriefingCard key={briefing.id} briefing={briefing} />
        ))}
      </div>
    </section>
  );
}
