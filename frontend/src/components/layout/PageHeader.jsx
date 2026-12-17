import styles from './PageHeader.module.css';

/** Header of the workspace: page title on the left, context and optional page actions on the right. */
export default function PageHeader({ title, meta = 'Dein KI-Lernbegleiter', actions = null }) {
  return (
    <header className={styles.header}>
      <h1 className="t-label c-ink">{title}</h1>
      <div className={styles.end}>
        {meta && <p className="t-small c-muted">{meta}</p>}
        {actions}
      </div>
    </header>
  );
}
