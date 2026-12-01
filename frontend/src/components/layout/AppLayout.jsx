import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import styles from './AppLayout.module.css';

/**
 * Grundlayout aller eingeloggten Seiten: Seitenleiste + Arbeitsbereich.
 * variant="onboarding" zeigt die reduzierte Seitenleiste während der Einrichtung.
 */
export default function AppLayout({ variant = 'default' }) {
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();

  // Bei jedem Seitenwechsel wieder oben beginnen
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={styles.shell}>
      <Sidebar
        variant={variant}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
      />
      <main className={styles.workspace}>
        <Outlet />
      </main>
    </div>
  );
}
