import styles from './ChoiceButton.module.css';

/**
 * Auswahlzeile mit Pfeil (Onboarding-Antworten, Chat-Einstiegsvorschläge, Dienste).
 * size: "md" (52px, Label fett) | "lg" (54px, Body-Text)
 */
export default function ChoiceButton({ label, arrow = '→', size = 'md', className = '', ...rest }) {
  return (
    <button type="button" className={`${styles.choice} ${styles[size]} ${className}`} {...rest}>
      <span className={styles.label}>{label}</span>
      <span className={styles.arrow} aria-hidden="true">
        {arrow}
      </span>
    </button>
  );
}
