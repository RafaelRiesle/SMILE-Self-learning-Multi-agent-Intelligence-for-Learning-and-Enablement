import { SETTINGS_ITEMS, SOURCE_HELP } from '@/data/settingsItems';
import Icon from '@/components/ui/Icon';
import styles from './ContextHelp.module.css';

/**
 * Right column: explain the setting under the mouse or keyboard focus ("Warum fragt SMILE das?", "Was ändert sich?").
 * `item` is a setting id from SETTINGS_ITEMS or a help object (data source rows, AGALL-151) that may add a preview.
 */
export default function ContextHelp({ item: itemOrId }) {
  const item = typeof itemOrId === 'string' ? SETTINGS_ITEMS[itemOrId] : itemOrId;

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
          {item.preview && <SourcePreview {...item.preview} />}
        </div>
      )}
    </aside>
  );
}

/** Figma "Vorschau" of a data source: how its hints look, or why nothing comes from it yet. */
function SourcePreview({ label, state }) {
  return (
    <div className={styles.preview}>
      <p className="t-mono c-muted">Vorschau</p>
      {state === 'locked' ? (
        <p className={`t-small c-muted ${styles.locked}`}>
          <Icon name="lock" size={18} />
          {SOURCE_HELP.preview.locked}
        </p>
      ) : (
        <>
          {state === 'on' && <span className={`t-mono ${styles.chip}`}>{label} · Beispiel</span>}
          <p className="t-small c-muted">{SOURCE_HELP.preview[state]}</p>
        </>
      )}
    </div>
  );
}
