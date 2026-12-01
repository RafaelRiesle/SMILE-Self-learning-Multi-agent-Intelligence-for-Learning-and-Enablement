import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import PageHeader from '@/components/layout/PageHeader';
import DataSourcesDialog from '@/components/dialogs/DataSourcesDialog';
import AiCompassCard from './sections/AiCompassCard';
import WeeklyUpdateCard from './sections/WeeklyUpdateCard';
import ImpulseSection from './sections/ImpulseSection';
import ModelSection from './sections/ModelSection';
import NewsSection from './sections/NewsSection';
import useInsights from './useInsights';
import styles from './HomePage.module.css';

/** Figma: „Home" */
export default function HomePage() {
  const { name } = useSmile();
  const [dataSourcesOpen, setDataSourcesOpen] = useState(false);
  const insights = useInsights(); // Live-Überblick aus Artificial Analysis (oder null)

  return (
    <>
      <PageHeader title="Home" />

      <div className={styles.content}>
        <div className={styles.greeting}>
          <h2 className="t-title c-ink">Hallo {name}.</h2>
          <p className="t-body c-muted">Dein Überblick für mehr KI im Arbeitsalltag.</p>
        </div>

        <div className={styles.weekRow}>
          <AiCompassCard />
          <WeeklyUpdateCard />
        </div>

        <ImpulseSection onOpenDataSources={() => setDataSourcesOpen(true)} />
        <ModelSection insights={insights} />
        <NewsSection insights={insights} />
      </div>

      <DataSourcesDialog open={dataSourcesOpen} onClose={() => setDataSourcesOpen(false)} />
    </>
  );
}
