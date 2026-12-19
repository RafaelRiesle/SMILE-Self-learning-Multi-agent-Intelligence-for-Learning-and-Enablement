import { useEffect, useId, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { getMicrosoftConnection, getServices } from '@/services/smileApi';
import { MICROSOFT_SERVICE_HINTS } from '@/data/briefingTexts';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import MicrosoftAccount from './MicrosoftAccount';
import styles from './ConnectedServices.module.css';

// Work data sources read through the Microsoft account (ADR 0006).
const MICROSOFT_SERVICES = ['outlook', 'calendar'];

/**
 * Figma: „Verbundene Services".
 * The switches come from GET /api/services (the agent's service catalog), so a new data source needs no frontend
 * change. Work data sources stay locked until the service list confirms an admin granted them.
 * `onSaveStatus(status)` reports each switch change to the page: 'saving', then 'saved' or, on an error (shown here),
 * 'idle'. Once Outlook or the calendar is granted, the Microsoft account block appears below the list, and their
 * hint shows the Microsoft connection instead of the MCP catalog's `available` (AGALL-149).
 */
export default function ConnectedServices({ onSaveStatus }) {
  const { services, toggleService, reloadMe } = useSmile();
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

  /** Return the hint under a switch: missing grant, Microsoft connection (Outlook, calendar) or missing setup. */
  const hintFor = (service, notGranted) => {
    if (notGranted) return 'Von einem Admin freizuschalten';
    if (MICROSOFT_SERVICES.includes(service.id)) {
      if (!microsoft) return null; // still loading or failed; the Microsoft block shows the error
      if (microsoft.state === 'connected') return MICROSOFT_SERVICE_HINTS[service.id];
      return microsoft.state === 'reconnect_required'
        ? MICROSOFT_SERVICE_HINTS.reconnect
        : MICROSOFT_SERVICE_HINTS.notConnected;
    }
    return service.available === false ? 'Im Backend nicht eingerichtet' : null;
  };

  return (
    <section className={styles.services} aria-labelledby="verbundene-services">
      <div className={styles.servicesHeading}>
        <h3 id="verbundene-services" className="t-heading c-ink">
          Verbundene Services
        </h3>
        <p className="t-small c-muted">SMILE nutzt eingeschaltete Dienste nur lesend als Kontext.</p>
      </div>

      {!serviceList && !loadFailed && (
        <p className="t-small c-muted" role="status">
          Dienste werden geladen …
        </p>
      )}

      {serviceList && (
        <ul className={styles.serviceList}>
          {serviceList.map((service) => {
            const notGranted = !loadFailed && !service.granted;
            // Grants unknown (reload failed): lock work data without claiming it is not granted.
            const locked = notGranted || (loadFailed && service.category === 'work_data');
            const hint = hintFor(service, notGranted);
            const serviceHintId = `${hintId}-${service.id}`;
            return (
              <li key={service.id} className={styles.serviceRow}>
                <span className={styles.serviceLabel}>
                  <span className="t-label c-ink">{service.label}</span>
                  {hint && (
                    <span id={serviceHintId} className="t-small c-muted">
                      {hint}
                    </span>
                  )}
                </span>
                <ToggleSwitch
                  checked={!notGranted && Boolean(services[service.id])}
                  onChange={() => handleToggle(service.id)}
                  label={`${service.label} verbinden`}
                  disabled={locked || pending}
                  describedBy={hint ? serviceHintId : undefined}
                />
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
