import { useEffect, useId, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { getServices, listAdminUsers, updateAdminUser } from '@/services/smileApi';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import Invitations from './Invitations';
import styles from './UserManagement.module.css';

/**
 * Admin-only section: invite new people, grant work data sources and the admin role per person.
 * `onOwnAccessChange` runs when the own access may have changed: after a change to the own row, or on a 403
 * because another admin removed the own admin role meanwhile.
 */
export default function UserManagement({ onOwnAccessChange }) {
  const { id: myId } = useSmile();
  const headingId = useId();
  const [users, setUsers] = useState(null); // null = still loading
  const [pending, setPending] = useState(() => new Set()); // user IDs with a request in flight
  const [error, setError] = useState('');

  const [workDataServices, setWorkDataServices] = useState([]); // grant switches: category work_data from the API

  // Names and categories are the same for everyone, so the admin's own service list fits every person.
  useEffect(() => {
    let cancelled = false;
    getServices()
      .then((list) => {
        if (!cancelled && list) setWorkDataServices(list.filter((service) => service.category === 'work_data'));
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    listAdminUsers()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        if (err.status === 403) onOwnAccessChange?.();
      });
    return () => {
      cancelled = true;
    };
  }, [onOwnAccessChange]);

  const update = async (user, changes) => {
    setError('');
    setPending((ids) => new Set(ids).add(user.id));
    try {
      const updated = await updateAdminUser(user.id, changes);
      setUsers((list) => list.map((u) => (u.id === user.id ? updated : u)));
      if (user.id === myId) await onOwnAccessChange?.();
    } catch (err) {
      setError(err.message);
      if (err.status === 403) await onOwnAccessChange?.();
    } finally {
      setPending((ids) => {
        const next = new Set(ids);
        next.delete(user.id);
        return next;
      });
    }
  };

  // grantedServices replaces the whole list, so send the complete new list.
  const toggleGrant = (user, serviceId) => {
    const granted = user.grantedServices.includes(serviceId);
    const grantedServices = granted
      ? user.grantedServices.filter((id) => id !== serviceId)
      : [...user.grantedServices, serviceId];
    return update(user, { grantedServices });
  };

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.heading}>
        <h3 id={headingId} className="t-heading c-ink">
          Nutzerverwaltung
        </h3>
        <p className="t-small c-muted">
          Arbeitsdaten sind standardmäßig aus. Schalte sie pro Person frei; danach muss die Person sie selbst
          einschalten.
        </p>
      </div>

      <Invitations onOwnAccessChange={onOwnAccessChange} />

      {users === null && !error && (
        <p className="t-small c-muted" role="status">
          Nutzer:innen werden geladen …
        </p>
      )}

      {users && (
        <ul className={styles.userList}>
          {users.map((user) => {
            const busy = pending.has(user.id);
            return (
              <li key={user.id} className={styles.userCard}>
                <div className={styles.person}>
                  <span className="t-label c-ink">{user.name}</span>
                  <span className="t-small c-muted">{user.email}</span>
                </div>
                <ul className={styles.switches}>
                  {workDataServices.map((service) => (
                    <li key={service.id} className={styles.switchItem}>
                      <span className="t-small c-ink">{service.label}</span>
                      <ToggleSwitch
                        checked={user.grantedServices.includes(service.id)}
                        onChange={() => toggleGrant(user, service.id)}
                        label={`${service.label} für ${user.name} freigeben`}
                        disabled={busy}
                      />
                    </li>
                  ))}
                  <li className={styles.switchItem}>
                    <span className="t-small c-ink">Admin</span>
                    <ToggleSwitch
                      checked={user.isAdmin}
                      onChange={() => update(user, { isAdmin: !user.isAdmin })}
                      label={`Admin-Rolle für ${user.name}`}
                      disabled={busy}
                    />
                  </li>
                </ul>
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
