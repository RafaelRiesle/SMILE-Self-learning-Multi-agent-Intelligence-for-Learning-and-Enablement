import { MODEL_RECOMMENDATIONS, USE_CASE_LABELS } from '@/data/homeContent';
import ArrowLink from '@/components/ui/ArrowLink';
import useInsights from '../useInsights';
import styles from '../HomePage.module.css';

const AA_URL = 'https://artificialanalysis.ai';
const AA_MODELS_URL = `${AA_URL}/models`;
const fullDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Zeile unter den Karten: Stand der Daten bzw. warum (noch) Beispieldaten erscheinen */
function statusNote(insights, live) {
  if (live && insights.asOf) {
    return `Artificial Analysis · Stand: ${fullDate.format(new Date(insights.asOf))} · wird täglich automatisch aktualisiert`;
  }
  if (insights?.status === 'refreshing') return 'Aktuelle Daten von Artificial Analysis werden geladen …';
  if (insights?.status === 'unavailable' && insights.message) return `Beispieldaten · ${insights.message}`;
  return 'Beispieldaten · Live-Daten erscheinen, sobald Artificial Analysis eingerichtet ist.';
}

/**
 * „Welches Modell für welche Aufgabe?"
 * Mit Live-Daten aus Artificial Analysis (insights.models), sonst Beispieldaten.
 */
export default function ModelSection() {
  const insights = useInsights();
  const live = insights?.models?.length > 0;
  const cards = live
    ? insights.models.map((m) => ({
        key: m.useCase,
        useCase: USE_CASE_LABELS[m.useCase] ?? m.useCase,
        model: m.model,
        highlight: [m.creator, m.highlight].filter(Boolean).join(' · '),
        description: m.description,
        href: m.url ?? AA_MODELS_URL, // ohne eigenen Link: Modellübersicht bei Artificial Analysis
      }))
    : MODEL_RECOMMENDATIONS.map((m) => ({ key: m.model, ...m }));

  return (
    <section className={`${styles.section} ${styles.sectionTight}`} aria-labelledby="modelle">
      <div className={styles.sectionHeader}>
        <h3 id="modelle" className="t-heading c-ink">
          Welches Modell für welche Aufgabe?
        </h3>
        <ArrowLink href={AA_URL} arrow="↗">
          {live ? 'Laut Artificial Analysis' : 'Artificial Analysis'}
        </ArrowLink>
      </div>

      <div className={styles.cardRow}>
        {cards.map((m) => (
          <article key={m.key} className={`${styles.card} ${styles.cardFilled} ${styles.flex1} ${styles.modelCard}`}>
            <p className="t-label c-muted">{m.useCase}</p>
            <h4 className="t-heading c-ink">{m.model}</h4>
            {m.highlight && <p className="t-label c-akzent">{m.highlight}</p>}
            <p className="t-small c-muted">{m.description}</p>
            <ArrowLink href={m.href} arrow="↗">
              Modelldaten ansehen
            </ArrowLink>
          </article>
        ))}
      </div>

      <p className="t-small c-muted" role="status">
        {statusNote(insights, live)} · keine Rangliste
      </p>
    </section>
  );
}
