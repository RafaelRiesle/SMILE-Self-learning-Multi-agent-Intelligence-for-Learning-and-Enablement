import { useEffect, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { listConversations } from '@/services/smileApi';
import { ROUTES, chatConversation } from '@/routes';
import Icon from '@/components/ui/Icon';
import styles from './HeroModule.module.css';

/** Fixed starter questions from Figma; each opens a new chat that sends exactly this text. */
const SUGGESTIONS = ['Wie fasse ich ein Meeting zusammen?', 'Was ist neu in Copilot?'];

/**
 * Figma „Home“ hero (AGALL-162): greeting, a question that opens a new chat and is sent there once, two suggestions
 * and the newest conversation to continue. Without a saved conversation (or if the list fails) that entry is left out.
 */
export default function HeroModule() {
  const { name } = useSmile();
  const navigate = useNavigate();
  const headingId = useId();
  const inputId = useId();
  const [question, setQuestion] = useState('');
  const [latest, setLatest] = useState(null);

  useEffect(() => {
    let cancelled = false;
    listConversations(1)
      .then((list) => !cancelled && setLatest(list?.[0] ?? null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const ask = (text) => {
    const trimmed = text.trim();
    navigate(ROUTES.chat, trimmed ? { state: { question: trimmed } } : undefined);
  };

  return (
    <section className={styles.hero} aria-labelledby={headingId}>
      <span aria-hidden="true" className={styles.circleTop} />
      <span aria-hidden="true" className={styles.circleBottom} />
      <div className={styles.inner}>
        <h2 id={headingId} className="t-title">
          Hallo {name}.
        </h2>
        <p className={`t-small ${styles.subtitle}`}>Was möchtest du heute mit KI ausprobieren?</p>

        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            ask(question);
          }}
        >
          <label htmlFor={inputId} className="visually-hidden">
            Frage an SMILE
          </label>
          <input
            id={inputId}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Frag SMILE, z. B. „Wie fasse ich ein Meeting mit Copilot zusammen?“"
            className={`t-small ${styles.input}`}
          />
          <button type="submit" className={`t-label ${styles.askButton}`}>
            Fragen
            <Icon name="arrowRight" size={18} />
          </button>
        </form>

        <div className={styles.actions}>
          {SUGGESTIONS.map((text) => (
            <button key={text} type="button" className={`t-small ${styles.suggestion}`} onClick={() => ask(text)}>
              {text}
            </button>
          ))}
          {latest && (
            <Link to={chatConversation(latest.id)} className={styles.resume}>
              <span className={styles.resumeIcon}>
                <Icon name="undo" size={16} />
              </span>
              <span>
                <span className={`t-mono ${styles.resumeLabel}`}>Weiter, wo du aufgehört hast</span>
                <span className={`t-label ${styles.resumeTitle}`}>{latest.title}</span>
              </span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
