import { useId, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import Button from '@/components/ui/Button';
import ComingSoon from '@/components/ui/ComingSoon';
import SmileMessage from '@/components/smile/SmileMessage';
import Icon from '@/components/ui/Icon';
import styles from './ChatMessages.module.css';

const SMILE_HEADER = <p className="t-label c-ink">SMILE</p>;

/** Message of the person (right, grey bubble). */
export function UserMessage({ text }) {
  return (
    <div className={styles.userRow}>
      <p className={`t-body c-ink ${styles.userBubble}`}>
        <span className="visually-hidden">Du: </span>
        {text}
      </p>
    </div>
  );
}

/** „Als angewendet markieren“: counts the method in the KI-Kompass. */
function ApplyMethod({ method, model, conversationId, alreadyApplied = false }) {
  const { markMethodApplied } = useSmile();
  const [state, setState] = useState(alreadyApplied ? 'done' : 'idle'); // idle | saving | done | error

  const markApplied = async () => {
    setState('saving');
    try {
      await markMethodApplied({ method, recommendedModel: model, conversationId: conversationId ?? undefined });
      setState('done');
    } catch {
      setState('error');
    }
  };

  if (state === 'done') {
    return (
      <p className={`t-label c-akzent ${styles.applied}`} role="status">
        <Icon name="check" size={18} />
        Als angewendet markiert
      </p>
    );
  }
  return (
    <div className={styles.apply}>
      <Button variant="outline" onClick={markApplied} disabled={state === 'saving'}>
        <Icon name="check" size={18} />
        Als angewendet markieren
      </Button>
      {state === 'error' && <p className="t-small c-danger">Konnte nicht gespeichert werden.</p>}
    </div>
  );
}

/** Card „Empfehlung“: method, model and „Warum?“, then marking as applied and the planned rating. */
function RecommendationCard({ method, model, why, conversationId, appliedMethods = [] }) {
  const alreadyApplied = appliedMethods.includes(method);
  return (
    <section aria-label="Empfehlung" className={styles.card}>
      <p className="t-mono c-muted">EMPFEHLUNG</p>
      <dl className={styles.facts}>
        <div>
          <dt className="t-small c-muted">Methode</dt>
          <dd className="t-heading c-ink">{method}</dd>
        </div>
        <div>
          <dt className="t-small c-muted">Modell</dt>
          <dd className="t-heading c-ink">{model || '–'}</dd>
        </div>
      </dl>
      {why && (
        <div className={styles.why}>
          <p className="t-label c-ink">Warum?</p>
          <p className="t-body c-ink">{why}</p>
        </div>
      )}
      <div className={styles.cardFooter}>
        <ComingSoon feature="answerFeedback">
          <div className={styles.feedback}>
            <span className="t-label c-ink">War das hilfreich?</span>
            <Button variant="outline" disabled>
              Ja
            </Button>
            <Button variant="outline" disabled>
              Nein
            </Button>
          </div>
        </ComingSoon>
        <ApplyMethod
          key={String(alreadyApplied)}
          method={method}
          model={model}
          conversationId={conversationId}
          alreadyApplied={alreadyApplied}
        />
      </div>
    </section>
  );
}

/** Fold-out „Schritte und Prompt ansehen“ for the fixed steps of a sample occasion. */
function StepsAndPrompt({ steps, prompt }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className={styles.steps}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        className={`t-label c-akzent ${styles.stepsToggle}`}
        onClick={() => setOpen((o) => !o)}
      >
        Schritte und Prompt ansehen
        <Icon name="chevronDown" className={open ? styles.flipped : ''} />
      </button>
      <div id={id} hidden={!open} className={styles.stepsBody}>
        <ol className={styles.stepList}>
          {steps.map((step, i) => (
            <li key={step} className="t-body c-ink">
              <span className={`t-mono c-muted ${styles.stepNumber}`}>{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
        <div className={styles.promptHead}>
          <p className="t-label c-ink">Prompt-Vorlage</p>
          <Button variant="outline" onClick={copyPrompt}>
            <span aria-live="polite">{copied ? 'Kopiert' : 'Kopieren'}</span>
          </Button>
        </div>
        <pre className={`t-small c-ink ${styles.prompt}`}>{prompt}</pre>
        <p className="t-small c-muted">Kopieren ist erlaubt. Ausprobieren und entscheiden bleibt bei dir.</p>
      </div>
    </section>
  );
}

/** SMILE's tip for a sample occasion (static content from chatScenarios.js). */
export function ScenarioReply({ scenario, conversationId, appliedMethods }) {
  const { name } = useSmile();
  return (
    <div className={styles.reply}>
      <SmileMessage
        header={SMILE_HEADER}
        footer={
          <div className={styles.blocks}>
            <RecommendationCard
              method={scenario.method}
              model={scenario.model}
              why={scenario.chatWhy.replace(/^Warum\?\s*/, '')}
              conversationId={conversationId}
              appliedMethods={appliedMethods}
            />
            <StepsAndPrompt steps={scenario.steps} prompt={scenario.prompt} />
          </div>
        }
      >
        <p className="t-bubble">{scenario.tip(name)}</p>
      </SmileMessage>
    </div>
  );
}

/**
 * Answer of SMILE from the backend (text, why, method, recommendedModel, activeServices).
 * `serviceLabels` maps source ids to names from GET /api/services; unknown ids are shown as they are.
 */
export function SmileReply({
  text,
  why,
  method,
  recommendedModel,
  activeServices = [],
  conversationId,
  appliedMethods = [],
  serviceLabels = {},
}) {
  const sources =
    activeServices.length > 0 ? (
      <p className="t-small c-muted">
        Verbundene Quellen: {activeServices.map((id) => serviceLabels[id] ?? id).join(', ')}
      </p>
    ) : null;

  return (
    <div className={styles.reply}>
      <SmileMessage
        header={SMILE_HEADER}
        footer={
          method || why || sources ? (
            <div className={styles.blocks}>
              {method ? (
                <RecommendationCard
                  method={method}
                  model={recommendedModel}
                  why={why}
                  conversationId={conversationId}
                  appliedMethods={appliedMethods}
                />
              ) : (
                why && <p className="t-small c-muted">{why}</p>
              )}
              {sources}
            </div>
          ) : null
        }
      >
        <p className={`t-bubble ${styles.text}`}>{text}</p>
      </SmileMessage>
    </div>
  );
}

/** „SMILE denkt nach …“ while the answer loads. */
export function ThinkingReply() {
  return (
    <div className={styles.reply} role="status">
      <SmileMessage header={SMILE_HEADER} bubble={false}>
        <p className="t-small c-muted">SMILE denkt nach …</p>
      </SmileMessage>
    </div>
  );
}

/** Failed answer with „Erneut versuchen“; `onRetry` sends the same message again. */
export function ErrorReply({ detail, onRetry, retryDisabled }) {
  return (
    <div className={styles.reply}>
      <SmileMessage header={SMILE_HEADER} bubble={false}>
        <div role="alert" className={styles.errorCard}>
          <p className={`t-label ${styles.errorTitle}`}>
            <Icon name="alert" />
            Antwort konnte nicht geladen werden
          </p>
          <p className="t-small c-muted">{detail ? `${detail} ` : ''}Versuch es gleich noch einmal.</p>
          <Button variant="outline" onClick={onRetry} disabled={retryDisabled}>
            <Icon name="refresh" size={18} />
            Erneut versuchen
          </Button>
        </div>
      </SmileMessage>
    </div>
  );
}
