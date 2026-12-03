import { useSmile } from '@/context/SmileContext';
import PageHeader from '@/components/layout/PageHeader';
import { HOME_MODULES } from './modules/registry';
import { ACTIVE_HOME_MODULES } from './modules/activeModules';
import styles from './HomePage.module.css';

/** Figma: „Home" – greeting plus the active modules; knows no single section. */
export default function HomePage() {
  const { name } = useSmile();
  // Unknown IDs are skipped so the remaining modules still render.
  const modules = ACTIVE_HOME_MODULES.map((id) => HOME_MODULES[id]).filter(Boolean);

  return (
    <>
      <PageHeader title="Home" />

      <div className={styles.content}>
        <div className={styles.greeting}>
          <h2 className="t-title c-ink">Hallo {name}.</h2>
          <p className="t-body c-muted">Dein Überblick für mehr KI im Arbeitsalltag.</p>
        </div>

        {modules.map(({ id, Component }) => (
          <Component key={id} />
        ))}
      </div>
    </>
  );
}
