import { useSmile } from '@/context/SmileContext';
import { settingsSection } from '@/routes';
import { updateDayLabel } from '@/data/profileOptions';
import ArrowLink from '@/components/ui/ArrowLink';
import styles from '../HomePage.module.css';

/** Show the personal weekly update (day from the settings). */
export default function WeeklyUpdateCard() {
  const { profile } = useSmile();

  return (
    <section className={`${styles.card} ${styles.cardFilled} ${styles.flex1}`}>
      <h3 className="t-body c-ink">Dein Wochen-Update</h3>
      <div className={styles.updateRhythm}>
        <span className="t-small c-muted">Jeden</span>
        <span className="t-heading c-ink">{updateDayLabel(profile.updateDay) || 'Montag'}</span>
      </div>
      <p className="t-small c-muted">Aktuelle KI-Tipps, passend zu deinem Profil.</p>
      <ArrowLink to={settingsSection('benachrichtigungen')}>In den Einstellungen anpassen</ArrowLink>
    </section>
  );
}
