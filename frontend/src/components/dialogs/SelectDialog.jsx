import { useId } from 'react';
import Modal from '@/components/ui/Modal';
import styles from './SelectDialog.module.css';

/**
 * Auswahldialog „Position ändern" / „Antwortstil ändern" / „Update-Tag ändern".
 * options: [{ id, label }], current: ausgewählte id, onSelect(id)
 */
export default function SelectDialog({ open, title, current, options, onSelect, onClose }) {
  const titleId = useId();
  const currentLabel = options.find((o) => o.id === current)?.label;

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} width={420} padding={24} gap={8}>
      <h2 id={titleId} className="t-heading c-ink">
        {title}
      </h2>
      <p className="t-small c-muted">Aktuelle Auswahl</p>
      <p className="t-label c-ink">{currentLabel || '–'}</p>
      <div className={styles.options}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`${styles.option} ${option.id === current ? styles.selected : ''}`}
            aria-pressed={option.id === current}
            onClick={() => onSelect(option.id)}
          >
            <span className="t-body c-ink">{option.label}</span>
          </button>
        ))}
        <button type="button" className={styles.cancel} onClick={onClose}>
          <span className="t-small c-muted">Abbrechen</span>
        </button>
      </div>
    </Modal>
  );
}
