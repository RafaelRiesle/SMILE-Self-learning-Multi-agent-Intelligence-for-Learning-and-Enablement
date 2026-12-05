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
export const register = ({ name, email, password }) =>
  request('/auth/register', { method: 'POST', body: { name, email, password } });

/** @returns {Promise<Me>} */
export const login = ({ email, password }) => request('/auth/login', { method: 'POST', body: { email, password } });

export const logout = () => request('/auth/logout', { method: 'POST' });

/**
 * Eigenes Profil inkl. Einstellungen – null, wenn nicht angemeldet.
 * @typedef {{ id: string, email: string, name: string, position: ?string, answerStyle: ?string,
 *             updateDay: ?string, onboarded: boolean,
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

/** Nur übergebene Felder werden geändert (z. B. { answerStyle: 'concise' } oder { enabledServices: [...] }). */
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

/* ---------- Home: Überblick aus Artificial Analysis ---------- */

/**
 * @returns {Promise<{ status: 'live'|'refreshing'|'unavailable', asOf: ?string, message: ?string,
 *   models: Array<{ useCase: 'texts'|'planning'|'documents', model, creator, highlight, description, url }>,
 *   news: Array<{ date: ?string, title, description, url }> }>}
 */
export const getInsights = () => request('/insights');
