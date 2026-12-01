import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { chatWithScenario } from '@/routes';
import { CHAT_SCENARIOS } from '@/data/chatScenarios';
import { DETAIL_LEVELS, RHYTHMS, getDetailLabel, getRhythmLabel } from '@/data/notificationOptions';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import ArrowLink from '@/components/ui/ArrowLink';
import SmileMessage from '@/components/smile/SmileMessage';
import DataSourcesDialog from '@/components/dialogs/DataSourcesDialog';
import NotificationPermissionDialog from '@/components/dialogs/NotificationPermissionDialog';
import styles from './NotificationsPage.module.css';

const EXAMPLE = CHAT_SCENARIOS.termin;

/** Figma: „Benachrichtigungen" */
export default function NotificationsPage() {
  const { notifications, updateNotifications } = useSmile();
  const [permissionOpen, setPermissionOpen] = useState(false);
  const [dataSourcesOpen, setDataSourcesOpen] = useState(false);

  return (
    <>
      <PageHeader title="Benachrichtigungen" />

      <div className={styles.content}>
        <div className={styles.intro}>
          <h2 className="t-title c-ink">Wie aktiv soll SMILE sein?</h2>
          <p className="t-body c-muted">
            Du steuerst, wann und wie ausführlich SMILE dir neue Möglichkeiten zeigt.
          </p>
        </div>

        {/* Erlaubnis */}
        <section className={styles.permission} aria-labelledby="erlaubnis">
          <div className={styles.permissionText}>
            <h3 id="erlaubnis" className="t-heading c-ink">
              Benachrichtigungen erlauben
            </h3>
            <p className="t-small c-muted">
              Hinweise zu neuen Terminen und relevanten E-Mails. Kontozugriffe benötigen eine eigene
              Freigabe.
            </p>
          </div>
          <div className={styles.permissionAction}>
            <p className="t-small c-muted">{notifications.allowed ? 'Erlaubt (Demo)' : 'Nicht erlaubt'}</p>
            {notifications.allowed ? (
              <Button variant="secondary" className={styles.permissionButton} onClick={() => updateNotifications({ allowed: false })}>
                Erlaubnis zurücknehmen
              </Button>
            ) : (
              <Button className={styles.permissionButton} onClick={() => setPermissionOpen(true)}>
                Benachrichtigungen erlauben
              </Button>
            )}
          </div>
        </section>

        {/* Häufigkeit */}
        <section className={styles.block} aria-labelledby="haeufigkeit">
          <h3 id="haeufigkeit" className="t-heading c-ink">
            Wie oft möchtest du einen Hinweis?
          </h3>
          <p className="t-small c-muted">
            Lege den Rhythmus vorab fest. Aktiv wird er erst mit deiner Erlaubnis.
          </p>
          <div className={styles.rhythms} role="radiogroup" aria-labelledby="haeufigkeit">
            {RHYTHMS.map((rhythm) => {
              const selected = notifications.rhythm === rhythm.id;
              return (
                <button
                  key={rhythm.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`${styles.rhythm} ${selected ? styles.selected : ''}`}
                  onClick={() => updateNotifications({ rhythm: rhythm.id })}
                >
                  <span className="t-label c-ink">{rhythm.label}</span>
                  <span className="t-small c-muted">{rhythm.description}</span>
                  {selected && <span className="t-small c-akzent">✓ Ausgewählt</span>}
                </button>
              );
            })}
          </div>
        </section>

        {/* Detailgrad */}
        <section className={styles.block} aria-labelledby="detailgrad">
          <h3 id="detailgrad" className="t-heading c-ink">
            Wie viel Detail soll ein Hinweis enthalten?
          </h3>
          <div className={styles.details} role="radiogroup" aria-labelledby="detailgrad">
            {DETAIL_LEVELS.map((level) => {
              const selected = notifications.detail === level.id;
              return (
                <button
                  key={level.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`${styles.detail} ${styles[`detail_${level.id}`]} ${selected ? styles.selected : ''}`}
                  onClick={() => updateNotifications({ detail: level.id })}
                >
                  {level.label}
                  {selected && <span aria-hidden="true">✓</span>}
                </button>
              );
            })}
          </div>
          <p className="t-small c-muted">
            Kurz: Anlass, Modell und Tipp. Mit Begründung: zusätzlich, warum der Vorschlag passt.
          </p>
        </section>

        {/* Beispiel */}
        <section className={styles.block} aria-labelledby="beispiel">
          <h3 id="beispiel" className="t-heading c-ink">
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

        {/* Hinweise */}
        <div className={styles.footerRow}>
          <div className={styles.footerText}>
            <p className="t-small c-muted">SMILE schlägt nur vor: keine E-Mails senden, keine Termine ändern.</p>
            <p className="t-small c-muted">
              Prototyp: keine echte Systemfreigabe und keine Benachrichtigungszustellung.
            </p>
          </div>
          <Button variant="secondary" className={styles.readRights} onClick={() => setDataSourcesOpen(true)}>
            Leserechte ansehen
          </Button>
        </div>
      </div>

      <NotificationPermissionDialog
        open={permissionOpen}
        rhythmLabel={getRhythmLabel(notifications.rhythm)}
        detailLabel={getDetailLabel(notifications.detail)}
        onAllow={() => {
          updateNotifications({ allowed: true });
          setPermissionOpen(false);
        }}
        onClose={() => setPermissionOpen(false)}
      />
      <DataSourcesDialog open={dataSourcesOpen} onClose={() => setDataSourcesOpen(false)} />
    </>
  );
}
