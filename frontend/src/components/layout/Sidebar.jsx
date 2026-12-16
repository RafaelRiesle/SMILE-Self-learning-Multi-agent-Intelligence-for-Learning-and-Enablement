import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES, settingsSection } from '@/routes';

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

const NOTIFICATIONS_SECTION = settingsSection('benachrichtigungen');

/**
 * Seitenleiste mit Logo, Einklappen, Hauptnavigation, Benachrichtigungen und „Profil & Einstellungen".
 * Beide unteren Einträge führen auf die Einstellungsseite; markiert ist der, dessen Bereich offen ist.
 * Während des Onboardings (variant="onboarding") ist sie nicht navigierbar.
 */
export default function Sidebar({ variant, collapsed, onToggleCollapsed }) {
  const { name } = useSmile();
  const { pathname } = useLocation();
  const inNotifications = pathname === NOTIFICATIONS_SECTION;
  const inSettings = pathname.startsWith(`${ROUTES.settings}/`) && !inNotifications;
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

        {!onboarding && (
          <Link
            to={NOTIFICATIONS_SECTION}
            className={`${styles.bellItem} ${inNotifications ? styles.active : ''}`}
            aria-current={inNotifications ? 'page' : undefined}
            title="Benachrichtigungen"
          >
            <Icon src={bellIcon} />
            <span className={styles.text}>Benachrichtigungen</span>
          </Link>
        )}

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
