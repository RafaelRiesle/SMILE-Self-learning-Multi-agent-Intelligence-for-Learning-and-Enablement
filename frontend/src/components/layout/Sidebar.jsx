import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { useNotifications } from '@/context/useNotifications';
import { ROUTES } from '@/routes';

import logoUrl from '@/assets/brand/smile-logo.svg';
import logoCompactUrl from '@/assets/brand/smile-logo-compact.svg';
import Icon from '@/components/ui/Icon';

import styles from './Sidebar.module.css';

const MAIN_NAV = [
  { to: ROUTES.home, label: 'Home', icon: 'home', end: true },
  { to: ROUTES.chat, label: 'Chat', icon: 'chat' },
];

/**
 * Sidebar with logo, collapse button, main navigation, notifications and "Profil & Einstellungen".
 * The logo leads back to Home (AGALL-161); icons and the initial in front of the profile follow Figma.
 * The bell opens the weekly update panel and shows the number of unread notifications (AGALL-143).
 * During onboarding (variant="onboarding") it cannot be used for navigation and shows no bell.
 */
export default function Sidebar({ variant, collapsed, onToggleCollapsed }) {
  const { name } = useSmile();
  const { pathname } = useLocation();
  const inSettings = pathname.startsWith(`${ROUTES.settings}/`);
  const onboarding = variant === 'onboarding';
  const navClass = ({ isActive }) => `${styles.navItem} ${isActive ? styles.active : ''}`;

  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''}`} aria-label="Seitenleiste">
      <div className={styles.brand}>
        {onboarding ? (
          <Logo collapsed={collapsed} />
        ) : (
          <Link to={ROUTES.home} className={styles.homeLink} aria-label="SMILE, zur Startseite" title="Zur Startseite">
            <Logo collapsed={collapsed} />
          </Link>
        )}
      </div>

      <button
        type="button"
        className={styles.collapseButton}
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}
      >
        <Icon name="panel" />
        <span className={styles.text}>Einklappen</span>
      </button>

      <nav className={styles.mainNav} aria-label="Hauptnavigation">
        {MAIN_NAV.map((item) =>
          onboarding ? (
            <div
              key={item.to}
              className={`${styles.navItem} ${item.to === ROUTES.chat ? styles.active : ''}`}
              aria-disabled="true"
            >
              <Icon name={item.icon} />
              <span className={styles.text}>{item.label}</span>
            </div>
          ) : (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass} title={item.label}>
              <Icon name={item.icon} />
              <span className={styles.text}>{item.label}</span>
            </NavLink>
          ),
        )}
      </nav>

      <div className={styles.account}>
        <div className={styles.divider} />

        {!onboarding && <NotificationBell />}

        {onboarding ? (
          <div className={styles.profileItem}>
            <Initial name={name} />
            <ProfileText name={name} subtitle="Einrichtung läuft" />
          </div>
        ) : (
          <Link
            to={ROUTES.settings}
            className={`${styles.profileItem} ${inSettings ? styles.activeProfile : ''}`}
            aria-current={inSettings ? 'page' : undefined}
            title="Profil & Einstellungen"
          >
            <Initial name={name} />
            <ProfileText name={name} subtitle="Profil & Einstellungen" />
          </Link>
        )}
      </div>
    </aside>
  );
}

/**
 * Bell that leads to Home, where the weekly update and the hints are (AGALL-155); the badge shows the count, the name
 * says it too. On Home itself it scrolls back to the top.
 */
function NotificationBell() {
  const { unreadCount } = useNotifications();
  const { pathname } = useLocation();
  const label = unreadCount > 0 ? `Benachrichtigungen, ${unreadCount} neu` : 'Benachrichtigungen';

  return (
    <Link
      to={ROUTES.home}
      className={styles.bellItem}
      onClick={() => pathname === ROUTES.home && window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label={label}
      title={label}
    >
      <Icon name="bell" />
      <span className={`${styles.text} ${styles.bellText}`}>Benachrichtigungen</span>
      {unreadCount > 0 && (
        <span aria-hidden="true" className={`t-label ${styles.badge}`}>
          {unreadCount}
        </span>
      )}
    </Link>
  );
}

/** The SMILE logo; the compact mark when the sidebar is collapsed. */
function Logo({ collapsed }) {
  return collapsed ? (
    <img src={logoCompactUrl} alt="SMILE" width={32} height={32} />
  ) : (
    <img src={logoUrl} alt="SMILE" width={132} height={45.08} className={styles.logo} />
  );
}

/** Round badge with the first letter of the name in front of "Profil & Einstellungen" (Figma). */
function Initial({ name }) {
  return (
    <span aria-hidden="true" className={`t-label ${styles.initial}`}>
      {name?.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

function ProfileText({ name, subtitle }) {
  return (
    <>
      <span className={`${styles.profileText} ${styles.text}`}>
        <span className="t-label c-ink">{name}</span>
        <span className="t-small c-muted">{subtitle}</span>
      </span>
      <span className={`${styles.profileArrow} ${styles.text}`} aria-hidden="true">
        →
      </span>
    </>
  );
}
