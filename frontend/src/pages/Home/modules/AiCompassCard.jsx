import { Link } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import styles from '../HomePage.module.css';

/** Return the label next to the count, in the singular for exactly one method (AGALL-154). */
const methodsLabel = (count) => (count === 1 ? 'Methode angewendet' : 'Methoden angewendet');

/** KI-Kompass: Anzahl der diese Woche angewendeten Methoden. */
export default function AiCompassCard() {
  const { appliedMethods } = useSmile();

  return (
    <section className={`${styles.card} ${styles.cardOutlined} ${styles.compass}`} aria-labelledby="ki-kompass">
      <div className={styles.compassTitle}>
        <h3 id="ki-kompass" className="t-heading c-ink">
          KI-Kompass
        </h3>
        <p className="t-small c-muted">Diese Woche · Mo–So</p>
      </div>

      <div className={styles.metric}>
        <p className="t-display c-ink">{appliedMethods}</p>
        <div>
          <p className="t-body c-ink">{methodsLabel(appliedMethods)}</p>
          <p className="t-small c-muted">Im Chat bestätigt und hier für die Woche erfasst.</p>
        </div>
      </div>

      <Link to={ROUTES.chat} className={styles.compassAction}>
        <span className={`t-label ${styles.compassActionLabel}`}>Eine Methode im Chat ausprobieren</span>
        <span className="t-heading" aria-hidden="true">
          →
        </span>
      </Link>
    </section>
  );
}
