import { useEffect, useId, useState } from 'react';
import { getBriefings } from '@/services/smileApi';
import { BRIEFING_SOURCE_LABELS } from '@/data/briefingTexts';
import homeStyles from '../HomePage.module.css';
import styles from './BriefingsModule.module.css';

const TIME_FORMAT = new Intl.DateTimeFormat('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** Format when the mail arrived or the appointment starts, e.g. „Fr., 09:30"; empty if unknown. */
function formatTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : TIME_FORMAT.format(date);
}

/** One briefing card (Figma Make: ImpulseCard): source, time, title, summary, recommendation, optional „Warum?". */
function BriefingCard({ briefing }) {
  const titleId = useId();
  const whyId = useId();
  const [whyOpen, setWhyOpen] = useState(false);
  const hasWhy = Boolean(briefing.method || briefing.recommendedModel);
  const time = formatTime(briefing.occurredAt);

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
 * without cards or on an error.
 */
export default function BriefingsModule() {
  const [briefings, setBriefings] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getBriefings()
      .then((list) => {
        if (!cancelled) setBriefings(list ?? []);
      })
      .catch(() => {
        if (!cancelled) setBriefings([]);
      });
    return () => {
      cancelled = true;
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
