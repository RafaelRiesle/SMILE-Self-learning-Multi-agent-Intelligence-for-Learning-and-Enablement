import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '@/services/smileApi';

/**
 * Zentraler App-Zustand. Quelle der Wahrheit ist das Backend (PostgreSQL):
 * Beim Start wird GET /api/me geladen; Änderungen gehen per PATCH zurück.
 *
 * status: "loading" (Start) | "anonymous" (nicht angemeldet) | "ready" (angemeldet)
 */

const SmileContext = createContext(null);

/** Server-Antwort (Me) -> Form, die die Seiten verwenden */
function toState(me) {
  return {
    id: me.id,
    isAdmin: me.isAdmin,
    email: me.email,
    name: me.name,
    onboarded: me.onboarded,
    profile: {
      position: me.position,
      aiExperience: me.aiExperience,
      answerStyle: me.answerStyle,
      updateDay: me.updateDay,
    },
    notifications: me.notifications,
    services: Object.fromEntries(me.enabledServices.map((id) => [id, true])),
    appliedMethods: me.appliedMethodsThisWeek,
  };
}

export function SmileProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);

  const applyMe = useCallback((me) => {
    setUser(me ? toState(me) : null);
    setStatus(me ? 'ready' : 'anonymous');
  }, []);

  /** Reload the own profile, e.g. after an admin changed the own role or grants. */
  const reloadMe = useCallback(async () => applyMe(await api.getMe()), [applyMe]);

  useEffect(() => {
    api
      .getMe()
      .then(applyMe)
      .catch((e) => {
        setError(e.message);
        setStatus('anonymous');
      });
  }, [applyMe]);

  /** Änderung sofort anzeigen (optimistisch), dann mit der Server-Antwort abgleichen. */
  const patch = useCallback(
    async (changes, optimistic) => {
      const previous = user;
      if (optimistic) setUser((u) => optimistic(u));
      try {
        applyMe(await api.updateMe(changes));
        setError(null);
      } catch (e) {
        setUser(previous);
        setError(e.message);
        throw e;
      }
    },
    [user, applyMe],
  );

  const actions = useMemo(
    () => ({
      login: async (credentials) => applyMe(await api.login(credentials)),
      acceptInvitation: async (data) => applyMe(await api.acceptInvitation(data)),
      /** The backend ends every session of the account, this one included. */
      resetPassword: async (data) => {
        await api.confirmPasswordReset(data);
        applyMe(null);
      },
      /** The backend deletes the account and ends its sessions; afterwards nobody is logged in. */
      deleteAccount: async (password) => {
        await api.deleteAccount(password);
        applyMe(null);
      },
      logout: async () => {
        await api.logout().catch(() => {});
        applyMe(null);
      },
      reloadMe,

      /** changes: { name?, position?, aiExperience?, answerStyle?, updateDay? } */
      updateProfile: (changes) => {
        const { name, ...profile } = changes;
        return patch(changes, (u) => ({ ...u, name: name ?? u.name, profile: { ...u.profile, ...profile } }));
      },
      completeOnboarding: () => patch({ onboarded: true }, (u) => ({ ...u, onboarded: true })),
      updateNotifications: (changes) =>
        patch({ notifications: changes }, (u) => ({ ...u, notifications: { ...u.notifications, ...changes } })),
      toggleService: (id) => {
        const next = { ...user.services, [id]: !user.services[id] };
        const enabledServices = Object.keys(next).filter((k) => next[k]);
        return patch({ enabledServices }, (u) => ({ ...u, services: next }));
      },
      markMethodApplied: async (data) => {
        const { appliedMethodsThisWeek } = await api.markMethodApplied(data);
        setUser((u) => ({ ...u, appliedMethods: appliedMethodsThisWeek }));
      },
    }),
    [applyMe, patch, reloadMe, user],
  );

  const value = useMemo(
    () => ({
      status,
      error,
      isLoggedIn: status === 'ready',
      // Defaults, damit Seiten auch kurz vor dem Laden nicht abstürzen
      id: null,
      isAdmin: false,
      name: '',
      onboarded: false,
      profile: {},
      notifications: { allowed: false, rhythm: 'hourly', detail: 'short' },
      services: {},
      appliedMethods: 0,
      ...user,
      ...actions,
    }),
    [status, error, user, actions],
  );

  return <SmileContext.Provider value={value}>{children}</SmileContext.Provider>;
}

export function useSmile() {
  const ctx = useContext(SmileContext);
  if (!ctx) throw new Error('useSmile muss innerhalb von <SmileProvider> verwendet werden.');
  return ctx;
}
