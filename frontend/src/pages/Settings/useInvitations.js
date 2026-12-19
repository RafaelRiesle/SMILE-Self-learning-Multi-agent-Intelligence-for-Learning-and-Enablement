import { useCallback, useEffect, useState } from 'react';
import { listInvitations } from '@/services/smileApi';

/**
 * Load the open invitations once and share them between the invite form and the list (AGALL-111, AGALL-156).
 * `onOwnAccessChange` runs on a 403, because another admin may have removed the own admin role meanwhile.
 */
export function useInvitations(onOwnAccessChange) {
  const [invitations, setInvitations] = useState(null); // null = still loading
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    listInvitations()
      .then((list) => {
        if (!cancelled) setInvitations(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.message);
        if (err.status === 403) onOwnAccessChange?.();
      });
    return () => {
      cancelled = true;
    };
  }, [onOwnAccessChange]);

  const add = useCallback((created) => setInvitations((list) => [created, ...(list ?? [])]), []);
  const replace = useCallback(
    (updated) => setInvitations((list) => list.map((i) => (i.id === updated.id ? updated : i))),
    [],
  );
  const remove = useCallback((id) => setInvitations((list) => list.filter((i) => i.id !== id)), []);

  return { invitations, loadError, add, replace, remove, onOwnAccessChange };
}
