/**
 * Schnittstelle zum SMILE-Backend (FastAPI + PydanticAI + PostgreSQL).
 * Einzige Stelle im Frontend mit Netzwerk-Code.
 *
 * Login läuft über ein httpOnly-Cookie: Das Frontend sieht das Token nie,
 * der Browser schickt es bei jeder Anfrage an /api automatisch mit.
 */

const API_URL = import.meta.env.VITE_SMILE_API_URL ?? '/api';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Der SMILE-Server ist gerade nicht erreichbar.');
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(res.status, data));
  return data;
}

function errorMessage(status, data) {
  if (status === 422) return 'Bitte prüfe deine Eingaben.';
  if (typeof data?.detail === 'string') return data.detail;
  return 'Etwas ist schiefgelaufen. Bitte versuche es erneut.';
}

/* ---------- Konto ---------- */
/** @returns {Promise<Me>} */
export const login = ({ email, password }) => request('/auth/login', { method: 'POST', body: { email, password } });

/**
 * Prüft einen Einladungslink; 404 (ApiError), wenn er unbekannt, benutzt oder abgelaufen ist.
 * @returns {Promise<{ email: string, expiresAt: string }>}
 */
export const checkInvitation = (token) => request('/auth/invitations/check', { method: 'POST', body: { token } });

/** Legt das Konto aus der Einladung an und meldet an; 409, wenn es die Adresse schon gibt. @returns {Promise<Me>} */
export const acceptInvitation = ({ token, name, password }) =>
  request('/auth/invitations/accept', { method: 'POST', body: { token, name, password } });

export const logout = () => request('/auth/logout', { method: 'POST' });


/** Fordert eine Mail zum Zurücksetzen an; die Antwort ist für jede Adresse gleich, 429 bei zu vielen Anfragen. */
export const requestPasswordReset = (email) => request('/auth/password-reset', { method: 'POST', body: { email } });

/** Setzt das neue Passwort mit dem Token aus der Mail und meldet überall ab; 404 (ApiError) bei ungültigem Link. */
export const confirmPasswordReset = ({ token, password }) =>
  request('/auth/password-reset/confirm', { method: 'POST', body: { token, password } });
/**
 * Change the own password and log out every other device; this one stays logged in.
 * 400 (ApiError) for a wrong current password, 429 after too many wrong tries.
 */
export const changePassword = ({ currentPassword, newPassword }) =>
  request('/me/password', { method: 'POST', body: { currentPassword, newPassword } });

/**
 * Delete the own account and all its data at once and for good; the backend logs out and mails a confirmation.
 * 400 (ApiError) for a wrong password, 409 for the last admin, 429 after too many wrong tries.
 */
export const deleteAccount = (password) => request('/me/delete', { method: 'POST', body: { password } });

/**
 * Eigenes Profil inkl. Einstellungen – null, wenn nicht angemeldet.
 * @typedef {{ id: string, email: string, name: string, position: ?string, answerStyle: ?string,
 *             updateDay: ?string, aiExperience: ?string, onboarded: boolean,
 *             notifications: { allowed: boolean, rhythm: string, detail: string },
 *             enabledServices: string[], appliedMethodsThisWeek: number, isAdmin: boolean }} Me
 * @returns {Promise<Me|null>}
 */
export async function getMe() {
  try {
    return await request('/me');
  } catch (error) {
    if (error.status === 401) return null;
    throw error;
  }
}

/**
 * Nur übergebene Felder werden geändert (z. B. { answerStyle: 'concise' } oder { enabledServices: [...] }).
 * Only aiExperience can be cleared with an explicit null (AGALL-168); null is ignored for the other profile fields.
 */
export const updateMe = (changes) => request('/me', { method: 'PATCH', body: changes });

/** KI-Kompass: Methode als angewendet markieren. @returns {Promise<{appliedMethodsThisWeek: number}>} */
export const markMethodApplied = ({ method, recommendedModel, conversationId }) =>
  request('/methods/applied', { method: 'POST', body: { method, recommendedModel, conversationId } });

/* ---------- Chat & Verläufe ---------- */

/**
 * Profil und eingeschaltete Dienste liest das Backend selbst aus der Datenbank.
 * @param {{ message: string, conversationId?: string, scenario?: 'mail'|'termin',
 *           context?: { source: string, title: string, detail: string } }} params
 * @returns {Promise<{ conversationId: string, text: string, why?: string, method?: string,
 *                     recommendedModel?: string, activeServices: string[] }>}
 */
export const sendChatMessage = ({ message, conversationId, scenario, context }) =>
  request('/chat', { method: 'POST', body: { message, conversationId, scenario, context } });

/** @returns {Promise<Array<{ id: string, title: string, scenario: ?string, updatedAt: string }>>} */
export const listConversations = (limit = 20) => request(`/conversations?limit=${limit}`);

/** @returns {Promise<{ id, title, scenario, updatedAt, messages: Array<{ role, text, why, method, recommendedModel, activeServices, createdAt }> }>} */
export const getConversation = (id) => request(`/conversations/${id}`);

export const deleteConversation = (id) => request(`/conversations/${id}`, { method: 'DELETE' });

/**
 * `granted` is false for work data sources no admin has unlocked for the current user.
 * @returns {Promise<Array<{ id: string, label: string, available: boolean, granted: boolean }>>}
 */
export const getServices = () => request('/services');

/* ---------- Admin: user management ---------- */

/**
 * Every person with role and granted work data sources, sorted by email (admins only).
 * @typedef {{ id: string, email: string, name: string, isAdmin: boolean, grantedServices: string[] }} AdminUser
 * @returns {Promise<AdminUser[]>}
 */
export const listAdminUsers = () => request('/admin/users');

/**
 * Change role or grants of one person; send only changed fields, `grantedServices` replaces the whole list.
 * @param {string} id
 * @param {{ isAdmin?: boolean, grantedServices?: string[] }} changes
 * @returns {Promise<AdminUser>}
 */
export const updateAdminUser = (id, changes) =>
  request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes });

/** Delete another person's account with all their data; the own account is deleted under „Konto“ instead. */
export const deleteAdminUser = (id) => request(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });

/* ---------- Home: Überblick aus Artificial Analysis ---------- */

/**
 * @returns {Promise<{ status: 'ok'|'refreshing'|'unavailable', asOf: ?string, message: ?string,
 *   models: Array<{ useCase: 'texts'|'planning'|'documents', model, creator, highlight, description, url }>,
 *   news: Array<{ date: ?string, title, description, url, tryPrompt: ?string }>,
 *   features: Array<{ product: 'teams'|'outlook'|'word'|'excel'|'powerpoint'|'copilot', title, benefit, tryPrompt,
 *     url: ?string }> }>}
 */
export const getInsights = () => request('/insights');




/* ---------- Admin: invitations ---------- */

/**
 * One invitation that is neither accepted nor revoked; expired ones are listed too, so they can be resent.
 * @typedef {{ id: string, email: string, createdAt: string, expiresAt: string }} Invitation
 * @returns {Promise<Invitation[]>} newest first
 */
export const listInvitations = () => request('/admin/invitations');

/**
 * Invite one email address of an allowed domain; the backend mails a personal link valid for 7 days.
 * Errors: 400 domain not allowed, 409 account or open invitation exists, 503 mail failed.
 * @returns {Promise<Invitation>}
 */
export const createInvitation = (email) => request('/admin/invitations', { method: 'POST', body: { email } });

/** Mail a new link with a new 7-day validity; the old link stops working. @returns {Promise<Invitation>} */
export const resendInvitation = (id) =>
  request(`/admin/invitations/${encodeURIComponent(id)}/resend`, { method: 'POST' });

/** Revoke an open invitation so its link can no longer create an account. */
export const revokeInvitation = (id) => request(`/admin/invitations/${encodeURIComponent(id)}`, { method: 'DELETE' });
/* ---------- Notifications (AGALL-141, AGALL-143) ---------- */

/**
 * One notification; today only the weekly update. `why` is only set with the detail level „Mit Begründung“.
 * @typedef {{ id: string, kind: 'weekly_update', periodStart: string,
 *             items: Array<{ text: string, why: ?string }>, sources: string[], createdAt: string, read: boolean }} Notification
 */

/**
 * Newest notifications first (at most 20); the backend creates this week's update first if it is due.
 * @returns {Promise<{ unreadCount: number, notifications: Notification[] }>}
 */
export const getNotifications = () => request('/notifications');

/** Mark one own notification read; 404 (ApiError) for unknown ids. */
export const markNotificationRead = (id) =>
  request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });

/** Mark every own notification read. */
export const markAllNotificationsRead = () => request('/notifications/read-all', { method: 'POST' });

/* ---------- Microsoft account and briefings (ADR 0006) ---------- */

/**
 * Whether the person's Microsoft account is connected; the frontend never sees a token.
 * @typedef {{ state: 'not_connected'|'connected'|'reconnect_required', accountEmail: ?string,
 *   lastCheckedAt: ?string }} MicrosoftConnection
 * @returns {Promise<MicrosoftConnection>}
 */
export const getMicrosoftConnection = () => request('/microsoft');

/**
 * Start the Microsoft sign-in; 403 without a grant for Outlook or calendar, 503 if the server has no Microsoft setup.
 * @returns {Promise<{ authorizationUrl: string }>} address of Microsoft's sign-in page to navigate to
 */
export const connectMicrosoft = () => request('/microsoft/connect', { method: 'POST' });

/** Disconnect the account; the backend deletes its tokens and cards. @returns {Promise<null>} */
export const disconnectMicrosoft = () => request('/microsoft', { method: 'DELETE' });

/**
 * Cards on new mails and appointments, newest first, only from sources the person may use.
 * @typedef {{ id: string, source: 'outlook'|'calendar', title: string, occurredAt: ?string, summary: string,
 *   recommendation: string, method: ?string, recommendedModel: ?string, createdAt: string }} Briefing
 * @returns {Promise<Briefing[]>}
 */
export const getBriefings = () => request('/briefings');
