import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { useNotifications } from '@/context/useNotifications';
import { ROUTES, settingsSection } from '@/routes';
import { updateDayLabel } from '@/data/profileOptions';
import { AI_NEWS, MICROSOFT_FEATURES, NEWS_SOURCE, PRODUCT_LABELS, TRY_IT, WEEKLY_SLIDES } from '@/data/homeContent';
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

/** Return a `YYYY-MM-DD` date as a short German label, e.g. „15. Dez.“; other text stays as it is. */
function dateLabel(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) return value || 'Neu';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}

/**
 * One entry of a slide (AGALL-164): label and title on the first line, the action at its end, one sentence of benefit
 * below. Every slide uses it, so all slides read the same way; long texts end in „…“ and show in full on hover.
 * With a try-it question the action opens the chat with it and a line shows the question (AGALL-167); without one,
 * the action links the source.
 */
function SlideEntry({ label, title, benefit, href, tryPrompt, onTry }) {
  return (
    <div className={styles.entry} data-testid="weekly-entry">
      <div className={styles.entryTop}>
        <span className={`t-mono ${styles.label}`}>{label}</span>
        <p className={`t-label c-ink ${styles.clamp}`} title={title}>
          {title}
        </p>
        {tryPrompt ? (
          <button type="button" onClick={() => onTry(tryPrompt)} className={`t-label ${styles.entryAction}`}>
            {TRY_IT.action}
            <SlideIcon name="arrowRight" size={14} />
          </button>
        ) : (
          href && (
            <a href={href} target="_blank" rel="noreferrer" className={`t-label ${styles.entryAction}`}>
              Mehr erfahren
              <span aria-hidden="true">↗</span>
            </a>
          )
        )}
      </div>
      {benefit && (
        <p className={`t-small c-muted ${styles.clamp}`} title={benefit}>
          {benefit}
        </p>
      )}
      {tryPrompt && (
        <p className={`t-small c-muted ${styles.clamp}`} title={tryPrompt}>
          {TRY_IT.hint}: „{tryPrompt}“
        </p>
      )}
    </div>
  );
}

/** Slide 1: the points of the newest weekly update with its one chat action, or when the next one comes. */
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
    <>
      <div className={styles.entries}>
        {latest.items.map((item, i) => (
          <SlideEntry
            key={i} // texts can repeat; the list never reorders
            label={`Punkt ${i + 1}`}
            title={item.text}
            benefit={item.why}
          />
        ))}
      </div>
      {/* All points open the same update in the chat, so the slide keeps one action (AGALL-154). */}
      <button type="button" onClick={view} className={`t-label ${styles.action} ${styles.slideAction}`}>
        {WEEKLY_SLIDES.update.action}
        <SlideIcon name="arrowRight" size={16} />
      </button>
    </>
  );
}

/** Slides 2 and 3: entries that each open the chat with their question or link their source. */
function EntrySlide({ entries, onTry }) {
  return (
    <div className={styles.entries}>
      {entries.map((entry, i) => (
        <SlideEntry key={i} {...entry} onTry={onTry} />
      ))}
    </div>
  );
}

/** Head (number, title, source) and entries of one slide. */
function SlideBody({ slide }) {
  return (
    <>
      <div className={styles.slideHead}>
        <p className={`t-mono c-akzent ${styles.eyebrow}`}>{slide.eyebrow}</p>
        <p className="t-small c-muted">
          Quelle: {slide.source}
          {slide.sample && ' · Beispieldaten'}
        </p>
      </div>
      {slide.content}
    </>
  );
}

/**
 * Figma „Wochenupdate“ (AGALL-152): three slides – the newest weekly update, new Microsoft 365 features and new AI
 * insights (AGALL-167) – with arrows and dots. All slides share one background and one entry layout (AGALL-164). Uses
 * the notifications context and the shared insights store, no own request.
 */
export default function WeeklyUpdateCard() {
  const { profile } = useSmile();
  const { latest, view } = useNotifications();
  const insights = useInsights();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [thisWeek] = useState(() => isoWeek(new Date())); // fixed while the page is open
  // The week of the update shown, so the Monday before a new update still says which week it covers.
  const week = latest?.periodStart ? isoWeekOf(latest.periodStart) : thisWeek;

  // Same handoff as the hero question (AGALL-162): a new chat that sends the question once.
  const tryInChat = (question) => navigate(ROUTES.chat, { state: { question } });

  const featuresLive = insights?.features?.length > 0;
  const newsLive = insights?.news?.length > 0;
  const features = (featuresLive ? insights.features : MICROSOFT_FEATURES).map((f) => ({
    label: PRODUCT_LABELS[f.product] ?? f.product,
    title: f.title,
    benefit: f.benefit,
    href: f.url,
    tryPrompt: f.tryPrompt,
  }));
  const news = (newsLive ? insights.news.map((n) => ({ ...n, href: n.url })) : AI_NEWS).map((n) => ({
    label: dateLabel(n.date),
    title: n.title,
    benefit: n.description,
    href: n.href ?? NEWS_SOURCE.modelsHref,
    tryPrompt: n.tryPrompt,
  }));

  const slides = [
    {
      ...WEEKLY_SLIDES.update,
      source: latest?.sources.join(' · ') || WEEKLY_UPDATE_SOURCE,
      content: <UpdateSlide latest={latest} view={view} updateDay={updateDayLabel(profile.updateDay) || 'Montag'} />,
    },
    {
      ...WEEKLY_SLIDES.microsoft,
      sample: !featuresLive,
      content: <EntrySlide entries={features} onTry={tryInChat} />,
    },
    { ...WEEKLY_SLIDES.news, sample: !newsLive, content: <EntrySlide entries={news} onTry={tryInChat} /> },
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

      {/* The other slides lie hidden in the same grid cell, so the tallest sets the height and the card never jumps. */}
      <div className={styles.stage}>
        <div className={styles.slide} aria-live="polite" data-testid="weekly-slide">
          <SlideBody slide={slide} />
        </div>
        {slides.map(
          (other, i) =>
            i !== index && (
              <div key={other.eyebrow} className={`${styles.slide} ${styles.ghost}`} aria-hidden="true" inert>
                <SlideBody slide={other} />
              </div>
            ),
        )}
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
