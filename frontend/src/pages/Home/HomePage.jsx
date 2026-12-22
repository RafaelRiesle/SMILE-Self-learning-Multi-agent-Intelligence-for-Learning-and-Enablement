import PageHeader from '@/components/layout/PageHeader';
import { HOME_MODULES } from './modules/registry';
import { ACTIVE_HOME_MODULES } from './modules/activeModules';
import styles from './HomePage.module.css';

/** The registered modules listed in ACTIVE_HOME_MODULES; unknown IDs are skipped so the others still render. */
function activeModules() {
  return ACTIVE_HOME_MODULES.flatMap((id) => {
    if (HOME_MODULES[id]) return [HOME_MODULES[id]];
    if (import.meta.env.DEV) console.warn(`Home: unknown module ID "${id}" in ACTIVE_HOME_MODULES – skipped.`);
    return [];
  });
}

/** Figma: „Home" – the active modules, starting with the greeting (hero); knows no single section. */
export default function HomePage() {
  const modules = activeModules();

  return (
    <>
      <PageHeader title="Home" />

      <div className={styles.content}>
        {modules.map(({ id, Component }) => (
          <Component key={id} />
        ))}
      </div>
    </>
  );
}
