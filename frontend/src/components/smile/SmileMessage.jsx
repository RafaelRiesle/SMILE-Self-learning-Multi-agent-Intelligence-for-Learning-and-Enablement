import avatarUrl from '@/assets/brand/smile-avatar.svg';
import styles from './SmileMessage.module.css';

/**
 * Nachricht von SMILE: Avatar links, rechts optionaler Kopf + gelbe Sprechblase.
 *
 * header:  Inhalt über der Blase (z. B. „SMILE · Beratender Modus")
 * bubble:  false = children werden ohne Blase gerendert
 */
export default function SmileMessage({ header, bubble = true, bubbleGap = 8, children, footer }) {
  return (
    <div className={styles.message}>
      <img src={avatarUrl} alt="" width={32} height={32} className={styles.avatar} />
      <div className={styles.body}>
        {header}
        {bubble ? (
          <div className={styles.bubble} style={{ gap: bubbleGap }}>
            {children}
          </div>
        ) : (
          children
        )}
        {footer}
      </div>
    </div>
  );
}

/** Kopfzeile „SMILE … | 1 von 3" */
export function SmileMessageHeader({ children, meta }) {
  return (
    <div className={styles.header}>
      <span className="t-label c-ink">{children}</span>
      {meta && <span className="t-label c-muted">{meta}</span>}
    </div>
  );
}

/** Freistehende Sprechblase (z. B. Einrichtung abgeschlossen) */
export function SmileBubble({ gap = 8, children }) {
  return (
    <div className={styles.bubble} style={{ gap }}>
      {children}
    </div>
  );
}
