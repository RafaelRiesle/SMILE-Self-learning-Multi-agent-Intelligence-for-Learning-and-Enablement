import { useId } from 'react';
import { useNotifications } from '@/context/notificationsContext';
import { BELL_BRIEFINGS_HEADING, BRIEFING_SOURCE_LABELS, formatBriefingTime } from '@/data/briefingTexts';
import styles from './BriefingList.module.css';

/**
 * Newest hints on mails and appointments in the bell panel (AGALL-149), under the weekly update.
 * A click starts a new chat with the hint as context. Renders nothing without hints, e.g. without a grant.
 */
export default function BriefingList() {
  const { briefings, viewBriefing } = useNotifications();
  const headingId = useId();

  if (briefings.length === 0) return null;

  return (
    <section className={styles.list} aria-labelledby={headingId}>
      <h3 id={headingId} className="t-label c-ink">
        {BELL_BRIEFINGS_HEADING}
      </h3>
      <ul className={styles.items}>
        {briefings.map((briefing) => {
          const time = formatBriefingTime(briefing.occurredAt);
          return (
            <li key={briefing.id}>
              <button type="button" className={styles.item} onClick={() => viewBriefing(briefing)}>
                <span className={styles.meta}>
                  <span className={`t-label ${styles.chip}`}>
                    {BRIEFING_SOURCE_LABELS[briefing.source] ?? briefing.source}
                  </span>
                  {time && <span className="t-mono c-muted">{time}</span>}
                </span>
                <span className={`t-label c-ink ${styles.oneLine}`}>{briefing.title}</span>
                <span className={`t-small c-muted ${styles.oneLine}`}>{briefing.summary}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
