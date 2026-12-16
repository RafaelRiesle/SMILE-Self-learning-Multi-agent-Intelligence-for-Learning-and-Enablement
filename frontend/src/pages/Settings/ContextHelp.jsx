import { SETTINGS_ITEMS } from '@/data/settingsItems';
import styles from './ContextHelp.module.css';

/** Right column: explain the setting under the mouse or keyboard focus ("Warum fragt SMILE das?", "Was ändert sich?"). */
export default function ContextHelp({ itemId }) {
  const item = SETTINGS_ITEMS[itemId];

  return (
    <aside className={styles.help} aria-label="Kontext-Hilfe">
      <p className="t-mono c-muted">Kontext-Hilfe</p>
      {item && (
        <div className={styles.body}>
          <h3 className="t-heading c-ink">{item.label}</h3>
          <div className={styles.block}>
            <h4 className="t-label c-ink">Warum fragt SMILE das?</h4>
            <p className="t-small c-muted">{item.why}</p>
          </div>
          <div className={styles.block}>
            <h4 className="t-label c-ink">Was ändert sich?</h4>
            <p className="t-small c-muted">{item.effect}</p>
          </div>
        </div>
      )}
    </aside>
  );
}
