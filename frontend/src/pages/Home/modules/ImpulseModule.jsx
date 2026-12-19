import { useEffect, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { useNotifications } from '@/context/notificationsContext';
import { getBriefings } from '@/services/smileApi';
import { chatWithScenario } from '@/routes';
import { SCENARIO_LIST } from '@/data/chatScenarios';
import ArrowLink from '@/components/ui/ArrowLink';
import Icon from '@/components/ui/Icon';
import DataSourcesDialog from '@/components/dialogs/DataSourcesDialog';
import homeStyles from '../HomePage.module.css';
import ImpulseCard from './ImpulseCard';
import styles from './ImpulseModule.module.css';

// Below this many hints a dashed tile fills the row, so one card does not stand alone (AGALL-153).
const FULL_ROW = 3;

/** The sample tips on a sample mail and appointment, shown while there are no real hints. */
function SampleImpulses() {
  const { name } = useSmile();
  return (
    <>
      <p className="t-small c-muted">
        Beispieldaten · Keine Konten verbunden · Vorgesehen ist ausschließlich Lesezugriff.
      </p>
      <div className={homeStyles.cardRow}>
        {SCENARIO_LIST.map((s) => (
          <article key={s.id} className={`${homeStyles.card} ${homeStyles.cardOutlined} ${homeStyles.flex1}`}>
            <p className="t-label c-muted">SMILE · {s.source} · Beispiel</p>
            <div className={homeStyles.stack4}>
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
    </>
  );
}

/**
 * „Impulse aus deinem Alltag“ (AGALL-153): hints on new mails and appointments from GET /api/briefings in one grid,
 * else the sample tips. The backend returns only hints of sources an admin granted (ADR 0003), so without a grant,
 * without hints or on an error the samples stay. Reloads when the window gets focus again, like the bell.
 */
export default function ImpulseModule() {
  const { isNewBriefing, viewBriefing } = useNotifications();
  const [briefings, setBriefings] = useState([]);
  const [dataSourcesOpen, setDataSourcesOpen] = useState(false);

  // Load on start and whenever the window gets focus again; no polling. The bell keeps only its newest few.
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getBriefings()
        .then((list) => {
          if (!cancelled) setBriefings(list ?? []);
        })
        .catch(() => {
          if (!cancelled) setBriefings([]);
        });
    load();
    window.addEventListener('focus', load);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', load);
    };
  }, []);

  const newCount = briefings.filter(isNewBriefing).length;

  return (
    <section className={homeStyles.section} aria-labelledby="impulse">
      <div className={homeStyles.sectionHeader}>
        <div className={styles.title}>
          <h3 id="impulse" className="t-heading c-ink">
            Impulse aus deinem Alltag
          </h3>
          {newCount > 0 && <span className={`t-label ${styles.badge}`}>{newCount} neu</span>}
        </div>
        <ArrowLink onClick={() => setDataSourcesOpen(true)}>Datenquellen &amp; Leserechte</ArrowLink>
      </div>

      {briefings.length === 0 ? (
        <SampleImpulses />
      ) : (
        <>
          <p className={`t-small c-muted ${styles.readOnly}`}>
            <Icon name="lock" size={16} />
            Aus Outlook und Kalender · SMILE liest nur, schreibt oder sendet nichts.
          </p>
          <div className={styles.grid}>
            {briefings.map((briefing) => (
              <ImpulseCard
                key={briefing.id}
                briefing={briefing}
                isNew={isNewBriefing(briefing)}
                onOpenChat={viewBriefing}
              />
            ))}
            {briefings.length < FULL_ROW && (
              <div className={styles.moreTile}>
                <p className="t-label c-ink">Mehr kommt automatisch</p>
                <p className="t-small c-muted">
                  Sobald eine neue Mail oder ein Termin ankommt, erscheint hier ein Impuls. Du musst nichts tun.
                </p>
              </div>
            )}
          </div>
        </>
      )}

      <DataSourcesDialog open={dataSourcesOpen} onClose={() => setDataSourcesOpen(false)} />
    </section>
  );
}
