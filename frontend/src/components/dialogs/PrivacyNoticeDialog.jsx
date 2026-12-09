import { useId } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { DRAFT, SECTIONS } from '@/data/privacyNotice';
import styles from './Dialogs.module.css';

/** Full privacy notice, opened from the registration page (AGALL-116). */
export default function PrivacyNoticeDialog({ open, onClose }) {
  const titleId = useId();

  return (
    <Modal open={open} onClose={onClose} labelledBy={titleId} width={620} padding={32} gap={24}>
      <h2 id={titleId} className="t-title c-ink">
        Datenschutzhinweis
      </h2>

      {SECTIONS.map((section) => (
        <section key={section.heading} className={styles.stack12}>
          <h3 className="t-heading c-ink">{section.heading}</h3>
          {section.paragraphs.map((text) => (
            <p key={text} className="t-body c-muted">
              {text}
            </p>
          ))}
        </section>
      ))}

      {DRAFT && <p className="t-small c-muted">Vorläufiger Text. Die rechtlich geprüfte Fassung folgt.</p>}

      <Button variant="secondary" className={styles.w180} onClick={onClose}>
        Schließen
      </Button>
    </Modal>
  );
}
