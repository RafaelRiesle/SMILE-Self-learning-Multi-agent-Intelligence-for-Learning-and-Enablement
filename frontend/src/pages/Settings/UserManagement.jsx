import { useEffect, useId, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { getServices, listAdminUsers, updateAdminUser } from '@/services/smileApi';
import Icon from '@/components/ui/Icon';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import styles from './UserManagement.module.css';

/** Whether the name or the email of `user` contains the search text, ignoring case; empty text matches everyone. */
const matches = (user, query) => {
  const text = query.trim().toLowerCase();
  return user.name.toLowerCase().includes(text) || user.email.toLowerCase().includes(text);
};

/**
 * Figma "Personen" (AGALL-156): a searchable table with one grant switch per work data source and the admin role.
 * `onOwnAccessChange` runs when the own access may have changed: after a change to the own row, or on a 403
 * because another admin removed the own admin role meanwhile.
 */
export default function UserManagement({ onOwnAccessChange }) {
  const { id: myId } = useSmile();
  const searchId = useId();
  const [query, setQuery] = useState('');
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

  const rows = users?.filter((user) => matches(user, query)) ?? [];

  return (
    <>
      <div className={styles.search}>
        <label htmlFor={searchId} className="t-label c-ink">
          Personen suchen
        </label>
        <div className={styles.searchBox}>
          <Icon name="search" size={18} className={styles.searchIcon} />
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name oder E-Mail"
            className={styles.searchInput}
          />
        </div>
      </div>

      {users === null && !error && (
        <p className="t-small c-muted" role="status">
          Nutzer:innen werden geladen …
        </p>
      )}

      {users && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="visually-hidden">Personen und freigeschaltete Arbeitsdaten</caption>
            <thead>
              <tr>
                <th scope="col" className="t-mono c-muted">
                  Name
                </th>
                <th scope="col" className="t-mono c-muted">
                  E-Mail
                </th>
                {workDataServices.map((service) => (
                  <th key={service.id} scope="col" className={`t-mono c-muted ${styles.switchCol}`}>
                    {service.label}
                  </th>
                ))}
                <th scope="col" className={`t-mono c-muted ${styles.switchCol} ${styles.adminCol}`}>
                  Admin
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={workDataServices.length + 3} className="t-small c-muted">
                    Keine Person gefunden.
                  </td>
                </tr>
              )}
              {rows.map((user) => {
                const busy = pending.has(user.id);
                return (
                  <tr key={user.id}>
                    <th scope="row" className={`t-label c-ink ${styles.name}`}>
                      {user.name}
                    </th>
                    <td className={`t-small c-muted ${styles.email}`}>{user.email}</td>
                    {workDataServices.map((service) => (
                      <td key={service.id} className={styles.switchCol}>
                        <ToggleSwitch
                          checked={user.grantedServices.includes(service.id)}
                          onChange={() => toggleGrant(user, service.id)}
                          label={`${service.label} für ${user.name} freigeben`}
                          disabled={busy}
                        />
                      </td>
                    ))}
                    <td className={`${styles.switchCol} ${styles.adminCol}`}>
                      <ToggleSwitch
                        checked={user.isAdmin}
                        onChange={() => update(user, { isAdmin: !user.isAdmin })}
                        label={`Admin-Rolle für ${user.name}`}
                        disabled={busy}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
