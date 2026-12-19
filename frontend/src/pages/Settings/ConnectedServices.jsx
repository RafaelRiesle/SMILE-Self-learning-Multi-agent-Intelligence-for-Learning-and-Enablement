import { useEffect, useId, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { getMicrosoftConnection, getServices } from '@/services/smileApi';
import { MICROSOFT_SERVICE_HINTS } from '@/data/briefingTexts';
import { sourceHelp } from '@/data/settingsItems';
import Icon from '@/components/ui/Icon';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import MicrosoftAccount from './MicrosoftAccount';
import { useSettingsPage } from './settingsPageContext';
import styles from './ConnectedServices.module.css';

// Work data sources read through the Microsoft account (ADR 0006).
const MICROSOFT_SERVICES = ['outlook', 'calendar'];
const OFF = { text: 'Aus', icon: 'eyeOff' };

const LOCK_HINT = 'Von einem Admin freizuschalten';

/**
 * Figma: „Datenquellen" (AGALL-151): one row per source with what smile reads, "Nur lesen", status and switch;
 * hovering or focusing a row shows its context help. The rows come from GET /api/services (the agent's service
 * catalog), so a new data source needs no frontend change. Work data sources stay locked until the service list
 * confirms an admin granted them. `onSaveStatus(status)` reports each switch change to the page: 'saving', then
 * 'saved' or, on an error (shown here), 'idle'. Once Outlook or the calendar is granted, the Microsoft account block
 * appears below the list, and their status shows the Microsoft connection instead of the catalog's `available`.
 */
export default function ConnectedServices({ onSaveStatus }) {
  const { services, toggleService, reloadMe } = useSmile();
  const { showHelp, helpKey } = useSettingsPage();
  const hintId = useId();
  const [serviceList, setServiceList] = useState(null); // last loaded GET /api/services answer; null = none yet
  const [ownReload, setOwnReload] = useState(0);
  const [error, setError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false); // a toggle is in flight; each PATCH sends the whole list
  const [microsoft, setMicrosoft] = useState(null); // last GET /api/microsoft answer; null = none yet
  const [microsoftFailed, setMicrosoftFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getServices()
      .then((list) => {
        if (cancelled || !list) return;
        setServiceList(list);
        setLoadFailed(false);
      })
      .catch(() => {
        // Keep the last list for names, but its grants are stale: work data stays locked, public sources usable.
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ownReload]);

  const handleToggle = async (id) => {
    setError('');
    setPending(true);
    onSaveStatus?.('saving');
    try {
      await toggleService(id);
      onSaveStatus?.('saved');
    } catch (err) {
      onSaveStatus?.('idle');
      setError(err.message);
      // 403: a grant was revoked meanwhile; reload so the switch locks.
      if (err.status === 403) {
        setOwnReload((n) => n + 1);
        reloadMe().catch(() => {});
      }
    } finally {
      setPending(false);
    }
  };

  // Outlook and the calendar read through one Microsoft account; show it once an admin granted either.
  const microsoftGranted =
    !loadFailed && (serviceList ?? []).some((s) => MICROSOFT_SERVICES.includes(s.id) && s.granted);

  useEffect(() => {
    if (!microsoftGranted) return undefined;
    let cancelled = false;
    getMicrosoftConnection()
      .then((answer) => {
        if (cancelled) return;
        setMicrosoft(answer);
        setMicrosoftFailed(false);
      })
      .catch(() => {
        if (!cancelled) setMicrosoftFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [microsoftGranted]);

  /** Return whether a row is locked, missing its grant, and switched on. */
  const rowState = (service) => {
    const notGranted = !loadFailed && !service.granted;
    // Grants unknown (reload failed): lock work data without claiming it is not granted.
    const locked = notGranted || (loadFailed && service.category === 'work_data');
    return { notGranted, locked, on: !notGranted && Boolean(services[service.id]) };
  };

  // Keep the context help of the row it shows in step with that row, e.g. after its switch was toggled.
  const shown = serviceList?.find((service) => helpKey === sourceHelp(service, rowState(service)).key);
  const shownState = shown ? rowState(shown) : null;
  const shownHelp = shown ? `${shown.id}:${shownState.locked}:${shownState.on}` : null;
  useEffect(() => {
    if (shown) showHelp(sourceHelp(shown, shownState));
  }, [shownHelp]); // eslint-disable-line react-hooks/exhaustive-deps -- shownHelp sums up shown and shownState; showHelp is a state setter

  /**
   * Return the status next to a switch as `{ text, icon, tone }`, or null while it is unknown: missing grant,
   * Microsoft connection (Outlook, calendar), missing setup, else on or off.
   */
  const statusFor = (service, notGranted, on) => {
    if (notGranted) return { text: LOCK_HINT, icon: 'lock' };
    if (loadFailed && service.category === 'work_data') return null; // grants unknown: locked without a claim
    if (MICROSOFT_SERVICES.includes(service.id)) {
      if (!microsoft) return null; // still loading or failed; the Microsoft block shows the error
      if (microsoft.state === 'reconnect_required') return { text: MICROSOFT_SERVICE_HINTS.reconnect, icon: 'eyeOff' };
      if (microsoft.state !== 'connected') return { text: MICROSOFT_SERVICE_HINTS.notConnected, icon: 'eyeOff' };
      // Hints on new mails and appointments only run for switched-on sources (backend access.usable).
      return on ? { text: MICROSOFT_SERVICE_HINTS[service.id], icon: 'checkCircle', tone: 'success' } : OFF;
    }
    if (service.available === false) return { text: 'Im Backend nicht eingerichtet', icon: 'eyeOff' };
    return on ? { text: 'Verbunden', icon: 'checkCircle', tone: 'success' } : OFF;
  };

  return (
    <section className={styles.services} aria-label="Datenquellen">
      {!serviceList && !loadFailed && (
        <p className="t-small c-muted" role="status">
          Dienste werden geladen …
        </p>
      )}

      {serviceList && (
        <ul className={styles.serviceList}>
          {serviceList.map((service) => {
            const { notGranted, locked, on } = rowState(service);
            const status = statusFor(service, notGranted, on);
            const statusId = `${hintId}-${service.id}`;
            const help = sourceHelp(service, { locked, on });
            const show = () => showHelp(help);
            return (
              <li
                key={service.id}
                className={`${styles.serviceRow} ${helpKey === help.key ? styles.active : ''}`}
                onMouseEnter={show}
                onFocus={show}
              >
                <span className={styles.serviceLabel}>
                  <span className="t-label c-ink">{service.label}</span>
                  {service.reads && <span className="t-small c-muted">Liest: {service.reads}</span>}
                </span>
                <span className={styles.serviceControls}>
                  <span className={`t-mono c-muted ${styles.readOnly}`}>Nur lesen</span>
                  {status && (
                    <span
                      id={statusId}
                      className={`t-small ${styles.status} ${status.tone === 'success' ? styles.success : 'c-muted'}`}
                    >
                      <Icon name={status.icon} size={18} />
                      {status.text}
                    </span>
                  )}
                  <ToggleSwitch
                    checked={on}
                    onChange={() => handleToggle(service.id)}
                    label={`${service.label} verbinden`}
                    disabled={locked || pending}
                    describedBy={status ? statusId : undefined}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {microsoftGranted && (
        <MicrosoftAccount connection={microsoft} loadFailed={microsoftFailed} onChange={setMicrosoft} />
      )}

      {loadFailed && (
        <p className={`t-small c-danger ${styles.servicesError}`} role="alert">
          {serviceList
            ? 'Freigaben konnten nicht geladen werden. Arbeitsdaten bleiben gesperrt.'
            : 'Dienste konnten nicht geladen werden. Versuch es später noch einmal.'}
        </p>
      )}

      {error && (
        <p className={`t-small c-danger ${styles.servicesError}`} role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
