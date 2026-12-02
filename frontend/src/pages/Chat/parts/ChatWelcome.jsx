import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { chatConversation, chatWithScenario } from '@/routes';
import { SCENARIO_LIST } from '@/data/chatScenarios';
import { answerStyleLabel, positionLabel } from '@/data/profileOptions';
import { listConversations } from '@/services/smileApi';
import ChoiceButton from '@/components/ui/ChoiceButton';
import styles from '../ChatPage.module.css';

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Leerer Chat: Begrüßung, Einstiegsvorschläge, Profilkontext, letzte Gespräche. */
export default function ChatWelcome() {
  const { profile } = useSmile();
  const navigate = useNavigate();
  const [recent, setRecent] = useState([]);
  const profileContext = [positionLabel(profile.position), answerStyleLabel(profile.answerStyle)].filter(Boolean);

  useEffect(() => {
    let cancelled = false;
    listConversations(5)
      .then((list) => !cancelled && setRecent(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className={styles.welcome}>
      <p className="t-label c-muted">SMILE</p>
      <h2 className="t-title c-ink">Wo könntest du KI heute ausprobieren?</h2>
      <p className={`t-body c-muted ${styles.welcomeText}`}>
        Ich schlage dir Methoden und Modelle vor. Ausprobieren und entscheiden bleibt bei dir.
      </p>

      {SCENARIO_LIST.map((s) => (
        <ChoiceButton
          key={s.id}
          size="lg"
          arrow="↗"
          label={s.entryLabel}
          className={styles.entry}
          onClick={() => navigate(chatWithScenario(s.id))}
        />
      ))}

      {profileContext.length > 0 && (
        <p className={`t-small c-muted ${styles.profileContext}`}>
          {profileContext.map((item, i) => (
            <span key={item}>
              {i > 0 && <span aria-hidden="true">·</span>}
              {item}
            </span>
          ))}
        </p>
      )}

      {/* Ergänzt (nicht im Figma): gespeicherte Gespräche aus PostgreSQL */}
      {recent.length > 0 && (
        <nav className={styles.recent} aria-labelledby="letzte-gespraeche">
          <p id="letzte-gespraeche" className="t-label c-muted">
            Deine letzten Gespräche
          </p>
          <ul>
            {recent.map((c) => (
              <li key={c.id}>
                <button type="button" className={styles.recentItem} onClick={() => navigate(chatConversation(c.id))}>
                  <span className="t-body c-ink">{c.title}</span>
                  <span className="t-small c-muted">{dateFormat.format(new Date(c.updatedAt))}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
