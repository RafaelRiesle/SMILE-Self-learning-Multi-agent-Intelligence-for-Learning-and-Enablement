/** Fake backend for E2E tests: answers every /api request so no backend, database or LLM is needed. */

export const ME = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'alex@example.com',
  name: 'Alex',
  position: 'project_manager',
  answerStyle: 'concise',
  updateDay: 'monday',
  onboarded: true,
  notifications: { allowed: false, rhythm: 'hourly', detail: 'short' },
  enabledServices: [],
  appliedMethodsThisWeek: 0,
  isAdmin: false,
};

/** One person in the admin user management list (GET/PATCH /api/admin/users). */
export const ADMIN_USER = {
  id: '00000000-0000-0000-0000-000000000002',
  email: 'kim@example.com',
  name: 'Kim',
  isAdmin: false,
  grantedServices: [],
};

/** Work data sources an admin can grant (WorkDataServiceId in backend/app/schemas.py; contract.spec.js checks it). */
export const WORK_DATA_SERVICES = ['outlook', 'calendar', 'jira', 'confluence'];

/** One sample per data source, as GET /api/services answers a user without grants. */
export const SERVICES = [
  { id: 'artificial_analysis', label: 'Artificial Analysis', available: true, granted: true },
  { id: 'jira', label: 'Jira', available: true, granted: false },
];
/** One open invitation as the admin list shows it (InvitationSummary in backend/app/schemas.py). */
export const INVITATION = {
  id: '00000000-0000-0000-0000-000000000010',
  email: 'neu@example.com',
  createdAt: '2026-12-09T10:00:00Z',
  expiresAt: '2026-12-16T10:00:00Z',
};

/** Sample token from an invitation or reset link (20 to 128 characters, like Token in schemas.py). */
export const VALID_TOKEN = 'gueltiger-token-0123456789abcdef';

const NOT_LOGGED_IN = [401, { detail: 'Nicht angemeldet.' }];
const NOT_ADMIN = [403, { detail: 'Nur für Admins.' }];

/** The /api/me answer for the session: ME with the session's admin role. */
const meOf = (session) => ({ ...ME, isAdmin: session.isAdmin });

/** 401 if logged out, 403 if not an admin, otherwise the result of `answer()`. */
const asAdmin = (session, answer) => {
  if (!session.loggedIn) return NOT_LOGGED_IN;
  return session.isAdmin ? answer() : NOT_ADMIN;
};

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

const INSIGHTS = { status: 'unavailable', asOf: null, message: null, models: [], news: [] };

/**
 * Every mocked endpoint: method, path as in backend/openapi.json (templates like `{id}` allowed) and
 * `handle({ session, body, password })`, which returns `[status, json]` and may change `session`
 * (`{ loggedIn, isAdmin }`).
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
      if (body?.password !== password) return [401, { detail: 'E-Mail oder Passwort ist falsch.' }];
      session.loggedIn = true;
      return [200, meOf(session)];
    },
  },
  { method: 'GET', path: '/api/insights', handle: () => [200, INSIGHTS] },
  {
    method: 'GET',
    path: '/api/services',
    handle: ({ session }) => (session.loggedIn ? [200, SERVICES] : NOT_LOGGED_IN),
  },
  {
    method: 'GET',
    path: '/api/conversations',
    handle: ({ session }) => (session.loggedIn ? [200, []] : NOT_LOGGED_IN),
  },
  {
    method: 'GET',
    path: '/api/admin/users',
    handle: ({ session }) => asAdmin(session, () => [200, [ADMIN_USER]]),
  },
  {
    method: 'PATCH',
    path: '/api/admin/users/{user_id}',
    handle: ({ session, body }) => asAdmin(session, () => updateAdminUser(body)),
  },
  // Invitations (AGALL-111) are live in the backend. Password reset and account (AGALL-109) answer 501 until
  // AGALL-112 to AGALL-115; the mock already answers like the finished endpoints.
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
    handle: () => [200, { email: INVITATION.email, expiresAt: INVITATION.expiresAt }],
  },
  {
    method: 'POST',
    path: '/api/auth/invitations/accept',
    handle: ({ session }) => {
      session.loggedIn = true;
      return [201, meOf(session)];
    },
  },
  // FastAPI sends the body null with 202 (the endpoint returns None).
  { method: 'POST', path: '/api/auth/password-reset', handle: () => [202, null] },
  { method: 'POST', path: '/api/auth/password-reset/confirm', handle: () => [204] },
  {
    method: 'POST',
    path: '/api/me/password',
    handle: ({ session }) => (session.loggedIn ? [204] : NOT_LOGGED_IN),
  },
  {
    method: 'POST',
    path: '/api/me/delete',
    handle: ({ session }) => {
      if (!session.loggedIn) return NOT_LOGGED_IN;
      session.loggedIn = false;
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
 * `isAdmin` the role of the logged-in user.
 */
export async function mockApi(page, { password = 'sehr-geheim-123', isAdmin = false } = {}) {
  const session = { loggedIn: false, isAdmin };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const entry = findRoute(request.method(), path);
    if (!entry) {
      return route.fulfill({ status: 404, json: { detail: `Not mocked: ${request.method()} ${path}` } });
    }
    const [status, json] = entry.handle({ session, body: jsonBody(request), password });
    return route.fulfill({ status, json });
  });
}
