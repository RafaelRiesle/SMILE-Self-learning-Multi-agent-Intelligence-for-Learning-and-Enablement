import { useId } from 'react';
import styles from './Field.module.css';

/** Texteingabe mit Label und Hinweis (Login, Profil). */
export default function TextField({ label, hint, size = 'md', className = '', ...inputProps }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className={`${styles.field} ${size === 'lg' ? styles.gap8 : ''} ${className}`}>
      <label htmlFor={id} className="t-label c-ink">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hintId}
        className={`${styles.box} ${styles.input} ${size === 'lg' ? styles.lg : ''}`}
        {...inputProps}
      />
      {hint && (
        <span id={hintId} className="t-small c-muted">
          {hint}
        </span>
      )}
    </div>
  );
}
