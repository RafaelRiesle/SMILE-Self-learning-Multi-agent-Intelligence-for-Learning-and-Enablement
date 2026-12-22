import { useCallback, useMemo, useRef, useState } from 'react';
import { Navigate, NavLink, useParams } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { settingsSection } from '@/routes';
import { SETTINGS_SECTIONS, getSettingsSection } from '@/data/settingsItems';
import PageHeader from '@/components/layout/PageHeader';
import Icon from '@/components/ui/Icon';
import AboutSection from './AboutSection';
import AdminSection from './AdminSection';
import AccountSection from './AccountSection';
import ConnectedServices from './ConnectedServices';
import ContextHelp from './ContextHelp';
import NotificationsSection from './NotificationsSection';
import SaveStatus from './SaveStatus';
import { SettingsPageContext } from './settingsPageContext';
import styles from './SettingsPage.module.css';

const DEFAULT_SECTION = 'ueber-dich';

/**
 * Figma: „Profil & Einstellungen" (AGALL-136). The section comes from the URL (/einstellungen/<section>), so links
 * jump straight to it. Unknown sections, and the admin section for people without the admin role, open "Über dich".
 */
export default function SettingsPage() {
  const { sectionId } = useParams();
  const { isAdmin } = useSmile();
  const section = getSettingsSection(sectionId);
  const visibleSections = SETTINGS_SECTIONS.filter((s) => !s.adminOnly || isAdmin);

  if (!section || !visibleSections.includes(section)) {
    return <Navigate to={settingsSection(DEFAULT_SECTION)} replace />;
  }

  return (
    <>
      <PageHeader title="Profil & Einstellungen" />
      <div className={styles.content}>
        <nav className={styles.sectionNav} aria-label="Einstellungsbereiche">
          <SectionLinks sections={visibleSections.filter((s) => !s.adminOnly)} />
          {isAdmin && (
            <>
              <p className={`t-mono ${styles.adminGroup}`}>
                <Icon name="shieldCheck" size={14} />
                Nur für Admins
              </p>
              <SectionLinks sections={visibleSections.filter((s) => s.adminOnly)} />
            </>
          )}
        </nav>
        {/* key: help and save status start fresh in every section */}
        <SectionView key={section.id} section={section} />
      </div>
    </>
  );
}

/** Links to settings sections with their icon; the admin ones sit in their own group below "Nur für Admins" (Figma). */
function SectionLinks({ sections }) {
  return (
    <ul>
      {sections.map((s) => (
        <li key={s.id}>
          <NavLink
            to={settingsSection(s.id)}
            className={({ isActive }) => `t-label ${styles.sectionLink} ${isActive ? styles.active : ''}`}
          >
            <Icon name={s.icon} size={18} />
            {s.label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/** One section: heading with save status, its settings and the context help. */
function SectionView({ section }) {
  const { reloadMe } = useSmile();
  const [helpItem, setHelpItem] = useState(section.items[0]);
  const [saveState, setSaveState] = useState({ status: 'idle', message: '' });
  const lastSave = useRef(0);

  const save = useCallback(async (run) => {
    const saveId = ++lastSave.current;
    setSaveState({ status: 'saving', message: '' });
    try {
      await run();
      if (saveId === lastSave.current) setSaveState({ status: 'saved', message: '' });
      return true;
    } catch (err) {
      if (saveId === lastSave.current) setSaveState({ status: 'error', message: err.message });
      return false;
    }
  }, []);

  const setSaveStatus = useCallback((status) => setSaveState({ status, message: '' }), []);
  const reloadOwnAccess = useCallback(() => reloadMe().catch(() => {}), [reloadMe]);
  const helpKey = typeof helpItem === 'string' ? helpItem : helpItem?.key;
  const context = useMemo(() => ({ showHelp: setHelpItem, helpKey, save }), [helpKey, save]);

  return (
    <SettingsPageContext.Provider value={context}>
      <div className={styles.main}>
        <div className={styles.heading}>
          <div className={styles.headingText}>
            {section.adminOnly && (
              <p className={`t-mono ${styles.adminBadge}`}>
                <Icon name="shieldCheck" size={14} />
                Admin-Ansicht
              </p>
            )}
            <h2 className="t-title c-ink">{section.label}</h2>
            <p className="t-body c-muted">{section.intro}</p>
          </div>
          <SaveStatus state={saveState} />
        </div>

        <div className={styles.items}>
          {section.id === 'ueber-dich' && <AboutSection />}
          {section.id === 'benachrichtigungen' && <NotificationsSection />}
          {section.id === 'datenquellen' && <ConnectedServices onSaveStatus={setSaveStatus} />}
          {section.id === 'konto' && <AccountSection />}
          {section.id === 'verwaltung' && <AdminSection onOwnAccessChange={reloadOwnAccess} />}
        </div>
      </div>

      <ContextHelp item={helpItem} />
    </SettingsPageContext.Provider>
  );
}
