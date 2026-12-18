import { useId } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import styles from './Dialogs.module.css';

/** Dialog „Benachrichtigungen · Erlaubnis". */
export default function NotificationPermissionDialog({ open, rhythmLabel, detailLabel, onAllow, onClose }) {
  const titleId = useId();

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} width={620} padding={32} gap={24}>
      <h2 id={titleId} className="t-title c-ink">
        Darf SMILE dich auf Ideen hinweisen?
      </h2>
      <p className="t-body c-muted">
        Du bekommst an deinem Update-Tag ein kurzes Wochen-Update mit neuen KI-Modellen und
        Neuigkeiten. Du kannst die Erlaubnis jederzeit zurücknehmen.
      </p>

      <div className={`${styles.infoBox} ${styles.gap8} ${styles.pad16}`}>
        <p className="t-label c-ink">Deine aktuelle Auswahl</p>
        <p className="t-body c-ink">{rhythmLabel}</p>
        <p className="t-small c-muted">{detailLabel}</p>
      </div>

      <p className="t-small c-muted">
        Die Erlaubnis umfasst nur Hinweise. Sie erlaubt weder E-Mail-Versand noch Änderungen im
        Kalender.
      </p>
      <p className="t-small c-muted">
        Das Wochen-Update erscheint in SMILE unten rechts und an der Glocke, nicht als E-Mail
        oder Systemmeldung.
      </p>

      <div className={styles.actions}>
        <Button className={styles.w228} onClick={onAllow}>
          Erlauben
        </Button>
        <Button variant="secondary" className={styles.w180} onClick={onClose}>
          Nicht jetzt
        </Button>
      </div>
    </Modal>
  );
}
