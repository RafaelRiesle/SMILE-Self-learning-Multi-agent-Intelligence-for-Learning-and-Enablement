import { Link } from 'react-router-dom';
import styles from './ArrowLink.module.css';

/**
 * Text link with an arrow, e.g. "In den Einstellungen anpassen  →" or "Modelldaten ansehen  ↗".
 * spread: arrow aligned right (large variant, e.g. "Tipp im Chat ansehen … →").
 * tone: "ink" | "akzent" | "muted"
 */
export default function ArrowLink({
  to,
  href,
  onClick,
  arrow = '→',
  spread = false,
  tone = 'ink',
  className = '',
  children,
  ...rest
}) {
  const cls = `${styles.link} ${spread ? styles.spread : ''} ${styles[tone]} ${className}`;
  const content = (
    <>
      <span className={styles.label}>{children}</span>
      <span className={spread ? styles.arrowLarge : styles.arrow} aria-hidden="true">
        {arrow}
      </span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={cls} {...rest}>
        {content}
      </Link>
    );
  }
  if (href) {
    const external = /^https?:/.test(href);
    return (
      <a
        href={href}
        className={cls}
        {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
        {...rest}
      >
        {content}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls} {...rest}>
      {content}
    </button>
  );
}
