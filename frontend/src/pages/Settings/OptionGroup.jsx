import { useId } from 'react';
import styles from './OptionGroup.module.css';

/**
 * Single choice as a row of chips (role="radiogroup"); `onChange(id)` runs only for a different option.
 * `label` and `hint` name and describe the group for screen readers.
 */
export default function OptionGroup({ label, hint, options, value, onChange }) {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div className={styles.group}>
      <span id={labelId} className="t-label c-ink">
        {label}
      </span>
      {hint && (
        <span id={hintId} className="t-small c-muted">
          {hint}
        </span>
      )}
      <div role="radiogroup" aria-labelledby={labelId} aria-describedby={hintId} className={styles.options}>
        {options.map((option) => {
          const selected = option.id === value;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`t-label ${styles.option} ${selected ? styles.selected : ''}`}
              onClick={() => {
                if (!selected) onChange(option.id);
              }}
            >
              {option.label}
              {selected && <span aria-hidden="true">✓</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
