import { useState } from 'react';
import styles from '../ChatPage.module.css';

/** Eingabefeld „Frag nach einer Methode oder einem Modell …" */
export default function ChatComposer({ onSend, disabled }) {
  const [text, setText] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value);
    setText('');
  };

  return (
    <div className={styles.composer}>
      <form className={styles.composerField} onSubmit={handleSubmit}>
        <label htmlFor="chat-input" className="visually-hidden">
          Nachricht an SMILE
        </label>
        <input
          id="chat-input"
          className={styles.composerInput}
          placeholder="Frag nach einer Methode oder einem Modell …"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={styles.sendButton} disabled={disabled || !text.trim()} aria-label="Nachricht senden">
          ↑
        </button>
      </form>
      <p className={`t-small c-muted ${styles.center}`}>
        Nur Hinweise: SMILE versendet keine E-Mails und legt keine Termine an oder ändert sie.
      </p>
    </div>
  );
}
