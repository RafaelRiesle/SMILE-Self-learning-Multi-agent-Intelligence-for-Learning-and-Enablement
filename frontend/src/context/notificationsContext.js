import { createContext, useContext } from 'react';

/** Notifications of the logged-in person; the provider lives in NotificationsContext.jsx (AGALL-143). */
export const NotificationsContext = createContext(null);

/** Return the notification state and actions; only inside <NotificationsProvider>. */
export function useNotifications() {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications muss innerhalb von <NotificationsProvider> verwendet werden.');
  return ctx;
}
