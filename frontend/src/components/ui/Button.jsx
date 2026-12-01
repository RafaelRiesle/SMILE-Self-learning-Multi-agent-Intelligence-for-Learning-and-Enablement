import { Link } from 'react-router-dom';
import styles from './Button.module.css';

/**
 * Button im SMILE-Stil.
 * variant: "primary" (Akzent gefüllt) | "secondary" (weiß, Akzent-Text) | "outline" (Rahmen, Ink-Text)
 * Mit `to` wird ein Router-Link gerendert, mit `href` ein normaler Link.
 */
export default function Button({ variant = 'primary', to, href, className = '', children, ...rest }) {
  const cls = `${styles.button} ${styles[variant]} ${className}`;

  if (to) {
    return (
      <Link to={to} className={cls} {...rest}>
        {children}
      </Link>
    );
  }
  if (href) {
    return (
      <a href={href} className={cls} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  );
}
