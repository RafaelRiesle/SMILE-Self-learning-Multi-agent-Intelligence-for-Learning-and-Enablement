import styles from './Field.module.css';

/** Profil-Feld mit aktuellem Wert und „Ändern" – öffnet einen Auswahldialog. */
export default function SelectField({ label, value, hint, onClick }) {
  return (
    <div className={styles.field}>
      <span className="t-label c-ink">{label}</span>
      <button type="button" className={`${styles.box} ${styles.select}`} onClick={onClick}>
        <span className="t-body c-ink">{value || '–'}</span>
        <span className="t-small c-muted">Ändern</span>
        <span className="visually-hidden">{label} ändern</span>
      </button>
      {hint && <span className="t-small c-muted">{hint}</span>}
    </div>
  );
}
