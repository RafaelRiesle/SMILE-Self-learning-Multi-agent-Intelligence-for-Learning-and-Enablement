import styles from './PageHeader.module.css';

/** Kopfzeile des Arbeitsbereichs: Seitentitel links, Kontext rechts. */
export default function PageHeader({ title, meta = 'Dein KI-Lernbegleiter' }) {
  return (
    <header className={styles.header}>
      <h1 className="t-label c-ink">{title}</h1>
      {meta && <p className="t-small c-muted">{meta}</p>}
    </header>
  );
}
