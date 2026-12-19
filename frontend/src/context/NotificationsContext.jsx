import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/routes';
import { weeklyUpdateContext } from '@/data/notificationTexts';
import { briefingContext } from '@/data/briefingTexts';
import useHiddenImpulses from './useHiddenImpulses';
import { getBriefings, getNotifications, markNotificationRead } from '@/services/smileApi';
import { useSmile } from './SmileContext';
import { NotificationsContext } from './notificationsContext';

// Newest hint the person saw on Home, per account and browser (AGALL-149, AGALL-155); a timestamp, not login-related.
const SEEN_KEY_PREFIX = 'smile.briefingsSeenAt.';

/** Return the time of a briefing as a number, so ISO strings with any offset compare correctly. */
const timeOf = (iso) => Date.parse(iso) || 0;

/** Return the newest hint the person saw on Home, as stored for `seenKey`; null if none or no account yet. */
const readSeenAt = (seenKey) => (seenKey ? localStorage.getItem(seenKey) : null);

/**
 * Notifications of the logged-in person (AGALL-143): count for the bell, the newest weekly update and the hints on
 * mails and appointments (AGALL-149). The bell leads to Home, and Home counts as seen (AGALL-155): while it is
 * shown, the newest update is marked read and the hints count as seen. Loads on start and on focus; no polling.
 */
export function NotificationsProvider({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { id: userId } = useSmile();
  const seenKey = userId ? `${SEEN_KEY_PREFIX}${userId}` : null;
  const { isHidden, hide, show } = useHiddenImpulses(userId);
  const [data, setData] = useState({ unreadCount: 0, notifications: [] });
  const [briefings, setBriefings] = useState([]);
  const onHome = pathname === ROUTES.home;

  // The seen marker as it was when the person arrived on Home: the "neu" dots compare against it, so they stay until
  // the next visit although Home moves the stored marker forward at once.
  const [arrival, setArrival] = useState({ onHome: false, seenKey: null, seenAt: null });
  if (arrival.onHome !== onHome || arrival.seenKey !== seenKey) {
    setArrival({ onHome, seenKey, seenAt: readSeenAt(seenKey) });
  }

  // Number of the newest request or local change; an older answer of GET /api/notifications is dropped, so it cannot
  // undo „read“ that the person set while it was on its way (e.g. the focus reload right after the first load).
  const version = useRef(0);

  // The backend returns hints only from granted sources (ADR 0003), newest first.
  const loadBriefings = useCallback(
    () =>
      getBriefings()
        .then((list) => setBriefings(list ?? []))
        .catch(() => {}),
    [],
  );

  // The bell is not essential: on failure keep the last state and try again on the next focus.
  const load = useCallback(() => {
    const request = ++version.current;
    getNotifications()
      .then((next) => {
        if (request === version.current) setData(next);
      })
      .catch(() => {});
    loadBriefings();
  }, [loadBriefings]);

  useEffect(() => {
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const latest = data.notifications[0] ?? null;

  /** Show the update as read at once, then tell the backend; on failure reload the real state. */
  const markRead = useCallback(
    async (notification) => {
      if (!notification || notification.read) return;
      version.current += 1; // answers already on their way still say „unread“
      setData((d) => ({
        unreadCount: Math.max(0, d.unreadCount - 1),
        notifications: d.notifications.map((n) => (n.id === notification.id ? { ...n, read: true } : n)),
      }));
      try {
        await markNotificationRead(notification.id);
      } catch {
        load();
      }
    },
    [load],
  );

  // Home shows the weekly update and every hint, so being there counts as seen: also for what arrives meanwhile.
  useEffect(() => {
    if (!onHome) return;
    markRead(latest); // eslint-disable-line react/set-state-in-effect -- syncs „read“ to the backend
    if (!seenKey || briefings.length === 0) return;
    const newest = briefings.reduce((a, b) => (timeOf(b.createdAt) > timeOf(a.createdAt) ? b : a)).createdAt;
    if (timeOf(newest) > timeOf(readSeenAt(seenKey))) localStorage.setItem(seenKey, newest);
  }, [onHome, latest, briefings, seenKey, markRead]);

  const newSince = onHome ? arrival.seenAt : readSeenAt(seenKey);
  const isNewBriefing = useCallback(
    (briefing) => !newSince || timeOf(briefing.createdAt) > timeOf(newSince),
    [newSince],
  );
  // On Home everything is seen; elsewhere count new hints the person did not hide.
  const newBriefings = onHome ? 0 : briefings.filter((b) => !isHidden(b) && isNewBriefing(b)).length;

  const value = useMemo(
    () => ({
      unreadCount: data.unreadCount + newBriefings,
      latest,
      /** Return whether a hint is newer than the person's last visit of Home (dot and count on Home). */
      isNewBriefing,
      /** Hints hidden with ✕ on Home (AGALL-153); shared here so the bell does not count them either. */
      isHidden,
      hide,
      show,
      /** „Im Chat besprechen“ on Home: mark read and start a new chat with the update as context. */
      view: () => {
        markRead(latest);
        navigate(ROUTES.chat, { state: { chatContext: weeklyUpdateContext(latest) } });
      },
      /** Impulse card: start a new chat with the hint as context. */
      viewBriefing: (briefing) => navigate(ROUTES.chat, { state: { chatContext: briefingContext(briefing) } }),
    }),
    [data.unreadCount, newBriefings, latest, isNewBriefing, isHidden, hide, show, markRead, navigate],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
