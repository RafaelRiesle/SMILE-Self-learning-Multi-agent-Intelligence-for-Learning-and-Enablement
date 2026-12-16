import { useId } from 'react';
import { getUpcomingFeature } from '@/data/upcomingFeatures';
import styles from './ComingSoon.module.css';

/**
 * Grey out a planned feature and mark it "Bald verfügbar"; screen readers hear the badge and the description from
 * src/data/upcomingFeatures.js. If the feature is no longer in that list, the children render unchanged.
 */
export default function ComingSoon({ feature, className = '', children }) {
  const id = useId();
  const upcoming = getUpcomingFeature(feature);
  if (!upcoming) return children;

  const badgeId = `${id}-badge`;
  const descriptionId = `${id}-description`;
  return (
    <div
      role="group"
      aria-disabled="true"
      aria-labelledby={badgeId}
      aria-describedby={descriptionId}
      className={`${styles.comingSoon} ${className}`}
    >
      <span id={badgeId} className={`t-mono ${styles.badge}`}>
        Bald verfügbar
      </span>
      <span id={descriptionId} className="visually-hidden">
        {upcoming.description}
      </span>
      {/* inert: the planned controls can be neither focused nor clicked. inert="" is a React 18 workaround; with
          React 19 write `inert` (boolean), otherwise the attribute is dropped. e2e/coming-soon.spec.js checks focus. */}
      <div className={styles.content} inert="">
        {children}
      </div>
    </div>
  );
}
