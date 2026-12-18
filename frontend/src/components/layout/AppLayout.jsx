import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { NotificationsProvider } from '@/context/NotificationsContext';
import WeeklyUpdate from '@/components/notifications/WeeklyUpdate';
import Sidebar from './Sidebar';
import styles from './AppLayout.module.css';

/**
 * Grundlayout aller eingeloggten Seiten: Seitenleiste + Arbeitsbereich.
 * variant="onboarding" zeigt die reduzierte Seitenleiste während der Einrichtung, ohne Benachrichtigungen.
 */
export default function AppLayout({ variant = 'default' }) {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();

  // Bei jedem Seitenwechsel wieder oben beginnen
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const shell = (
    <div className={styles.shell}>
      <Sidebar
        variant={variant}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
      />
      <main className={styles.workspace}>
        <Outlet />
      </main>
      {variant !== 'onboarding' && <WeeklyUpdate />}
    </div>
  );

  // Notifications only after onboarding (AGALL-143); the onboarding sidebar has no bell.
  return variant === 'onboarding' ? shell : <NotificationsProvider>{shell}</NotificationsProvider>;
}
