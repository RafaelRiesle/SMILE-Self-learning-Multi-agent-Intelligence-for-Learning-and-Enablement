import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES, settingsSection } from '@/routes';
import { ANSWER_STYLES, POSITIONS, UPDATE_DAYS, labelOf } from '@/data/profileOptions';
import PageHeader from '@/components/layout/PageHeader';
import ChoiceButton from '@/components/ui/ChoiceButton';
import SmileMessage, { SmileMessageHeader } from '@/components/smile/SmileMessage';
import OnboardingDone from './OnboardingDone';
import styles from './OnboardingPage.module.css';

/** Die drei Fragen der Einrichtung (Figma: Onboarding · Position / Antwortstil / Wochen-Update). */
const STEPS = [
  {
    key: 'position',
    summaryLabel: 'Position',
    question: 'Was ist deine aktuelle Position?',
    explanation: 'Damit ich Beispiele und Tipps auf deinen Arbeitsalltag abstimmen kann.',
    options: POSITIONS,
  },
  {
    key: 'answerStyle',
    summaryLabel: 'Antwortstil',
    question: 'Wie möchtest du Antworten erhalten?',
    explanation: 'Lieber direkt auf den Punkt oder mit mehr Hintergrund?',
    options: ANSWER_STYLES,
  },
  {
    key: 'updateDay',
    summaryLabel: 'Wöchentliches Update',
    question: 'Wann möchtest du dein wöchentliches KI-Update?',
    explanation: 'Einmal pro Woche: aktuelle Entwicklungen und praktische Tipps.',
    options: UPDATE_DAYS,
  },
];

export default function OnboardingPage() {
  const { profile, updateProfile, completeOnboarding } = useSmile();
  const navigate = useNavigate();
  const [stepIndex, setStepIndex] = useState(0);
  const [error, setError] = useState('');
  const total = STEPS.length;
  const isDone = stepIndex >= total;

  // Jede Antwort wird sofort im Profil (PostgreSQL) gespeichert
  const handleAnswer = async (value) => {
    try {
      await updateProfile({ [STEPS[stepIndex].key]: value });
      setError('');
      setStepIndex((i) => i + 1);
    } catch (e) {
      setError(e.message);
    }
  };

  const finish = async (target) => {
    try {
      await completeOnboarding();
      navigate(target);
    } catch (e) {
      setError(e.message);
    }
  };

  if (isDone) {
    return (
      <>
        <PageHeader title="Chat" meta="Einrichtung abgeschlossen" />
        <OnboardingDone
          steps={STEPS}
          profile={profile}
          onGoHome={() => finish(ROUTES.home)}
          onShowProfile={() => finish(settingsSection('ueber-dich'))}
          error={error}
        />
      </>
    );
  }

  const step = STEPS[stepIndex];
  const answered = STEPS.slice(0, stepIndex);
  const progress = `${stepIndex + 1} von ${total}`;

  return (
    <>
      <PageHeader title="Chat" meta={`Einrichtung · ${progress}`} />

      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 className="t-title c-ink">
            {stepIndex === 0 ? 'Lass uns SMILE auf dich abstimmen.' : 'Ein kurzer Schritt zu deinem Profil.'}
          </h2>
          <p className="t-body c-muted">
            Drei kurze Fragen. Deine Angaben kannst du später im Profil ändern.
          </p>
        </div>

        {answered.length > 0 && (
          <dl className={styles.previous}>
            {answered.map((s) => (
              <div key={s.key} className={styles.previousRow}>
                <dt className="t-small c-muted">{s.summaryLabel}:</dt>
                <dd className="t-label c-ink">{labelOf(s.options, profile[s.key])}</dd>
              </div>
            ))}
          </dl>
        )}

        <SmileMessage header={<SmileMessageHeader meta={progress}>SMILE</SmileMessageHeader>}>
          <p className="t-heading">{step.question}</p>
          <p className="t-bubble">{step.explanation}</p>
        </SmileMessage>

        <div className={styles.answers} role="group" aria-label={step.question}>
          {step.options.map((option) => (
            <ChoiceButton key={option.id} label={option.label} onClick={() => handleAnswer(option.id)} />
          ))}
        </div>

        {error && (
          <p className={`t-small c-danger ${styles.back}`} role="alert">
            {error}
          </p>
        )}

        {stepIndex > 0 && (
          <div className={styles.back}>
            <button type="button" className="t-small c-muted" onClick={() => setStepIndex((i) => i - 1)}>
              ←&nbsp;&nbsp;Zurück
            </button>
          </div>
        )}
      </div>
    </>
  );
}
