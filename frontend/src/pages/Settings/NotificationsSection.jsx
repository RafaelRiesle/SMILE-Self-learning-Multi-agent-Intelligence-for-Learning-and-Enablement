import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { chatWithScenario } from '@/routes';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import { DETAIL_LEVELS, RHYTHMS, getDetailLabel, getRhythmLabel } from '@/data/notificationOptions';
import { UPDATE_DAYS } from '@/data/profileOptions';
import { SETTINGS_ITEMS } from '@/data/settingsItems';
import Button from '@/components/ui/Button';
import ArrowLink from '@/components/ui/ArrowLink';
import ComingSoon from '@/components/ui/ComingSoon';
import SmileMessage from '@/components/smile/SmileMessage';
import DataSourcesDialog from '@/components/dialogs/DataSourcesDialog';
import NotificationPermissionDialog from '@/components/dialogs/NotificationPermissionDialog';
import OptionGroup from './OptionGroup';
import SettingItem from './SettingItem';
import { useSettingsPage } from './settingsPageContext';
import styles from './NotificationsSection.module.css';

const EXAMPLE = CHAT_SCENARIOS.termin;

/** Planned settings shown greyed out with "Bald verfügbar" (AGALL-135); no values until the backend has them. */
const PLANNED_SETTINGS = ['Fokuszeiten', 'Meldungen pro Tag', 'Uhrzeit für das Wochen-Update'];

/** Section "Impulse & Benachrichtigungen": permission, rhythm, detail and the day of the weekly update. */
export default function NotificationsSection() {
  const { notifications, updateNotifications, profile, updateProfile } = useSmile();
  const { save } = useSettingsPage();
  const [permissionOpen, setPermissionOpen] = useState(false);
  const [dataSourcesOpen, setDataSourcesOpen] = useState(false);

  const saveNotifications = (changes) => save(() => updateNotifications(changes));
  const allowed = SETTINGS_ITEMS.notificationsAllowed;
  const rhythm = SETTINGS_ITEMS.rhythm;

  return (
    <>
      <SettingItem itemId="notificationsAllowed">
        <section className={styles.permission} aria-labelledby="erlaubnis">
          <div className={styles.permissionText}>
            <h3 id="erlaubnis" className="t-heading c-ink">
              {allowed.label}
            </h3>
            <p className="t-small c-muted">{allowed.plain} Kontozugriffe benötigen eine eigene Freigabe.</p>
          </div>
          <div className={styles.permissionAction}>
            <p className="t-small c-muted">{notifications.allowed ? 'Erlaubt (Demo)' : 'Nicht erlaubt'}</p>
            {notifications.allowed ? (
              <Button
                variant="secondary"
                className={styles.permissionButton}
                onClick={() => saveNotifications({ allowed: false })}
              >
                Erlaubnis zurücknehmen
              </Button>
            ) : (
              <Button className={styles.permissionButton} onClick={() => setPermissionOpen(true)}>
                Benachrichtigungen erlauben
              </Button>
            )}
          </div>
        </section>
      </SettingItem>

      <SettingItem itemId="rhythm">
        <section className={styles.block} aria-labelledby="haeufigkeit">
          <h3 id="haeufigkeit" className="t-label c-ink">
            {rhythm.label}
          </h3>
          <p className="t-small c-muted">{rhythm.plain}</p>
          <div className={styles.rhythms} role="radiogroup" aria-labelledby="haeufigkeit">
            {RHYTHMS.map((option) => {
              const selected = notifications.rhythm === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`${styles.rhythm} ${selected ? styles.selected : ''}`}
                  onClick={() => {
                    if (!selected) saveNotifications({ rhythm: option.id });
                  }}
                >
                  <span className="t-label c-ink">{option.label}</span>
                  <span className="t-small c-muted">{option.description}</span>
                  {selected && <span className="t-small c-akzent">✓ Ausgewählt</span>}
                </button>
              );
            })}
          </div>
        </section>
      </SettingItem>

      <SettingItem itemId="detail">
        <OptionGroup
          label={SETTINGS_ITEMS.detail.label}
          hint={SETTINGS_ITEMS.detail.plain}
          options={DETAIL_LEVELS}
          value={notifications.detail}
          onChange={(detail) => saveNotifications({ detail })}
        />
      </SettingItem>

      <SettingItem itemId="updateDay">
        <OptionGroup
          label={SETTINGS_ITEMS.updateDay.label}
          hint={SETTINGS_ITEMS.updateDay.plain}
          options={UPDATE_DAYS}
          value={profile.updateDay}
          onChange={(updateDay) => save(() => updateProfile({ updateDay }))}
        />
      </SettingItem>

      <div className={styles.planned}>
        <ComingSoon feature="notificationSchedule">
          <ul className={styles.plannedList}>
            {PLANNED_SETTINGS.map((label) => (
              <li key={label} className={styles.plannedRow}>
                <span className="t-label c-ink">{label}</span>
                <button type="button" className={`t-small c-muted ${styles.plannedButton}`} disabled>
                  Festlegen
                </button>
              </li>
            ))}
          </ul>
        </ComingSoon>
      </div>

      <section className={styles.block} aria-labelledby="beispiel">
        <h3 id="beispiel" className="t-label c-ink">
          So könnte ein Hinweis aussehen
        </h3>
        <SmileMessage
          header={<p className="t-small c-muted">SMILE · Beispiel, wird nicht gesendet</p>}
          footer={
            <ArrowLink to={chatWithScenario(EXAMPLE.id)} spread>
              Tipp im Chat ansehen
            </ArrowLink>
          }
        >
          <p className="t-bubble">
            Neuer Termin: {EXAMPLE.title}. Probiere eine {EXAMPLE.method} mit {EXAMPLE.model}.
          </p>
          {notifications.detail === 'reasoned' && <p className="t-small c-muted">{EXAMPLE.homeWhy}</p>}
        </SmileMessage>
      </section>

      <div className={styles.footerRow}>
        <div className={styles.footerText}>
          <p className="t-small c-muted">SMILE schlägt nur vor: keine E-Mails senden, keine Termine ändern.</p>
          <p className="t-small c-muted">Prototyp: keine echte Systemfreigabe und keine Benachrichtigungszustellung.</p>
        </div>
        <Button variant="secondary" className={styles.readRights} onClick={() => setDataSourcesOpen(true)}>
          Leserechte ansehen
        </Button>
      </div>

      <NotificationPermissionDialog
        open={permissionOpen}
        rhythmLabel={getRhythmLabel(notifications.rhythm)}
        detailLabel={getDetailLabel(notifications.detail)}
        onAllow={() => {
          setPermissionOpen(false);
          saveNotifications({ allowed: true });
        }}
        onClose={() => setPermissionOpen(false)}
      />
      <DataSourcesDialog open={dataSourcesOpen} onClose={() => setDataSourcesOpen(false)} />
    </>
  );
}
