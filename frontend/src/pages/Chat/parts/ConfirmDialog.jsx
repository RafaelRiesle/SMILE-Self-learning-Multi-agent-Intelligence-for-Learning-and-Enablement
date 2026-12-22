import { useId } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Icon from '@/components/ui/Icon';
import styles from './ConfirmDialog.module.css';

/** Ask before an irreversible step, e.g. „Gespräch löschen?“ (prototype: ConfirmDialog). */
export default function ConfirmDialog({ open, title, text, confirmLabel, busy = false, error = '', onConfirm, onCancel }) {
  const titleId = useId();
  return (
    <Modal open={open} onClose={onCancel} labelledBy={titleId} role="alertdialog" width={440} padding={24}>
      <h2 id={titleId} className="t-heading c-ink">
        {title}
      </h2>
      <p className="t-body c-muted">{text}</p>
      {error && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="outline" onClick={onCancel}>
          Abbrechen
        </Button>
        <Button variant="outline" className={styles.danger} onClick={onConfirm} disabled={busy}>
          <Icon name="trash" size={18} />
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
