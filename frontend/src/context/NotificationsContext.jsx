import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/routes';
import { weeklyUpdateContext } from '@/data/notificationTexts';
import { getNotifications, markNotificationRead } from '@/services/smileApi';
import { NotificationsContext } from './notificationsContext';

// Remembers which update already opened by itself in this browser tab; not login-related, so sessionStorage is fine.
const SHOWN_KEY = 'smile.notificationShown';

/** Return whether `notification` should open by itself: unread and not shown in this tab yet. */
function shouldOpenByItself(notification) {
  if (!notification || notification.read) return false;
  return sessionStorage.getItem(SHOWN_KEY) !== notification.id;
}

/**
 * Notifications of the logged-in person (AGALL-143): count for the bell, the newest weekly update and the panel.
 * Loads on start and whenever the window gets focus again; one update per week needs no polling.
 */
export function NotificationsProvider({ children }) {
  const navigate = useNavigate();
  const [data, setData] = useState({ unreadCount: 0, notifications: [] });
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

  // The bell is not essential: on failure keep the last state and try again on the next focus.
  const load = useCallback(() => getNotifications().then(apply).catch(() => {}), [apply]);

  useEffect(() => {
    getNotifications()
      .then(apply)
      .catch(() => {});
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [apply, load]);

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
      unreadCount: data.unreadCount,
      latest,
      open,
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
    }),
    [data.unreadCount, latest, open, markRead, navigate],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
