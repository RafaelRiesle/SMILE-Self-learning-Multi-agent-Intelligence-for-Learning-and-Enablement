import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import Button from '@/components/ui/Button';
import SmileMessage from '@/components/smile/SmileMessage';
import styles from '../ChatPage.module.css';

/** Kontextbox „Kontext · Beispieldaten" */
export function ContextNote({ scenario }) {
  return (
    <div className={styles.contextNote}>
      <p className="t-label">Kontext · Beispieldaten</p>
      <p className="t-small">
        {scenario.source} · Beispiel
        <br />
        {scenario.title}
        <br />
        {scenario.detail}
      </p>
    </div>
  );
}

/** Nachricht der Nutzer:in (rechts) */
export function UserMessage({ text }) {
  return (
    <div className={styles.userRow}>
      <div className={styles.userBubble}>
        <p className="t-label c-muted">Du</p>
        <p className="t-body c-ink">{text}</p>
      </div>
    </div>
  );
}

/** Methode + „Als angewendet markieren" (zählt im KI-Kompass) */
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

  return (
    <div className={styles.applyMethod}>
      <p className="t-label c-ink">Methode: {[method, model].filter(Boolean).join(' · ')}</p>
      <Button variant="outline" className={styles.applyButton} onClick={markApplied} disabled={state === 'saving' || state === 'done'}>
        {state === 'done' ? '✓ Als angewendet markiert' : 'Als angewendet markieren'}
      </Button>
      {state === 'error' && <p className="t-small c-danger">Konnte nicht gespeichert werden.</p>}
    </div>
  );
}

/** Empfehlung von SMILE zu einem Beispiel-Anlass inkl. Schritte/Prompt */
export function Recommendation({ scenario, conversationId, appliedMethods = [] }) {
  const { name } = useSmile();
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(scenario.prompt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={styles.recommendation}>
      <SmileMessage header={<p className="t-label c-ink">SMILE · Beratender Modus</p>}>
        <p className="t-bubble">{scenario.tip(name)}</p>
      </SmileMessage>

      <p className={`t-small c-muted ${styles.col640}`}>{scenario.chatWhy}</p>

      <button
        type="button"
        className={`t-label c-akzent ${styles.detailsToggle}`}
        aria-expanded={showDetails}
        onClick={() => setShowDetails((v) => !v)}
      >
        Schritte und Prompt {showDetails ? 'ausblenden' : 'ansehen'}&nbsp;&nbsp;{showDetails ? '↑' : '↓'}
      </button>

      {showDetails && (
        <div className={styles.details}>
          <ol className={styles.steps}>
            {scenario.steps.map((step, i) => (
              <li key={step} className="t-small c-ink">
                <span className="t-label">{i + 1}.</span> {step}
              </li>
            ))}
          </ol>
          <div className={styles.promptBox}>
            <p className="t-label c-muted">Beispiel-Prompt</p>
            <p className="t-small c-ink">{scenario.prompt}</p>
            <button type="button" className="t-label c-akzent" onClick={copyPrompt}>
              {copied ? '✓ Kopiert' : 'Prompt kopieren'}
            </button>
          </div>
        </div>
      )}

      <ApplyMethod
        key={String(appliedMethods.includes(scenario.method))}
        method={scenario.method}
        model={scenario.model}
        conversationId={conversationId}
        alreadyApplied={appliedMethods.includes(scenario.method)}
      />
    </div>
  );
}

/**
 * Antwort von SMILE aus dem Backend (text, why, method, recommendedModel, activeServices).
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
  return (
    <div className={styles.recommendation}>
      <SmileMessage header={<p className="t-label c-ink">SMILE</p>}>
        <p className="t-bubble">{text}</p>
      </SmileMessage>
      {why && <p className={`t-small c-muted ${styles.col640}`}>{why}</p>}
      {activeServices.length > 0 && (
        <p className="t-small c-muted">
          Verbundene Quellen:{' '}
          {activeServices.map((id) => serviceLabels[id] ?? id).join(', ')}
        </p>
      )}
      {method && (
        <ApplyMethod
          key={String(appliedMethods.includes(method))}
          method={method}
          model={recommendedModel}
          conversationId={conversationId}
          alreadyApplied={appliedMethods.includes(method)}
        />
      )}
    </div>
  );
}

export function PendingReply() {
  return (
    <SmileMessage header={<p className="t-label c-ink">SMILE</p>}>
      <p className="t-bubble c-muted">SMILE denkt nach …</p>
    </SmileMessage>
  );
}
