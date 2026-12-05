import { useEffect, useId, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { CONNECTED_SERVICES, WORK_DATA_SERVICES } from '@/data/connectedServices';
import { getServices } from '@/services/smileApi';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import styles from './ProfilePage.module.css';

const isWorkData = (id) => WORK_DATA_SERVICES.some((service) => service.id === id);

/**
 * Figma: „Verbundene Services".
 * Each switch stands for one MCP server in the backend. Work data sources stay locked until the service list
 * confirms an admin granted them.
 * `reloadKey` reloads the service list when it changes (e.g. after an admin changed the own grants).
 */
export default function ConnectedServices({ reloadKey = 0 }) {
  const { services, toggleService, reloadMe } = useSmile();
  const hintId = useId();
  const [serviceInfo, setServiceInfo] = useState(null); // null = unknown / no backend
  const [ownReload, setOwnReload] = useState(0);
  const [error, setError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false); // a toggle is in flight; each PATCH sends the whole list

  // Own grants changed elsewhere (e.g. the user management): an earlier toggle error no longer applies.
  useEffect(() => {
    setError('');
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    getServices()
      .then((list) => {
        if (cancelled || !list) return;
        setServiceInfo(Object.fromEntries(list.map((s) => [s.id, s])));
        setLoadFailed(false);
      })
      .catch(() => {
        // Grants unknown: drop stale grants so work data stays locked; public sources stay usable.
        if (cancelled) return;
        setServiceInfo(null);
        setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, ownReload]);

  const handleToggle = async (id) => {
    setError('');
    setPending(true);
    try {
      await toggleService(id);
    } catch (err) {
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

  return (
    <section className={styles.services} aria-labelledby="verbundene-services">
      <div className={styles.servicesHeading}>
        <h3 id="verbundene-services" className="t-heading c-ink">
          Verbundene Services
        </h3>
        <p className="t-small c-muted">SMILE nutzt eingeschaltete Dienste nur lesend als Kontext.</p>
      </div>

      <ul className={styles.serviceList}>
        {CONNECTED_SERVICES.map((service) => {
          const info = serviceInfo?.[service.id];
          const notGranted = info?.granted === false;
          // Unknown grant (still loading, failed or not listed): lock work data without claiming it is not granted.
          const locked = notGranted || (!info && isWorkData(service.id));
          const hint = notGranted
            ? 'Von einem Admin freizuschalten'
            : info?.available === false
              ? 'Im Backend nicht eingerichtet'
              : null;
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

      {loadFailed && (
        <p className={`t-small c-danger ${styles.servicesError}`} role="alert">
          Freigaben konnten nicht geladen werden. Arbeitsdaten bleiben gesperrt.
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
