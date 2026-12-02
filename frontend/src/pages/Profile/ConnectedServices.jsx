import { useEffect, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { CONNECTED_SERVICES } from '@/data/connectedServices';
import { getServices } from '@/services/smileApi';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import styles from './ProfilePage.module.css';

/**
 * Figma: „Verbundene Services".
 * Jeder Schalter steht für einen MCP-Server im Backend. Die eingeschalteten IDs werden
 * mit jeder Chat-Nachricht mitgeschickt (siehe ChatSession.jsx → enabledServices).
 */
export default function ConnectedServices() {
  const { services, toggleService } = useSmile();
  const [availability, setAvailability] = useState(null); // null = unbekannt / kein Backend

  useEffect(() => {
    let cancelled = false;
    getServices()
      .then((list) => {
        if (!cancelled && list) setAvailability(Object.fromEntries(list.map((s) => [s.id, s.available])));
      })
      .catch(() => {
        /* Backend nicht erreichbar – Schalter bleiben bedienbar */
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
          const unavailable = availability && availability[service.id] === false;
          return (
            <li key={service.id} className={styles.serviceRow}>
              <span className={styles.serviceLabel}>
                <span className="t-label c-ink">{service.label}</span>
                {unavailable && <span className="t-small c-muted">Im Backend nicht eingerichtet</span>}
              </span>
              <ToggleSwitch
                checked={Boolean(services[service.id])}
                onChange={() => toggleService(service.id)}
                label={`${service.label} verbinden`}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
