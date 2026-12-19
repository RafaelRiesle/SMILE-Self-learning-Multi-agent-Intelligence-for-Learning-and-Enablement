import { useCallback, useState } from 'react';

// Hints the person hid on Home, per account and browser (AGALL-153); ids only, not login-related.
const KEY_PREFIX = 'smile.impulsesHidden.';
// Keeps the list short; old ids belong to hints the backend no longer returns anyway.
const MAX_IDS = 200;

/** Return the hidden hint ids stored for `key`; an empty list if none, unreadable or no account yet. */
function readIds(key) {
  if (!key) return [];
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Remember which hints the person hid on Home (in this browser); returns `{ isHidden, hide, show }`. */
export default function useHiddenImpulses(userId) {
  const key = userId ? `${KEY_PREFIX}${userId}` : null;
  const [ids, setIds] = useState(() => readIds(key));
  const [idsKey, setIdsKey] = useState(key);
  if (idsKey !== key) {
    // The account became known after the first render: load its list.
    setIdsKey(key);
    setIds(readIds(key));
  }

  const store = useCallback(
    (next) => {
      setIds(next);
      if (key) localStorage.setItem(key, JSON.stringify(next.slice(-MAX_IDS)));
    },
    [key],
  );

  const isHidden = useCallback((briefing) => ids.includes(briefing.id), [ids]);
  const hide = useCallback((briefing) => store([...ids.filter((id) => id !== briefing.id), briefing.id]), [ids, store]);
  const show = useCallback((briefing) => store(ids.filter((id) => id !== briefing.id)), [ids, store]);
  return { isHidden, hide, show };
}
