import { useId, useState } from 'react';
import Icon from '@/components/ui/Icon';
import styles from './ContextBar.module.css';

const SOURCE_ICON = { 'E-Mail': 'mail', Kalender: 'calendar', 'Wochen-Update': 'book' };

/**
 * Bar „Kontext: …“ above a conversation about an occasion ({ source, title, detail }); „Details“ shows all of it.
 * `example` marks the sample occasions (mail | termin) with „· Beispiel“; a real one like the weekly update has none.
 */
export default function ContextBar({ occasion, example = true }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.bar}>
      <div className={styles.inner}>
        <button type="button" aria-expanded={open} aria-controls={id} className={styles.toggle} onClick={() => setOpen((o) => !o)}>
          <Icon name="pin" size={16} className="c-muted" />
          <Icon name={SOURCE_ICON[occasion.source] ?? 'mail'} size={18} className="c-akzent" />
          <span className={`t-small c-ink ${styles.summary}`}>
            <span className="t-label">Kontext:</span> {occasion.source} · {occasion.title}
            {example && ' · Beispiel'}
          </span>
          <span className="t-small c-muted">{open ? 'Weniger' : 'Details'}</span>
          <Icon name="chevronDown" size={18} className={`c-muted ${open ? styles.flipped : ''}`} />
        </button>
        <div id={id} hidden={!open} className={styles.details}>
          <p className="t-small c-ink">{occasion.detail}</p>
          <p className={`t-small c-muted ${styles.readOnly}`}>
            <Icon name="lock" size={14} />
            Nur gelesen. SMILE speichert und versendet nichts.
          </p>
        </div>
      </div>
    </div>
  );
}
