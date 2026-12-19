import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import useHiddenImpulses from './useHiddenImpulses';
import styles from './ImpulseModule.module.css';

// How long „Rückgängig“ stays after hiding a hint.
const UNDO_MS = 6000;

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

/** Return which cards of the row are visible, e.g. `{ first: 1, last: 3, atStart: true, atEnd: false }`. */
function rowPosition(row, count) {
  const card = row.firstElementChild;
  if (!card || count === 0) return { first: 0, last: 0, atStart: true, atEnd: true };
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const step = card.getBoundingClientRect().width + gap;
  const perView = Math.max(1, Math.round((row.clientWidth + gap) / step));
  const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
  const first = atEnd ? Math.max(1, count - perView + 1) : Math.round(row.scrollLeft / step) + 1;
  return { first, last: Math.min(count, first + perView - 1), atStart: row.scrollLeft <= 2, atEnd };
}

/**
 * „Impulse aus deinem Alltag“ (AGALL-153): hints on new mails and appointments from GET /api/briefings in one grid,
 * else the sample tips. The backend returns only hints of sources an admin granted (ADR 0003), so without a grant,
 * without hints or on an error the samples stay. The hints sit in one row of fixed height that the arrows move;
 * ✕ hides a hint in this browser, with „Rückgängig“ for a moment. Reloads when the window gets focus, like the bell.
 */
export default function ImpulseModule() {
  const { id: userId } = useSmile();
  const { isNewBriefing, viewBriefing } = useNotifications();
  const { isHidden, hide, show } = useHiddenImpulses(userId);
  const [briefings, setBriefings] = useState([]);
  const [dataSourcesOpen, setDataSourcesOpen] = useState(false);
  const [undo, setUndo] = useState(null); // the hint hidden last, while „Rückgängig“ is offered
  const [position, setPosition] = useState({ first: 0, last: 0, atStart: true, atEnd: true });
  const rowRef = useRef(null);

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

  const visible = briefings.filter((briefing) => !isHidden(briefing));
  const newCount = visible.filter(isNewBriefing).length;

  const measure = useCallback(() => {
    const row = rowRef.current;
    setPosition(row ? rowPosition(row, row.children.length) : { first: 0, last: 0, atStart: true, atEnd: true });
  }, []);
  useLayoutEffect(measure, [measure, visible.length]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  useEffect(() => {
    if (!undo) return undefined;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const hideCard = (briefing) => {
    hide(briefing);
    setUndo(briefing);
  };
  const undoHide = () => {
    show(undo);
    setUndo(null);
  };
  /** Move the row by one view to the left (-1) or right (1). */
  const page = (direction) => {
    const row = rowRef.current;
    row?.scrollBy({ left: direction * row.clientWidth, behavior: 'smooth' });
  };
  const scrolls = !(position.atStart && position.atEnd);

  return (
    <section className={homeStyles.section} aria-labelledby="impulse">
      <div className={homeStyles.sectionHeader}>
        <div className={styles.title}>
          <h3 id="impulse" className="t-heading c-ink">
            Impulse aus deinem Alltag
          </h3>
          {newCount > 0 && <span className={`t-label ${styles.badge}`}>{newCount} neu</span>}
        </div>
        <div className={styles.headActions}>
          <ArrowLink onClick={() => setDataSourcesOpen(true)}>Datenquellen &amp; Leserechte</ArrowLink>
          {visible.length > 0 && scrolls && (
            <div className={styles.arrows}>
              <button
                type="button"
                className={styles.arrow}
                aria-label="Vorherige Impulse"
                disabled={position.atStart}
                onClick={() => page(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                className={styles.arrow}
                aria-label="Nächste Impulse"
                disabled={position.atEnd}
                onClick={() => page(1)}
              >
                ›
              </button>
            </div>
          )}
        </div>
      </div>

      {briefings.length === 0 ? (
        <SampleImpulses />
      ) : (
        <>
          <p className={`t-small c-muted ${styles.readOnly}`}>
            <Icon name="lock" size={16} />
            <span>
              Aus Outlook und Kalender · SMILE liest nur, schreibt oder sendet nichts.
              {visible.length > 0 &&
                (scrolls
                  ? position.first === position.last
                    ? ` Impuls ${position.first} von ${visible.length}`
                    : ` Impulse ${position.first}–${position.last} von ${visible.length}`
                  : ' Neue Impulse erscheinen hier automatisch.')}
            </span>
          </p>
          {visible.length === 0 ? (
            <p className="t-small c-muted">Alle Impulse ausgeblendet. Neue erscheinen hier automatisch.</p>
          ) : (
            <div className={styles.viewport}>
              <div ref={rowRef} className={styles.row} onScroll={measure}>
                {visible.map((briefing) => (
                  <ImpulseCard
                    key={briefing.id}
                    briefing={briefing}
                    isNew={isNewBriefing(briefing)}
                    onOpenChat={viewBriefing}
                    onHide={hideCard}
                  />
                ))}
              </div>
              {!position.atEnd && <div className={styles.fade} aria-hidden="true" />}
            </div>
          )}
        </>
      )}

      <div role="status" className={styles.undoSlot}>
        {undo && (
          <div className={`t-small ${styles.undo}`}>
            „{undo.title}“ ausgeblendet
            <button type="button" className={`t-label ${styles.undoButton}`} onClick={undoHide}>
              Rückgängig
            </button>
          </div>
        )}
      </div>

      <DataSourcesDialog open={dataSourcesOpen} onClose={() => setDataSourcesOpen(false)} />
    </section>
  );
}
