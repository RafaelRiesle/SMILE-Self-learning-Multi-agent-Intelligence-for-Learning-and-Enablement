import styles from './ToggleSwitch.module.css';

/** Accessible switch (role="switch"); `disabled` locks it, `describedBy` links a hint explaining why. */
export default function ToggleSwitch({ checked, onChange, label, disabled = false, describedBy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      className={`${styles.switch} ${checked ? styles.on : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.track}>
        <span className={styles.thumb} />
      </span>
    </button>
  );
}
