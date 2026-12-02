import { useSmile } from '@/context/SmileContext';
import { labelOf } from '@/data/profileOptions';
import Button from '@/components/ui/Button';
import SmileMessage from '@/components/smile/SmileMessage';
import styles from './OnboardingPage.module.css';

/** Figma: „Onboarding · Profil erstellt" */
export default function OnboardingDone({ steps, profile, onGoHome, onShowProfile, error }) {
  const { name } = useSmile();

  return (
    <div className={styles.content}>
      <SmileMessage bubbleGap={12}>
        <p className="t-label c-ink">SMILE</p>
        <h2 className="t-title c-ink">Dein Profil steht, {name}.</h2>
        <p className="t-body c-muted">
          Ab jetzt richte ich meine Antworten und KI-Tipps an deinen Angaben aus.
        </p>
      </SmileMessage>

      <dl className={styles.summary}>
        {steps.map((s) => (
          <div key={s.key} className={styles.summaryRow}>
            <dt className="t-body c-muted">{s.summaryLabel}</dt>
            <dd className="t-body c-ink">{labelOf(s.options, profile[s.key])}</dd>
          </div>
        ))}
      </dl>

      <div className={styles.nextSteps}>
        <Button className={styles.homeButton} onClick={onGoHome}>
          Zu meinem Home&nbsp;&nbsp;→
        </Button>
        <button type="button" className={`t-label c-ink ${styles.profileLink}`} onClick={onShowProfile}>
          Profil ansehen
        </button>
      </div>

      {error && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}

      <p className="t-small c-muted">Deine Angaben sind in deinem Konto gespeichert.</p>
    </div>
  );
}
