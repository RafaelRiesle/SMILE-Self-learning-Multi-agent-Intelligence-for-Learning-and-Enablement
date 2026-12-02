import { useId } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import styles from './Dialogs.module.css';

const PERMISSIONS = [
  { title: 'E-Mail · nur lesen', text: 'Betreff und Inhalt der von dir freigegebenen Nachrichten.' },
  { title: 'Kalender · nur lesen', text: 'Titel, Zeit und Beschreibung der freigegebenen Termine.' },
];

const RULES = [
  'Zugriff erst nach deiner Zustimmung',
  'Keine E-Mails senden, löschen oder beantworten',
  'Keine Termine anlegen, ändern oder absagen',
  'Inhalte nicht automatisch an externe Modelle weitergeben',
];

/** Dialog „Datenquellen · Nur lesender Zugriff". */
export default function DataSourcesDialog({ open, onClose, onShowExamples }) {
  const titleId = useId();

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} width={620} padding={32} gap={16}>
      <h2 id={titleId} className="t-heading c-ink">
        E-Mail &amp; Kalender als Kontext
      </h2>
      <p className="t-body c-muted">
        Damit SMILE passende Lernimpulse vorschlagen kann, braucht es gezielt freigegebene
        Informationen.
      </p>

      <div className={styles.stack12}>
        {PERMISSIONS.map((p) => (
          <div key={p.title} className={styles.infoBox}>
            <p className="t-label c-ink">{p.title}</p>
            <p className="t-small c-muted">{p.text}</p>
          </div>
        ))}
      </div>

      <p className="t-label c-ink">Du behältst die Kontrolle</p>
      <ul className="t-small c-muted">
        {RULES.map((rule) => (
          <li key={rule}>• {rule}</li>
        ))}
      </ul>

      <div className={styles.noteBox}>
        <p className="t-small c-muted">
          Prototyp: Es sind keine Konten verbunden. Es werden keine echten E-Mails oder Termine
          ausgelesen.
        </p>
      </div>

      <div className={styles.actions}>
        <Button className={styles.w256} onClick={onShowExamples ?? onClose}>
          Mit Beispieldaten ansehen
        </Button>
        <button type="button" className={styles.textButton} onClick={onClose}>
          Schließen
        </button>
      </div>
    </Modal>
  );
}
