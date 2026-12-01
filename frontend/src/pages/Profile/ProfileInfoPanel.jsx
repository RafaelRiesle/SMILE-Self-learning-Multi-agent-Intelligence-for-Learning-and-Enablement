import { useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import { getRhythmLabel } from '@/data/notificationOptions';
import ArrowLink from '@/components/ui/ArrowLink';
import Button from '@/components/ui/Button';
import styles from './ProfilePage.module.css';

const EXPLANATIONS = [
  { title: 'Position', text: 'Beispiele und Methoden orientieren sich an deinem Arbeitsalltag.' },
  { title: 'Antwortstil', text: 'Du bestimmst, wie kompakt oder ausführlich die Antworten sind.' },
  { title: 'Wochen-Update', text: 'Ein fester Tag für aktuelle KI-Erkenntnisse und weitere Tipps.' },
];

/** Rechte Spalte „So lernt SMILE dich kennen" inkl. Benachrichtigungs-Status. */
export default function ProfileInfoPanel() {
  const { notifications, email, logout } = useSmile();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate(ROUTES.login, { replace: true });
  };

  return (
    <aside className={styles.infoPanel}>
      <h3 className="t-body c-ink">So lernt SMILE dich kennen</h3>

      {EXPLANATIONS.map((item) => (
        <p key={item.title} className="t-small c-muted">
          {item.title}
          <br />
          {item.text}
        </p>
      ))}

      <p className="t-small c-ink">
        Beim nächsten Besuch ist dein Profil bereits vorhanden. Du kannst alles hier ändern.
      </p>
      <p className="t-small c-muted">
        Deine Angaben und Gespräche sind in deinem Konto gespeichert. Es werden keine Updates versendet.
      </p>

      <div className={styles.divider} />

      <div className={styles.activity}>
        <p className="t-label c-ink">Benachrichtigungen</p>
        <p className="t-small c-muted">{notifications.allowed ? 'Erlaubt (Demo)' : 'Nicht erlaubt'}</p>
        <p className="t-small c-muted">{getRhythmLabel(notifications.rhythm)}</p>
        <ArrowLink to={ROUTES.notifications} tone="akzent" className={styles.activityLink}>
          Aktivität anpassen
        </ArrowLink>
      </div>

      <div className={styles.divider} />

      {/* Ergänzt (nicht im Figma): Konto und Abmelden */}
      <div className={styles.activity}>
        <p className="t-label c-ink">Konto</p>
        <p className="t-small c-muted">{email}</p>
        <Button variant="secondary" className={styles.logout} onClick={handleLogout}>
          Abmelden
        </Button>
      </div>
    </aside>
  );
}
