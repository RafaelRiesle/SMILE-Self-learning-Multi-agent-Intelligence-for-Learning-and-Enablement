import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { useNotifications } from '@/context/notificationsContext';
import { settingsSection } from '@/routes';
import { updateDayLabel } from '@/data/profileOptions';
import { MODEL_RECOMMENDATIONS, AI_NEWS, NEWS_SOURCE, USE_CASE_LABELS, WEEKLY_SLIDES } from '@/data/homeContent';
import { WEEKLY_UPDATE_SOURCE } from '@/data/notificationTexts';
import ArrowLink from '@/components/ui/ArrowLink';
import useInsights from '../useInsights';
import styles from './WeeklyUpdateCard.module.css';

// Figma icons (ui.tsx) only this card uses; the shared Icon component holds the settings icons.
const ICONS = {
  wand: <path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M3 21l9-9M12.2 6.2 11 5" />,
  chevronLeft: <path d="m15 18-6-6 6-6" />,
  chevronRight: <path d="m9 18 6-6-6-6" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
};

/** Draw one Figma stroke icon; hidden from screen readers. */
function SlideIcon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={styles.icon}
    >
      {ICONS[name]}
    </svg>
  );
}

/** Return the ISO 8601 calendar week of `date`, e.g. 51 for 17.12.2026. */
function isoWeek(date) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  day.setUTCDate(day.getUTCDate() + 3 - ((day.getUTCDay() + 6) % 7)); // Thursday of this week decides the year
  const firstThursday = new Date(Date.UTC(day.getUTCFullYear(), 0, 4));
  return 1 + Math.round((day - firstThursday) / 86400000 / 7 - 3 / 7 + ((firstThursday.getUTCDay() + 6) % 7) / 7);
}

/** Return the ISO calendar week of a `YYYY-MM-DD` date, read as a local date. */
function isoWeekOf(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return isoWeek(new Date(year, month - 1, day));
}

/** One line of a slide: title, info and an action (button or link). */
function UpdateRow({ title, meta, action, onClick, href }) {
  const label = (
    <>
      {action}
      <SlideIcon name="arrowRight" size={16} />
    </>
  );
  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <p className={`t-label c-ink ${styles.clamp}`}>{title}</p>
        {meta && <p className={`t-small c-muted ${styles.clamp}`}>{meta}</p>}
      </div>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={`t-label ${styles.action}`}>
          {label}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={`t-label ${styles.action}`}>
          {label}
        </button>
      )}
    </div>
  );
}

/** Slide 1: the points of the newest weekly update, or when the next one comes. */
function UpdateSlide({ latest, view, updateDay }) {
  if (!latest) {
    return (
      <div className={styles.empty}>
        <p className="t-small c-muted">
          Noch kein Wochen-Update. Es kommt an deinem Update-Tag ({updateDay}), wenn du Benachrichtigungen erlaubt hast.
        </p>
        <ArrowLink to={settingsSection('benachrichtigungen')}>In den Einstellungen anpassen</ArrowLink>
      </div>
    );
  }
  return (
    <div className={styles.rows}>
      {latest.items.map((item, i) => (
        <UpdateRow
          key={i} // texts can repeat; the list never reorders
          title={item.text}
          meta={item.why}
          action={WEEKLY_SLIDES.update.action}
          onClick={view}
        />
      ))}
    </div>
  );
}

/** Slide 2: the recommended model per use case (live from Artificial Analysis, else sample data). */
function ModelSlide({ models }) {
  return (
    <div className={styles.tiles}>
      {models.map((m, i) => (
        <div key={i} className={styles.tile}>
          <p className="t-small c-muted">{m.useCase}</p>
          <p className="t-body c-ink">
            <strong>{m.model}</strong>
          </p>
          {m.highlight && <p className={`t-small ${styles.success}`}>{m.highlight}</p>}
          {m.description && <p className={`t-small c-muted ${styles.clamp}`}>{m.description}</p>}
          <a href={m.href} target="_blank" rel="noreferrer" className={`t-label ${styles.action} ${styles.tileAction}`}>
            {WEEKLY_SLIDES.models.action}
            <SlideIcon name="arrowRight" size={16} />
          </a>
        </div>
      ))}
    </div>
  );
}

/**
 * Figma „Wochenupdate“ (AGALL-152): three slides – the newest weekly update, the models of the week and the newest
 * AI insights – with arrows and dots. Uses the notifications context and the shared insights store, no own request.
 */
export default function WeeklyUpdateCard() {
  const { profile } = useSmile();
  const { latest, view } = useNotifications();
  const insights = useInsights();
  const [index, setIndex] = useState(0);
  const [thisWeek] = useState(() => isoWeek(new Date())); // fixed while the page is open
  // The week of the update shown, so the Monday before a new update still says which week it covers.
  const week = latest?.periodStart ? isoWeekOf(latest.periodStart) : thisWeek;

  const modelsLive = insights?.models?.length > 0;
  const newsLive = insights?.news?.length > 0;
  const models = modelsLive
    ? insights.models.map((m) => ({
        useCase: USE_CASE_LABELS[m.useCase] ?? m.useCase,
        model: m.model,
        highlight: [m.creator, m.highlight].filter(Boolean).join(' · '),
        description: m.description,
        href: m.url ?? NEWS_SOURCE.modelsHref,
      }))
    : MODEL_RECOMMENDATIONS.map((m) => ({
        useCase: m.useCase,
        model: m.model,
        description: m.description,
        href: m.href,
      }));
  const news = newsLive
    ? insights.news.map((n) => ({ title: n.title, description: n.description, href: n.url }))
    : AI_NEWS.map((n) => ({ title: n.title, description: n.description, href: n.href }));

  const slides = [
    {
      ...WEEKLY_SLIDES.update,
      source: latest?.sources.join(' · ') || WEEKLY_UPDATE_SOURCE,
      tone: styles.toneAkzent,
      content: <UpdateSlide latest={latest} view={view} updateDay={updateDayLabel(profile.updateDay) || 'Montag'} />,
    },
    { ...WEEKLY_SLIDES.models, sample: !modelsLive, tone: styles.toneSuccess, content: <ModelSlide models={models} /> },
    {
      ...WEEKLY_SLIDES.news,
      sample: !newsLive,
      tone: styles.toneAkzent,
      content: (
        <div className={styles.rows}>
          {news.map((n, i) => (
            <UpdateRow
              key={i}
              title={n.title}
              meta={n.description}
              action={WEEKLY_SLIDES.news.action}
              href={n.href ?? NEWS_SOURCE.modelsHref}
            />
          ))}
        </div>
      ),
    },
  ];
  const slide = slides[index];
  const go = (next) => setIndex((next + slides.length) % slides.length);

  return (
    <section className={styles.card} aria-labelledby="wochenupdate">
      <div className={styles.head}>
        <div className={styles.title}>
          <span className={styles.iconTile}>
            <SlideIcon name="wand" />
          </span>
          <div>
            <h3 id="wochenupdate" className="t-heading c-ink">
              Wochenupdate
            </h3>
            <p className="t-small c-muted">KW {week}</p>
          </div>
        </div>
        <div className={styles.arrows}>
          <button
            type="button"
            className={styles.arrow}
            aria-label="Vorheriges Wochenupdate"
            onClick={() => go(index - 1)}
          >
            <SlideIcon name="chevronLeft" />
          </button>
          <button
            type="button"
            className={styles.arrow}
            aria-label="Nächstes Wochenupdate"
            onClick={() => go(index + 1)}
          >
            <SlideIcon name="chevronRight" />
          </button>
        </div>
      </div>

      <div className={`${styles.slide} ${slide.tone}`} aria-live="polite" data-testid="weekly-slide">
        <div className={styles.slideHead}>
          <p className={`t-mono c-akzent ${styles.eyebrow}`}>{slide.eyebrow}</p>
          <p className="t-small c-muted">
            Quelle: {slide.source}
            {slide.sample && ' · Beispieldaten'}
          </p>
        </div>
        {slide.content}
      </div>

      <div className={styles.dots} role="group" aria-label={`Wochenupdate ${index + 1} von ${slides.length}`}>
        {slides.map((s, dot) => (
          <button
            key={s.eyebrow}
            type="button"
            className={styles.dot}
            aria-label={`Wochenupdate ${dot + 1} anzeigen`}
            aria-current={dot === index}
            onClick={() => go(dot)}
          >
            <span className={`${styles.dotBar} ${dot === index ? styles.dotActive : ''}`} />
          </button>
        ))}
      </div>
    </section>
  );
}
