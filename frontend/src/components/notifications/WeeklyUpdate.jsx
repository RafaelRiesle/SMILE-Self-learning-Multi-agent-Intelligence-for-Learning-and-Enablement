import { useId, useLayoutEffect } from 'react';
import { Link } from 'react-router-dom';
import avatarUrl from '@/assets/brand/smile-avatar.svg';
import { useNotifications } from '@/context/notificationsContext';
import { NOTIFICATION_TITLES, formatDate, formatDayAndDate } from '@/data/notificationTexts';
import { settingsSection } from '@/routes';
import Button from '@/components/ui/Button';
import BriefingList from './BriefingList';
import styles from './WeeklyUpdate.module.css';

/**
 * Figma „Wochen-Update“ (Overlays.tsx): panel at the bottom right, not modal, so the page stays usable.
 * Close button and Escape mark the update read; „Später“ only closes; „Ansehen“ opens the chat (AGALL-143).
 * Below it: the newest hints on mails and appointments (AGALL-149).
 */
export default function WeeklyUpdate() {
  const { latest, open, later, dismiss, view } = useNotifications();
  const titleId = useId();

  // Layout effect: the Escape listener is in place before the panel is painted, so an early Escape is not lost.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') (latest ? dismiss : later)();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, latest, dismiss, later]);

  if (!open) return null;

  return (
    <aside role="dialog" aria-modal="false" aria-labelledby={titleId} className={styles.panel}>
      <div className={styles.head}>
        <div className={styles.meta}>
          <img src={avatarUrl} alt="" width={32} height={32} />
          {latest && <span className={`t-mono c-muted ${styles.upper}`}>{formatDayAndDate(latest.createdAt)}</span>}
        </div>
        <button
          type="button"
          className={styles.close}
          onClick={latest ? dismiss : later}
          aria-label={latest ? 'Wochen-Update schließen' : 'Benachrichtigungen schließen'}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>

      {latest ? (
        <>
          <h2 id={titleId} className={`t-heading c-ink ${styles.title}`}>
            {NOTIFICATION_TITLES[latest.kind]}
          </h2>
          <ul className={styles.items}>
            {latest.items.map((item) => (
              <li key={item.text} className={styles.item}>
                <span aria-hidden="true" className={styles.bullet} />
                <span className={styles.itemText}>
                  <span className="t-small c-ink">{item.text}</span>
                  {item.why && <span className="t-small c-muted">{item.why}</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className={`t-mono c-muted ${styles.sources}`}>
            {latest.sources.join(' · ')} · {formatDate(latest.createdAt)}
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" onClick={later}>
              Später
            </Button>
            <Button onClick={view}>Ansehen</Button>
          </div>
        </>
      ) : (
        <>
          <h2 id={titleId} className={`t-heading c-ink ${styles.title}`}>
            Benachrichtigungen
          </h2>
          <p className="t-small c-muted">
            Noch kein Wochen-Update. Es kommt an deinem Update-Tag, wenn du Benachrichtigungen erlaubt hast.
          </p>
          <div className={styles.actions}>
            <Link to={settingsSection('benachrichtigungen')} className="t-label c-akzent" onClick={later}>
              Einstellungen öffnen
            </Link>
          </div>
        </>
      )}

      <BriefingList />
    </aside>
  );
}
