import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/routes';
import { weeklyUpdateContext } from '@/data/notificationTexts';
import { BELL_BRIEFING_LIMIT, briefingContext } from '@/data/briefingTexts';
import { getBriefings, getNotifications, markNotificationRead } from '@/services/smileApi';
import { useSmile } from './SmileContext';
import { NotificationsContext } from './notificationsContext';

// Remembers which update already opened by itself in this browser tab; not login-related, so sessionStorage is fine.
const SHOWN_KEY = 'smile.notificationShown';

// Newest briefing the person saw in the bell, per account and browser (AGALL-149); a timestamp, not login-related.
const SEEN_KEY_PREFIX = 'smile.briefingsSeenAt.';

/** Return the time of a briefing as a number, so ISO strings with any offset compare correctly. */
const timeOf = (iso) => Date.parse(iso) || 0;

/** Return the newest hint the person saw in the bell, as stored for `seenKey`; null if none or no account yet. */
const readSeenAt = (seenKey) => (seenKey ? localStorage.getItem(seenKey) : null);

/** Remember for this tab that the person has seen `notification`, so the panel does not open by itself for it. */
function markShown(notification) {
  if (notification && !notification.read) sessionStorage.setItem(SHOWN_KEY, notification.id);
}

/** Return whether `notification` should open by itself: unread and not shown in this tab yet. */
function shouldOpenByItself(notification) {
  if (!notification || notification.read) return false;
  return sessionStorage.getItem(SHOWN_KEY) !== notification.id;
}

/**
 * Notifications of the logged-in person (AGALL-143): count for the bell, the newest weekly update and the panel.
 * Also the newest hints on mails and appointments (AGALL-149); hints newer than the last opening of the bell count.
 * Loads on start and whenever the window gets focus again; no polling.
 */
export function NotificationsProvider({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { id: userId } = useSmile();
  const seenKey = userId ? `${SEEN_KEY_PREFIX}${userId}` : null;
  const [data, setData] = useState({ unreadCount: 0, notifications: [] });
  const [briefings, setBriefings] = useState([]);
  const [open, setOpen] = useState(false);

  // Number of the newest request or local change; an older answer of GET /api/notifications is dropped, so it cannot
  // undo „read“ that the person set while it was on its way (e.g. the focus reload right after the first load).
  const version = useRef(0);

  // The backend returns hints only from granted sources (ADR 0003), newest first.
  const loadBriefings = useCallback(
    () =>
      getBriefings()
        .then((list) => setBriefings((list ?? []).slice(0, BELL_BRIEFING_LIMIT)))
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

  // Whatever the open panel shows counts as seen: opened by the bell or by itself for a new weekly update, and hints
  // that arrive while it is open. Only the marker in localStorage changes; the count below reads it on each render.
  useEffect(() => {
    if (!open || !seenKey || briefings.length === 0) return;
    const newest = briefings.reduce((a, b) => (timeOf(b.createdAt) > timeOf(a.createdAt) ? b : a)).createdAt;
    if (timeOf(newest) > timeOf(readSeenAt(seenKey))) localStorage.setItem(seenKey, newest);
  }, [open, briefings, seenKey]);

  const seenAt = readSeenAt(seenKey);
  // While the panel is open its hints are seen; after closing, the stored marker decides.
  const isNewBriefing = useCallback(
    (briefing) => !open && (!seenAt || timeOf(briefing.createdAt) > timeOf(seenAt)),
    [open, seenAt],
  );
  const newBriefings = briefings.filter(isNewBriefing).length;

  const latest = data.notifications[0] ?? null;

  // Open the panel once for a new unread update, but not on Home: the weekly update card and the impulses already
  // show it there (AGALL-154). Leaving Home opens it then, as the marker is only set when it really opens.
  useEffect(() => {
    if (pathname === ROUTES.home || !shouldOpenByItself(latest)) return;
    markShown(latest);
    setOpen(true); // eslint-disable-line react/set-state-in-effect -- opens once per tab, kept in sessionStorage
  }, [pathname, latest]);

  // A panel the person opened with the bell counts as shown, so it does not open by itself again on the next page.
  useEffect(() => {
    if (open) markShown(latest);
  }, [open, latest]);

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

  const value = useMemo(
    () => ({
      unreadCount: data.unreadCount + newBriefings,
      latest,
      briefings,
      /** Return whether a hint is newer than the last look into the bell (AGALL-153: dot and count on Home). */
      isNewBriefing,
      open,
      /** Bell: open the panel; its hints count as seen from now on. */
      openPanel: () => setOpen(true),
      /** „Später“: close, the update stays unread. */
      later: () => setOpen(false),
      /** Close button or Escape: close and mark read. */
      dismiss: () => {
        setOpen(false);
        markRead(latest);
      },
      /** „Ansehen“: mark read and start a new chat with the update as context. */
      view: () => {
        setOpen(false);
        markRead(latest);
        navigate(ROUTES.chat, { state: { chatContext: weeklyUpdateContext(latest) } });
      },
      /** Click on a hint: close and start a new chat with the hint as context. */
      viewBriefing: (briefing) => {
        markShown(latest); // the chat with this hint must not open under the weekly update panel
        setOpen(false);
        navigate(ROUTES.chat, { state: { chatContext: briefingContext(briefing) } });
      },
    }),
    [data.unreadCount, newBriefings, latest, briefings, isNewBriefing, open, markRead, navigate],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
