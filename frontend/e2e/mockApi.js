/** Fake backend for E2E tests: answers every /api request so no backend, database or LLM is needed. */

export const ME = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'alex@example.com',
  name: 'Alex',
  position: 'project_manager',
  answerStyle: 'concise',
  updateDay: 'monday',
  aiExperience: null,
  onboarded: true,
  notifications: { allowed: false, rhythm: 'hourly', detail: 'short' },
  enabledServices: [],
  appliedMethodsThisWeek: 0,
  isAdmin: false,
};

/** One person in the admin user management list (GET/PATCH/DELETE /api/admin/users). */
export const ADMIN_USER = {
  id: '00000000-0000-0000-0000-000000000002',
  email: 'kim@example.com',
  name: 'Kim',
  isAdmin: false,
  grantedServices: [],
};

/** Work data sources an admin can grant (WORK_DATA_SERVICES in backend/app/schemas.py; contract.spec.js checks it). */
export const WORK_DATA_SERVICES = ['outlook', 'calendar', 'jira', 'confluence'];

/** Every data source in catalog order, as GET /api/services answers a user without grants. */
export const SERVICES = [
  {
    id: 'artificial_analysis',
    label: 'Artificial Analysis',
    reads: 'Öffentliche Modellbewertungen',
    available: true,
    granted: true,
    category: 'public',
  },
  {
    id: 'microsoft_learn',
    label: 'Microsoft Learn',
    reads: 'Öffentliche Dokumentation',
    available: true,
    granted: true,
    category: 'public',
  },
  {
    id: 'microsoft_roadmap',
    label: 'Microsoft Roadmap & Azure Updates',
    reads: 'Öffentliche Ankündigungen',
    available: true,
    granted: true,
    category: 'public',
  },
  {
    id: 'openai_docs',
    label: 'OpenAI Docs',
    reads: 'Öffentliche Dokumentation',
    available: true,
    granted: true,
    category: 'public',
  },
  {
    id: 'claude_docs',
    label: 'Claude Docs',
    reads: 'Öffentliche Dokumentation',
    available: true,
    granted: true,
    category: 'public',
  },
  {
    id: 'outlook',
    label: 'Outlook',
    reads: 'Betreff und Inhalt freigegebener Nachrichten',
    available: false,
    granted: false,
    category: 'work_data',
  },
  {
    id: 'calendar',
    label: 'Kalender',
    reads: 'Titel, Zeit und Beschreibung freigegebener Termine',
    available: false,
    granted: false,
    category: 'work_data',
  },
  {
    id: 'jira',
    label: 'Jira',
    reads: 'Tickets aus deinen Projekten',
    available: true,
    granted: false,
    category: 'work_data',
  },
  {
    id: 'confluence',
    label: 'Confluence',
    reads: 'Seiten in freigegebenen Bereichen',
    available: true,
    granted: false,
    category: 'work_data',
  },
];
/** One open invitation as the admin list shows it (InvitationSummary in backend/app/schemas.py). */
export const INVITATION = {
  id: '00000000-0000-0000-0000-000000000010',
  email: 'neu@example.com',
  createdAt: '2026-12-09T10:00:00Z',
  expiresAt: '2026-12-16T10:00:00Z',
};

/** One briefing card on a new mail (BriefingOut in backend/app/schemas.py; AGALL-145, ADR 0006). */
export const BRIEFING = {
  id: '00000000-0000-0000-0000-000000000020',
  source: 'outlook',
  title: 'Angebot bis Freitag',
  occurredAt: '2026-12-18T09:30:00Z',
  summary: 'Kim bittet dich, das Angebot für das Kundenprojekt bis Freitag zu schicken.',
  recommendation: 'Lass dir von KI einen ersten Antwortentwurf schreiben und prüfe ihn vor dem Senden.',
  method: 'Rollen-Prompt',
  recommendedModel: null,
  createdAt: '2026-12-18T09:31:00Z',
};

/** Microsoft connection of a person who has not connected yet (MicrosoftConnectionOut in backend/app/schemas.py). */
export const MICROSOFT_CONNECTION = { state: 'not_connected', accountEmail: null, lastCheckedAt: null };

/** Sample Microsoft sign-in address the backend returns from POST /api/microsoft/connect. */
export const MICROSOFT_AUTHORIZATION_URL =
  'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize?client_id=test&state=test';

/** Sample token from an invitation or reset link (20 to 128 characters, like Token in schemas.py). */
export const VALID_TOKEN = 'gueltiger-token-0123456789abcdef';

/** Invitation token whose address already has an account: check answers 200, accept 409 (AGALL-112). */
export const TAKEN_TOKEN = 'konto-existiert-0123456789abcdef';

/** The only tokens the mock knows; any other token counts as unknown, used, revoked or expired. */
const INVITATION_TOKENS = [VALID_TOKEN, TAKEN_TOKEN];

const INVALID_INVITATION = [
  404,
  { detail: 'Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.' },
];

/** Address whose reset requests the mock treats as over the limit (3 per hour in the backend): 429 (AGALL-113). */
export const RATE_LIMITED_EMAIL = 'zu-oft@example.com';

const INVALID_RESET = [
  404,
  { detail: 'Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordere einen neuen an.' },
];

const NOT_LOGGED_IN = [401, { detail: 'Nicht angemeldet.' }];
const WRONG_PASSWORD = [400, { detail: 'Dein aktuelles Passwort stimmt nicht.' }];
const WRONG_DELETE_PASSWORD = [400, { detail: 'Dein Passwort stimmt nicht.' }];
/** The mock's only admin is the logged-in one (ADMIN_USER is not an admin), so an admin is always the last one. */
const LAST_ADMIN = [
  409,
  {
    detail:
      'Du bist der letzte Admin. Gib erst einer anderen Person die Admin-Rolle, dann kannst du dein Konto löschen.',
  },
];
const NOT_ADMIN = [403, { detail: 'Nur für Admins.' }];

/** The /api/me answer for the session: ME with the session's admin role and the account from an accepted link. */
const meOf = (session) => ({ ...ME, ...session.account, isAdmin: session.isAdmin });

/** Answer POST /api/auth/invitations/accept like the backend: log in a new, not onboarded account or 404/409. */
function acceptInvitation(session, body) {
  if (!INVITATION_TOKENS.includes(body?.token)) return INVALID_INVITATION;
  if (body.token === TAKEN_TOKEN) return [409, { detail: 'Für diese Adresse gibt es schon ein Konto. Melde dich an.' }];
  Object.assign(session, {
    loggedIn: true,
    isAdmin: false,
    account: { email: INVITATION.email, name: body.name, onboarded: false },
  });
  return [201, meOf(session)];
}

/** 401 if logged out, 403 if not an admin, otherwise the result of `answer()`. */
const asAdmin = (session, answer) => {
  if (!session.loggedIn) return NOT_LOGGED_IN;
  return session.isAdmin ? answer() : NOT_ADMIN;
};

/** Answer DELETE /api/admin/users/{user_id} like the backend: 400 for the own account, 404 for an unknown id. */
function deleteAdminUser(session, userId) {
  if (userId === ME.id) return [400, { detail: 'Dein eigenes Konto löschst du unter „Konto“.' }];
  const deleted = session.deletedUsers ?? [];
  if (userId !== ADMIN_USER.id || deleted.includes(userId)) return [404, { detail: 'Person nicht gefunden.' }];
  session.deletedUsers = [...deleted, userId];
  return [204];
}

/** People in the admin list without those deleted in this session. */
const adminUsersOf = (session) => [ADMIN_USER].filter((user) => !session.deletedUsers?.includes(user.id));

/** A 422 answer in FastAPI's shape for a request body field at `field`. */
const invalid = (field, msg) => [422, { detail: [{ loc: ['body', field], msg, type: 'value_error' }] }];

/** Domain the mock lets admins invite, like INVITE_DOMAINS=example.com in the backend. */
export const INVITE_DOMAIN = 'example.com';

/** Answer POST /api/admin/invitations like the backend: 409 for an existing account, 400 for another domain. */
const inviteByEmail = (email) => {
  if (email === ME.email || email === ADMIN_USER.email) {
    return [409, { detail: 'Für diese Adresse gibt es schon ein Konto.' }];
  }
  if (!email?.endsWith(`@${INVITE_DOMAIN}`)) {
    return [400, { detail: 'Diese Adresse liegt nicht in einer erlaubten Domain.' }];
  }
  return [201, { ...INVITATION, email }];
};

/**
 * Answer an AdminUserUpdate body like the backend: 422 if the body is not a JSON object, for an explicit null or a
 * source that is not work data, otherwise ADMIN_USER with the set fields applied (grants de-duplicated and sorted;
 * unknown keys ignored).
 */
function updateAdminUser(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    // jsonBody() returns null for a missing body as well as for JSON null; FastAPI says 'missing' for the first.
    const type = body == null ? 'missing' : 'model_attributes_type';
    return [422, { detail: [{ loc: ['body'], msg: 'Die Anfrage muss ein JSON-Objekt enthalten.', type }] }];
  }
  const user = { ...ADMIN_USER };
  if (body?.isAdmin !== undefined) {
    if (typeof body.isAdmin !== 'boolean') return invalid('isAdmin', 'isAdmin muss true oder false sein.');
    user.isAdmin = body.isAdmin;
  }
  if (body?.grantedServices !== undefined) {
    const services = body.grantedServices;
    if (!Array.isArray(services) || !services.every((id) => WORK_DATA_SERVICES.includes(id))) {
      return invalid('grantedServices', 'grantedServices darf nur Arbeitsdaten-Dienste enthalten.');
    }
    user.grantedServices = [...new Set(services)].sort();
  }
  return [200, user];
}

const INSIGHTS = { status: 'unavailable', asOf: null, message: null, models: [], news: [], features: [] };

/**
 * A stored overview with Microsoft 365 features and try-it prompts (AGALL-165), for tests that route GET /api/insights
 * to it. The default answer above stays empty, so Home shows its sample data.
 */
export const LIVE_INSIGHTS_SAMPLE = {
  status: 'ok',
  asOf: '2026-12-21T06:00:00Z',
  message: null,
  models: [
    {
      useCase: 'texts',
      model: 'Live-Modell Text',
      creator: 'Anbieter A',
      highlight: null,
      description: 'Für Texte.',
      url: 'https://artificialanalysis.ai/models/live-modell-text',
    },
  ],
  news: [
    {
      date: '2026-12-20',
      title: 'Lange Dokumente zuverlässiger zusammenfassen',
      description: 'Neue Modelle verlieren bei langen PDFs kaum noch Details.',
      url: 'https://artificialanalysis.ai/models',
      tryPrompt: 'Fass mir ein langes PDF in fünf Punkten zusammen.',
    },
  ],
  features: [
    {
      product: 'teams',
      title: 'Copilot fasst lange Chats zusammen',
      benefit: 'Spart dir das Nachlesen nach dem Urlaub.',
      tryPrompt: 'Wie lasse ich mir einen langen Teams-Chat zusammenfassen?',
      url: 'https://learn.microsoft.com/microsoft-365-copilot/',
    },
    {
      product: 'outlook',
      title: 'Antwortentwürfe im eigenen Schreibstil',
      benefit: 'Copilot übernimmt Ton und Anrede aus deinen Mails.',
      tryPrompt: 'Wie schreibe ich mit Copilot eine Antwort in meinem Stil?',
      url: null,
    },
  ],
};

/** The service list as GET /api/services returns it: work data sources are granted only if an admin granted them. */
const servicesOf = (session) =>
  SERVICES.map((s) => (s.category === 'work_data' ? { ...s, granted: (session.grantedServices ?? []).includes(s.id) } : s));

const NO_MICROSOFT_GRANT = [403, { detail: 'Für Outlook und Kalender fehlt dir die Freigabe. Frag einen Admin.' }];

/** 401 if logged out, 403 without a grant for Outlook or calendar, otherwise the result of `answer()`. */
const withMicrosoftGrant = (session, answer) => {
  if (!session.loggedIn) return NOT_LOGGED_IN;
  const granted = (session.grantedServices ?? []).some((id) => id === 'outlook' || id === 'calendar');
  return granted ? answer() : NO_MICROSOFT_GRANT;
};

/** A sample unread weekly update; pass it to mockApi(page, { notifications: [WEEKLY_UPDATE] }) (AGALL-141). */
export const WEEKLY_UPDATE = {
  id: '00000000-0000-0000-0000-0000000000a1',
  kind: 'weekly_update',
  periodStart: '2026-12-14',
  items: [
    { text: 'GPT-6.3 Astra von OpenAI: stark, aber langsam.', why: null },
    { text: 'MAI Code 2.1 ist neu in den Daten.', why: null },
  ],
  sources: ['Artificial Analysis'],
  createdAt: '2026-12-17T08:00:00Z',
  read: false,
};

/** Answer GET /api/notifications from the session's notifications (newest first, as stored). */
const notificationListOf = (session) => {
  const notifications = session.notifications ?? [];
  return { unreadCount: notifications.filter((n) => !n.read).length, notifications };
};

/** Mark the session's notification with `id` read, or 404 like the backend for unknown or foreign ids. */
function markNotificationRead(session, id) {
  const notification = (session.notifications ?? []).find((n) => n.id === id);
  if (!notification) return [404, { detail: 'Benachrichtigung nicht gefunden.' }];
  notification.read = true;
  return [204];
}

/**
 * Every mocked endpoint: method, path as in backend/openapi.json (templates like `{id}` allowed) and
 * `handle({ session, body, password, path })`, which returns `[status, json]` and may change `session`
 * (`{ loggedIn, isAdmin, account, password, deleted, notifications, grantedServices, microsoft }`;
 * `session.password` is set once the password was changed, `session.deleted` once the account was deleted,
 * `session.microsoft` once the Microsoft connection changed).
 * e2e/contract.spec.js validates every entry against backend/openapi.json.
 */
export const MOCK_ROUTES = [
  {
    method: 'GET',
    path: '/api/me',
    handle: ({ session }) => (session.loggedIn ? [200, meOf(session)] : NOT_LOGGED_IN),
  },
  {
    method: 'POST',
    path: '/api/auth/login',
    handle: ({ session, body, password }) => {
      if (session.deleted || body?.password !== (session.password ?? password)) {
        return [401, { detail: 'E-Mail oder Passwort ist falsch.' }];
      }
      session.loggedIn = true;
      return [200, meOf(session)];
    },
  },
  { method: 'GET', path: '/api/insights', handle: () => [200, INSIGHTS] },
  // Notifications (AGALL-141); `session.notifications` holds the person's notifications, empty by default.
  {
    method: 'GET',
    path: '/api/notifications',
    handle: ({ session }) => (session.loggedIn ? [200, notificationListOf(session)] : NOT_LOGGED_IN),
  },
  {
    method: 'POST',
    path: '/api/notifications/{notification_id}/read',
    handle: ({ session, path }) =>
      session.loggedIn ? markNotificationRead(session, path?.split('/')[3]) : NOT_LOGGED_IN,
  },
  {
    method: 'POST',
    path: '/api/notifications/read-all',
    handle: ({ session }) => {
      if (!session.loggedIn) return NOT_LOGGED_IN;
      for (const notification of session.notifications ?? []) notification.read = true;
      return [204];
    },
  },
  {
    method: 'GET',
    path: '/api/services',
    handle: ({ session }) => (session.loggedIn ? [200, servicesOf(session)] : NOT_LOGGED_IN),
  },
  {
    method: 'GET',
    path: '/api/conversations',
    handle: ({ session }) => (session.loggedIn ? [200, []] : NOT_LOGGED_IN),
  },
  {
    method: 'GET',
    path: '/api/admin/users',
    handle: ({ session }) => asAdmin(session, () => [200, adminUsersOf(session)]),
  },
  {
    method: 'PATCH',
    path: '/api/admin/users/{user_id}',
    handle: ({ session, body }) => asAdmin(session, () => updateAdminUser(body)),
  },
  // AGALL-157: the mock has no second admin, so it never answers 409 (last admin).
  {
    method: 'DELETE',
    path: '/api/admin/users/{user_id}',
    handle: ({ session, path }) => asAdmin(session, () => deleteAdminUser(session, path?.split('/')[4])),
  },
  // Microsoft connection and briefings (AGALL-145, ADR 0006): the mock answers like the backend.
  // GET /api/microsoft/callback is a browser navigation with a 302, so it is not mocked.
  {
    method: 'GET',
    path: '/api/microsoft',
    handle: ({ session }) => (session.loggedIn ? [200, session.microsoft ?? MICROSOFT_CONNECTION] : NOT_LOGGED_IN),
  },
  {
    method: 'POST',
    path: '/api/microsoft/connect',
    handle: ({ session }) =>
      withMicrosoftGrant(session, () => [200, { authorizationUrl: MICROSOFT_AUTHORIZATION_URL }]),
  },
  {
    method: 'DELETE',
    path: '/api/microsoft',
    handle: ({ session }) => {
      if (!session.loggedIn) return NOT_LOGGED_IN;
      session.microsoft = MICROSOFT_CONNECTION;
      return [204];
    },
  },
  {
    method: 'GET',
    path: '/api/briefings',
    // Like the backend: cards only from sources the person may use (the backend also needs them switched on).
    handle: ({ session }) =>
      session.loggedIn
        ? [200, (session.briefings ?? [BRIEFING]).filter((b) => (session.grantedServices ?? []).includes(b.source))]
        : NOT_LOGGED_IN,
  },
  // Invitations (AGALL-111), invitation links (AGALL-112) and password reset (AGALL-113) are live in the backend.
  // The account endpoints (AGALL-109) answer 501 until AGALL-114 and AGALL-115; the mock already answers like them.
  {
    method: 'GET',
    path: '/api/admin/invitations',
    handle: ({ session }) => asAdmin(session, () => [200, [INVITATION]]),
  },
  {
    method: 'POST',
    path: '/api/admin/invitations',
    handle: ({ session, body }) => asAdmin(session, () => inviteByEmail(body?.email)),
  },
  {
    method: 'POST',
    path: '/api/admin/invitations/{invitation_id}/resend',
    handle: ({ session }) => asAdmin(session, () => [200, INVITATION]),
  },
  {
    method: 'DELETE',
    path: '/api/admin/invitations/{invitation_id}',
    handle: ({ session }) => asAdmin(session, () => [204]),
  },
  {
    method: 'POST',
    path: '/api/auth/invitations/check',
    handle: ({ body }) =>
      INVITATION_TOKENS.includes(body?.token)
        ? [200, { email: INVITATION.email, expiresAt: INVITATION.expiresAt }]
        : INVALID_INVITATION,
  },
  {
    method: 'POST',
    path: '/api/auth/invitations/accept',
    handle: ({ session, body }) => acceptInvitation(session, body),
  },
  // FastAPI sends the body null with 202 (the endpoint returns None).
  {
    method: 'POST',
    path: '/api/auth/password-reset',
    handle: ({ body }) =>
      body?.email === RATE_LIMITED_EMAIL
        ? [429, { detail: 'Zu viele Anfragen. Bitte versuch es später noch einmal.' }]
        : [202, null],
  },
  {
    method: 'POST',
    path: '/api/auth/password-reset/confirm',
    handle: ({ session, body }) => {
      if (body?.token !== VALID_TOKEN) return INVALID_RESET;
      session.loggedIn = false; // the backend ends every session of the account
      return [204];
    },
  },
  {
    method: 'POST',
    path: '/api/me/password',
    handle: ({ session, body, password }) => {
      if (!session.loggedIn) return NOT_LOGGED_IN;
      if (body?.currentPassword !== (session.password ?? password)) return WRONG_PASSWORD;
      session.password = body.newPassword; // other devices end; this session stays logged in
      return [204];
    },
  },
  {
    method: 'POST',
    path: '/api/me/delete',
    handle: ({ session, body, password }) => {
      if (!session.loggedIn) return NOT_LOGGED_IN;
      if (body?.password !== (session.password ?? password)) return WRONG_DELETE_PASSWORD;
      if (session.isAdmin) return LAST_ADMIN;
      Object.assign(session, { loggedIn: false, deleted: true });
      return [204];
    },
  },
];

/** True if `path` fits the OpenAPI path `template` (each `{param}` matches one path segment). */
export function matchesTemplate(template, path) {
  const pattern = template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^/}]+\}/g, '[^/]+');
  return new RegExp(`^${pattern}$`).test(path);
}

/** The route table entry for `method` and `path`, or undefined if it is not mocked. */
export const findRoute = (method, path) =>
  MOCK_ROUTES.find((entry) => entry.method === method && matchesTemplate(entry.path, path));

/** The JSON body of a request, or null if it has none or it is not JSON (multipart, plain text). */
function jsonBody(request) {
  try {
    return request.postDataJSON();
  } catch {
    return null;
  }
}

/**
 * Route all /api calls of `page` to the route table; `password` is the only accepted login password,
 * `isAdmin` the role of the logged-in user, `notifications` the person's notifications (copied, so tests stay
 * independent), `grantedServices` the work data sources an admin granted. Returns the session, so a test can end it
 * like another device would.
 */
export async function mockApi(
  page,
  { password = 'sehr-geheim-123', isAdmin = false, notifications = [], grantedServices = [] } = {},
) {
  const session = { loggedIn: false, isAdmin, notifications: notifications.map((n) => ({ ...n })), grantedServices };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const entry = findRoute(request.method(), path);
    if (!entry) {
      return route.fulfill({ status: 404, json: { detail: `Not mocked: ${request.method()} ${path}` } });
    }
    const [status, json] = entry.handle({ session, body: jsonBody(request), password, path });
    return route.fulfill({ status, json });
  });
  return session;
}
