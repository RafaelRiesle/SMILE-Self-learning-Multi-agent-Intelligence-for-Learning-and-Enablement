import { useEffect, useId, useRef, useState } from 'react';
import ComingSoon from '@/components/ui/ComingSoon';
import Icon from '@/components/ui/Icon';
import styles from './ChatComposer.module.css';

/** Planned chat modes (prototype: COMPOSER_MODES without „Regel-Check“, which stays hidden). */
const MODES = ['Tool finden', 'Prompt verbessern', 'Erklären'];
const LINE_HEIGHT = 24;
const MAX_LINES = 6;

/** Input „Nachricht an SMILE“: Enter sends, Shift+Enter adds a line; modes are still planned. */
export default function ChatComposer({ onSend, busy = false, disabled = false }) {
  const inputId = useId();
  const hintId = useId();
  const [text, setText] = useState('');
  const textareaRef = useRef(null);
  const empty = text.trim().length === 0;

  // Grow with the text up to six lines, then scroll.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, LINE_HEIGHT * MAX_LINES + 22)}px`;
  }, [text]);

  const submit = () => {
    if (empty || busy || disabled) return;
    onSend(text.trim());
    setText('');
  };

  return (
    <div className={styles.composer}>
      <div className={styles.inner}>
        <div className={styles.head}>
          <label htmlFor={inputId} className="t-label c-ink">
            Nachricht an SMILE
          </label>
          <ComingSoon feature="chatModes" className={styles.modes}>
            <div className={styles.modeButtons}>
              {MODES.map((mode) => (
                <button key={mode} type="button" disabled aria-pressed={false} className={`t-label ${styles.mode}`}>
                  {mode}
                </button>
              ))}
            </div>
          </ComingSoon>
        </div>

        <form
          className={styles.field}
          data-state={busy ? 'loading' : 'idle'}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            ref={textareaRef}
            id={inputId}
            rows={1}
            value={text}
            disabled={disabled}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            aria-describedby={hintId}
            placeholder="Frag nach einer Methode oder einem Modell …"
            className={`t-body ${styles.input}`}
          />
          <button
            type="submit"
            className={styles.send}
            aria-label={busy ? 'SMILE antwortet gerade' : 'Nachricht senden'}
            aria-busy={busy || undefined}
            disabled={empty || busy || disabled}
          >
            <Icon name="send" size={18} />
          </button>
        </form>

        <p id={hintId} className={`t-small c-muted ${styles.hint}`}>
          <span>
            {busy
              ? 'SMILE antwortet gerade. Senden ist gleich wieder möglich.'
              : 'Nur Hinweise: SMILE versendet keine E-Mails und legt keine Termine an oder ändert sie.'}
          </span>
          {!busy && <span className="t-mono">Enter senden · Umschalt+Enter neue Zeile</span>}
        </p>
      </div>
    </div>
  );
}
