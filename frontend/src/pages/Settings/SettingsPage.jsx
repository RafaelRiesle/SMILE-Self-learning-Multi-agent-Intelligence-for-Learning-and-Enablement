import { useCallback, useMemo, useRef, useState } from 'react';
import { Navigate, NavLink, useParams } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { settingsSection } from '@/routes';
import { SETTINGS_SECTIONS, getSettingsSection } from '@/data/settingsItems';
import PageHeader from '@/components/layout/PageHeader';
import AboutSection from './AboutSection';
import AccountSection from './AccountSection';
import ConnectedServices from './ConnectedServices';
import ContextHelp from './ContextHelp';
import NotificationsSection from './NotificationsSection';
import SaveStatus from './SaveStatus';
import SettingItem from './SettingItem';
import UserManagement from './UserManagement';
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
          <ul>
            {visibleSections.map((s) => (
              <li key={s.id}>
                <NavLink
                  to={settingsSection(s.id)}
                  className={({ isActive }) => `t-label ${styles.sectionLink} ${isActive ? styles.active : ''}`}
                >
                  {s.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {/* key: help and save status start fresh in every section */}
        <SectionView key={section.id} section={section} />
      </div>
    </>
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
  const context = useMemo(() => ({ showHelp: setHelpItem, save }), [save]);

  return (
    <SettingsPageContext.Provider value={context}>
      <div className={styles.main}>
        <div className={styles.heading}>
          <div className={styles.headingText}>
            <h2 className="t-title c-ink">{section.label}</h2>
            <p className="t-body c-muted">{section.intro}</p>
          </div>
          <SaveStatus state={saveState} />
        </div>

        <div className={styles.items}>
          {section.id === 'ueber-dich' && <AboutSection />}
          {section.id === 'benachrichtigungen' && <NotificationsSection />}
          {section.id === 'datenquellen' && (
            <SettingItem itemId="dataSources">
              <ConnectedServices onSaveStatus={setSaveStatus} />
            </SettingItem>
          )}
          {section.id === 'konto' && <AccountSection />}
          {section.id === 'verwaltung' && (
            <SettingItem itemId="userManagement">
              <UserManagement onOwnAccessChange={reloadOwnAccess} />
            </SettingItem>
          )}
        </div>
      </div>

      <ContextHelp itemId={helpItem} />
    </SettingsPageContext.Provider>
  );
}
