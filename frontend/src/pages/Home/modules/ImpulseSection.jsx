import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { chatWithScenario } from '@/routes';
import { SCENARIO_LIST } from '@/data/chatScenarios';
import ArrowLink from '@/components/ui/ArrowLink';
import DataSourcesDialog from '@/components/dialogs/DataSourcesDialog';
import styles from '../HomePage.module.css';

/** „Impulse aus deinem Alltag": KI-Tipps zu Beispiel-Mail und -Termin. */
export default function ImpulseSection() {
  const { name } = useSmile();
  const [dataSourcesOpen, setDataSourcesOpen] = useState(false);

  return (
    <section className={styles.section} aria-labelledby="impulse">
      <div className={styles.sectionHeader}>
        <h3 id="impulse" className="t-heading c-ink">
          Impulse aus deinem Alltag
        </h3>
        <ArrowLink onClick={() => setDataSourcesOpen(true)}>Datenquellen &amp; Leserechte</ArrowLink>
      </div>
      <p className="t-small c-muted">
        Beispieldaten · Keine Konten verbunden · Vorgesehen ist ausschließlich Lesezugriff.
      </p>

      <div className={styles.cardRow}>
        {SCENARIO_LIST.map((s) => (
          <article key={s.id} className={`${styles.card} ${styles.cardOutlined} ${styles.flex1}`}>
            <p className="t-label c-muted">SMILE · {s.source} · Beispiel</p>
            <div className={styles.stack4}>
              <h4 className="t-heading c-ink">{s.title}</h4>
              <p className="t-small c-muted">{s.detail}</p>
            </div>
            <p className="t-body c-ink">{s.tip(name)}</p>
            <p className="t-small c-muted">{s.homeWhy}</p>
            <ArrowLink to={chatWithScenario(s.id)} spread>
              Tipp im Chat ansehen
            </ArrowLink>
          </article>
        ))}
      </div>

      <DataSourcesDialog open={dataSourcesOpen} onClose={() => setDataSourcesOpen(false)} />
    </section>
  );
}
