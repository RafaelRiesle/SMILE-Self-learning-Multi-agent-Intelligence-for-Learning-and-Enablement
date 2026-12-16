import styles from './SaveStatus.module.css';

/** Show the state of the last change at the top of a settings section: saving, "Gespeichert" or the error. */
export default function SaveStatus({ state }) {
  return (
    <div className={styles.saveStatus}>
      <p role="status" className={`t-small ${state.status === 'saved' ? styles.saved : 'c-muted'}`}>
        {state.status === 'saving' && 'Wird gespeichert …'}
        {state.status === 'saved' && 'Gespeichert'}
      </p>
      {state.status === 'error' && (
        <p role="alert" className="t-small c-danger">
          Nicht gespeichert: {state.message}
        </p>
      )}
    </div>
  );
}
