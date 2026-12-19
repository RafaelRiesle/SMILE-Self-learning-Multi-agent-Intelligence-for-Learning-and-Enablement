import { useId, useState } from 'react';
import { BRIEFING_SOURCE_LABELS, formatBriefingTime } from '@/data/briefingTexts';
import Button from '@/components/ui/Button';
import styles from './ImpulseCard.module.css';

/**
 * One hint on a mail or appointment (AGALL-153): source, time, a dot when new, title, context, the recommendation as
 * „Dein nächster Schritt“, an optional „Warum?“ and a button that opens the chat with the hint as context.
 */
export default function ImpulseCard({ briefing, isNew, onOpenChat }) {
  const titleId = useId();
  const whyId = useId();
  const [whyOpen, setWhyOpen] = useState(false);
  const hasWhy = Boolean(briefing.method || briefing.recommendedModel);
  const time = formatBriefingTime(briefing.occurredAt);

  return (
    <article className={styles.card} aria-labelledby={titleId}>
      <div className={styles.meta}>
        <span className={`t-label ${styles.chip}`}>{BRIEFING_SOURCE_LABELS[briefing.source] ?? briefing.source}</span>
        <span className={`t-mono c-muted ${styles.time}`}>
          {isNew && (
            <span className={styles.newDot}>
              <span className="visually-hidden">neu</span>
            </span>
          )}
          {time}
        </span>
      </div>
      <div className={styles.text}>
        <h4 id={titleId} className={`t-heading c-ink ${styles.clamp2}`}>
          {briefing.title}
        </h4>
        <p className={`t-small c-muted ${styles.clamp2}`}>{briefing.summary}</p>
      </div>
      <div className={styles.step}>
        <p className={`t-mono ${styles.stepLabel}`}>Dein nächster Schritt</p>
        <p className={`t-body c-ink ${styles.clamp3}`}>{briefing.recommendation}</p>
      </div>
      <div className={styles.footer}>
        <div className={styles.actions}>
          {hasWhy ? (
            <button
              type="button"
              className={`t-label c-akzent ${styles.whyToggle}`}
              aria-expanded={whyOpen}
              aria-controls={whyId}
              onClick={() => setWhyOpen((open) => !open)}
            >
              Warum?
            </button>
          ) : (
            <span />
          )}
          <Button className={styles.chatButton} onClick={() => onOpenChat(briefing)}>
            Im Chat ausprobieren
          </Button>
        </div>
        {hasWhy && (
          <div id={whyId} hidden={!whyOpen} className="t-small c-muted">
            {briefing.method && <p>Methode: {briefing.method}</p>}
            {briefing.recommendedModel && <p>Modell: {briefing.recommendedModel}</p>}
          </div>
        )}
      </div>
    </article>
  );
}
