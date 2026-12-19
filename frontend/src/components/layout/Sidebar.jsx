import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { useNotifications } from '@/context/notificationsContext';
import { ROUTES } from '@/routes';

import logoUrl from '@/assets/brand/smile-logo.svg';
import logoCompactUrl from '@/assets/brand/smile-logo-compact.svg';
import homeIcon from '@/assets/icons/home.svg';
import chatIcon from '@/assets/icons/chat.svg';
import bellIcon from '@/assets/icons/bell.svg';
import profileIcon from '@/assets/icons/profile.svg';

import styles from './Sidebar.module.css';

const MAIN_NAV = [
  { to: ROUTES.home, label: 'Home', icon: homeIcon, end: true },
  { to: ROUTES.chat, label: 'Chat', icon: chatIcon },
];

const Icon = ({ src }) => <img src={src} alt="" width={20} height={20} className={styles.icon} />;

/**
 * Sidebar with logo, collapse button, main navigation, notifications and "Profil & Einstellungen".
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
        {collapsed ? (
          <img src={logoCompactUrl} alt="SMILE" width={32} height={32} />
        ) : (
          <img src={logoUrl} alt="SMILE" width={132} height={45.08} className={styles.logo} />
        )}
      </div>

      <button
        type="button"
        className={styles.collapseButton}
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}
      >
        <span aria-hidden="true">{collapsed ? '→' : '←'}</span>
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
              <Icon src={item.icon} />
              <span className={styles.text}>{item.label}</span>
            </div>
          ) : (
            <NavLink key={item.to} to={item.to} end={item.end} className={navClass} title={item.label}>
              <Icon src={item.icon} />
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
            <Icon src={profileIcon} />
            <ProfileText name={name} subtitle="Einrichtung läuft" />
          </div>
        ) : (
          <Link
            to={ROUTES.settings}
            className={`${styles.profileItem} ${inSettings ? styles.activeProfile : ''}`}
            aria-current={inSettings ? 'page' : undefined}
            title="Profil & Einstellungen"
          >
            <Icon src={profileIcon} />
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
      <Icon src={bellIcon} />
      <span className={`${styles.text} ${styles.bellText}`}>Benachrichtigungen</span>
      {unreadCount > 0 && (
        <span aria-hidden="true" className={`t-label ${styles.badge}`}>
          {unreadCount}
        </span>
      )}
    </Link>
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
