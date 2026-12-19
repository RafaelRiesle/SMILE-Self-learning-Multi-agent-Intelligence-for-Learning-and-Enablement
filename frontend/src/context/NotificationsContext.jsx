import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  const { id: userId } = useSmile();
  const seenKey = userId ? `${SEEN_KEY_PREFIX}${userId}` : null;
  const [data, setData] = useState({ unreadCount: 0, notifications: [] });
  const [briefings, setBriefings] = useState([]);
  // Opening the bell writes the marker for this account; reading it again picks up a change of account.
  const [seen, setSeen] = useState({ key: seenKey, at: readSeenAt(seenKey) });
  const seenAt = seen.key === seenKey ? seen.at : readSeenAt(seenKey);
  const [open, setOpen] = useState(false);

  /** Take a fresh answer of GET /api/notifications and open the panel once for a new unread update. */
  const apply = useCallback((next) => {
    setData(next);
    const newest = next.notifications[0];
    if (shouldOpenByItself(newest)) {
      sessionStorage.setItem(SHOWN_KEY, newest.id);
      setOpen(true);
    }
  }, []);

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
    getNotifications()
      .then(apply)
      .catch(() => {});
    loadBriefings();
  }, [apply, loadBriefings]);

  useEffect(() => {
    getNotifications()
      .then(apply)
      .catch(() => {});
    loadBriefings();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [apply, load, loadBriefings]);

  const newBriefings = briefings.filter((b) => !seenAt || timeOf(b.createdAt) > timeOf(seenAt)).length;

  /** Remember the newest hint as seen, so the bell stops counting the current ones. */
  const markBriefingsSeen = useCallback(() => {
    if (!seenKey || briefings.length === 0) return;
    const newest = briefings.reduce((a, b) => (timeOf(b.createdAt) > timeOf(a.createdAt) ? b : a)).createdAt;
    localStorage.setItem(seenKey, newest);
    setSeen({ key: seenKey, at: newest });
  }, [briefings, seenKey]);

  const latest = data.notifications[0] ?? null;

  /** Show the update as read at once, then tell the backend; on failure reload the real state. */
  const markRead = useCallback(
    async (notification) => {
      if (!notification || notification.read) return;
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
      open,
      /** Bell: open the panel; its hints count as seen from now on. */
      openPanel: () => {
        setOpen(true);
        markBriefingsSeen();
      },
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
        setOpen(false);
        navigate(ROUTES.chat, { state: { chatContext: briefingContext(briefing) } });
      },
    }),
    [data.unreadCount, newBriefings, latest, briefings, open, markBriefingsSeen, markRead, navigate],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
