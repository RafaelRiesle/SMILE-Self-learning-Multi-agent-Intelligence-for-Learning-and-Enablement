/**
 * Contract test without a browser: every entry of the mock API route table (e2e/mockApi.js) must match
 * backend/openapi.json. 2xx answers are validated against the documented schema, 4xx answers only
 * against FastAPI's error shape {detail: string}; sample request bodies against the request schema.
 * Keys the backend does not document count as drift. Regenerate openapi.json in backend/ with
 * `uv run python -m scripts.export_openapi`.
 */

import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  ADMIN_USER,
  BRIEFING,
  INVITATION,
  LIVE_INSIGHTS_SAMPLE,
  ME,
  MOCK_ROUTES,
  RATE_LIMITED_EMAIL,
  SERVICES,
  TAKEN_TOKEN,
  VALID_TOKEN,
  WEEKLY_UPDATE,
  WORK_DATA_SERVICES,
  findRoute,
  matchesTemplate,
} from './mockApi';

const PASSWORD = 'sehr-geheim-123';
const openapi = JSON.parse(readFileSync(new URL('../../backend/openapi.json', import.meta.url), 'utf8'));

// FastAPI does not forbid unknown keys, so a key the backend dropped would still pass. Close every object
// schema that lists its properties, so stale or misspelled keys in the mock fail.
for (const schema of Object.values(openapi.components?.schemas ?? {})) {
  if (schema.type === 'object' && schema.properties && schema.additionalProperties === undefined) {
    schema.additionalProperties = false;
  }
}

// strict: false, because the OpenAPI document has keywords that are not JSON Schema (openapi, info, paths …).
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(openapi, 'openapi.json');

const validateError = ajv.compile({
  type: 'object',
  required: ['detail'],
  properties: { detail: { type: 'string' } },
});

// A well-formed token that no invitation has: unknown, used, revoked or expired all look the same (AGALL-112).
const UNKNOWN_TOKEN = 'unbekannter-token-0123456789';


// Request bodies every entry with a documented request body is called with (good and bad case).
const SAMPLE_BODIES = {
  'POST /api/auth/login': [
    { email: ME.email, password: PASSWORD },
    { email: ME.email, password: 'falsches-passwort' },
  ],
  'PATCH /api/admin/users/{user_id}': [{ grantedServices: ['jira', 'confluence'] }, { isAdmin: true }],
  'POST /api/admin/invitations': [{ email: 'neu@example.com' }, { email: ME.email }, { email: 'jemand@fremd.org' }],
  'POST /api/auth/invitations/check': [{ token: VALID_TOKEN }, { token: UNKNOWN_TOKEN }],
  'POST /api/auth/invitations/accept': [
    { token: VALID_TOKEN, name: 'Neu', password: PASSWORD, privacyAccepted: true },
    { token: UNKNOWN_TOKEN, name: 'Neu', password: PASSWORD },
    { token: TAKEN_TOKEN, name: 'Neu', password: PASSWORD },
  ],
  'POST /api/auth/password-reset': [{ email: ME.email }, { email: RATE_LIMITED_EMAIL }],
  'POST /api/auth/password-reset/confirm': [
    { token: VALID_TOKEN, password: PASSWORD },
    { token: UNKNOWN_TOKEN, password: PASSWORD },
  ],
  'POST /api/me/password': [
    { currentPassword: PASSWORD, newPassword: 'noch-geheimer-456' },
    { currentPassword: 'falsch-falsch-1', newPassword: 'noch-geheimer-456' },
  ],
  'POST /api/me/delete': [{ password: PASSWORD }, { password: 'falsch-falsch-1' }],
};

// Every route entry is called as: logged out, logged in as a normal user, logged in as an admin,
// and logged in with an unread weekly update (so GET /api/notifications is checked with a filled list).
const SESSIONS = [
  { loggedIn: false, isAdmin: false },
  { loggedIn: true, isAdmin: false },
  { loggedIn: true, isAdmin: true },
  { loggedIn: true, isAdmin: false, notifications: [WEEKLY_UPDATE] },
];

const escapePointer = (part) => String(part).replaceAll('~', '~0').replaceAll('/', '~1');

/** Return the OpenAPI operation of a route entry, or undefined if openapi.json does not know it. */
const operationOf = (method, path) => openapi.paths[path]?.[method.toLowerCase()];

/** Return an ajv validator for the schema at `parts` inside openapi.json. */
function validatorAt(...parts) {
  const ref = `openapi.json#/${parts.map(escapePointer).join('/')}`;
  return ajv.getSchema(ref) ?? ajv.compile({ $ref: ref });
}

/** Return an ajv validator for the JSON answer of `status` of an operation. */
const answerValidator = (method, path, status) =>
  validatorAt('paths', path, method.toLowerCase(), 'responses', status, 'content', 'application/json', 'schema');

/** Return an ajv validator for the JSON request body of an operation. */
const bodyValidator = (method, path) =>
  validatorAt('paths', path, method.toLowerCase(), 'requestBody', 'content', 'application/json', 'schema');

for (const entry of MOCK_ROUTES) {
  const name = `${entry.method} ${entry.path}`;

  test(`mock ${name} matches backend/openapi.json`, () => {
    const operation = operationOf(entry.method, entry.path);
    expect(operation, `${name} is not in backend/openapi.json (unknown endpoint)`).toBeDefined();

    const bodies = operation.requestBody ? SAMPLE_BODIES[name] : [undefined];
    expect(bodies, `${name} takes a request body: add samples to SAMPLE_BODIES in this file`).toBeDefined();
    if (operation.requestBody) {
      const validateBody = bodyValidator(entry.method, entry.path);
      for (const body of bodies) {
        const valid = validateBody(body);
        expect(valid, `${name} sample ${JSON.stringify(body)}: ${ajv.errorsText(validateBody.errors)}`).toBe(true);
      }
    }

    for (const session of SESSIONS) {
      for (const body of bodies) {
        const [status, answer] = entry.handle({ session: structuredClone(session), body, password: PASSWORD });
        const where = `${name} (session=${JSON.stringify(session)}, body=${JSON.stringify(body)}) answered ${status}`;

        if (status >= 200 && status < 300) {
          const response = operation.responses[String(status)];
          expect(response, `${where}: status is not documented in openapi.json`).toBeDefined();
          if (!response.content) {
            expect(answer, `${where}: openapi.json documents no body`).toBeUndefined();
            continue;
          }
          const validate = answerValidator(entry.method, entry.path, status);
          expect(validate(answer), `${where}: ${ajv.errorsText(validate.errors)}`).toBe(true);
        } else if (status >= 400 && status < 500) {
          // A documented 4xx (e.g. FastAPI's 422) has its own schema; any other 4xx uses {detail: string}.
          const validate = operation.responses[String(status)]?.content
            ? answerValidator(entry.method, entry.path, status)
            : validateError;
          expect(validate(answer), `${where}: ${ajv.errorsText(validate.errors)}`).toBe(true);
        } else {
          throw new Error(`${where}: the mock may only answer 2xx or 4xx`);
        }
      }
    }
  });
}

test('contract check rejects a /api/me answer without a required field', () => {
  const validate = answerValidator('GET', '/api/me', 200);
  const withoutEmail = { ...ME };
  delete withoutEmail.email;

  expect(validate(ME)).toBe(true);
  expect(validate(withoutEmail)).toBe(false);
});

test('contract check rejects a /api/me answer with a key the backend does not send', () => {
  const validate = answerValidator('GET', '/api/me', 200);
  expect(validate({ ...ME, oldField: 'x' })).toBe(false);
});

test('contract check rejects a login body with a renamed field', () => {
  const validate = bodyValidator('POST', '/api/auth/login');
  expect(validate({ email: ME.email, password: PASSWORD })).toBe(true);
  expect(validate({ username: ME.email, password: PASSWORD })).toBe(false);
});

test('mock routes match method and path template', () => {
  expect(matchesTemplate('/api/conversations/{conversation_id}', '/api/conversations/abc')).toBe(true);
  expect(matchesTemplate('/api/conversations/{conversation_id}', '/api/conversations/abc/x')).toBe(false);
  expect(findRoute('GET', '/api/me')?.path).toBe('/api/me');
  expect(findRoute('PATCH', '/api/me')).toBeUndefined();
});

test('mock answers protected routes like the backend: 401 logged out, 403 for admin routes without admin role', () => {
  const statusOf = (method, path, session, body) =>
    findRoute(method, path).handle({ session, body, password: PASSWORD })[0];
  const user = { loggedIn: true, isAdmin: false };
  const admin = { loggedIn: true, isAdmin: true };

  expect(statusOf('GET', '/api/services', { loggedIn: false, isAdmin: false })).toBe(401);
  expect(statusOf('GET', '/api/admin/users', user)).toBe(403);
  expect(statusOf('PATCH', '/api/admin/users/abc', user, { isAdmin: true })).toBe(403);
  expect(statusOf('GET', '/api/admin/users', admin)).toBe(200);
  expect(statusOf('DELETE', `/api/admin/users/${ADMIN_USER.id}`, user)).toBe(403);
});

test('mock DELETE /api/admin/users removes the person from the list', () => {
  const session = { loggedIn: true, isAdmin: true };
  const remove = (id) =>
    findRoute('DELETE', `/api/admin/users/${id}`).handle({ session, path: `/api/admin/users/${id}` });
  const list = () => findRoute('GET', '/api/admin/users').handle({ session });

  expect(list()).toEqual([200, [ADMIN_USER]]);
  expect(remove(ADMIN_USER.id)).toEqual([204]);
  expect(list()).toEqual([200, []]);
  expect(remove(ADMIN_USER.id)[0]).toBe(404);
  expect(remove(ME.id)[0]).toBe(400);
});

test('mock answers GET /api/briefings with sample cards only from granted sources (ADR 0003)', () => {
  const route = findRoute('GET', '/api/briefings');
  const session = (grantedServices) => ({ session: { loggedIn: true, isAdmin: false, grantedServices } });

  expect(route.handle(session(['outlook']))).toEqual([200, [BRIEFING]]);
  expect(route.handle(session([]))).toEqual([200, []]);
  expect(route.handle({ session: { loggedIn: false, isAdmin: false } })[0]).toBe(401);
});

test('mock marks a work data source as granted only after an admin granted it', () => {
  const route = findRoute('GET', '/api/services');
  const outlook = (grantedServices) =>
    route.handle({ session: { loggedIn: true, isAdmin: false, grantedServices } })[1].find((s) => s.id === 'outlook');

  expect(outlook([]).granted).toBe(false);
  expect(outlook(['outlook']).granted).toBe(true);
});

test('mock answers POST /api/microsoft/connect with 403 without a grant and 200 with one (ADR 0003)', () => {
  const route = findRoute('POST', '/api/microsoft/connect');
  const statusOf = (session) => route.handle({ session, password: PASSWORD })[0];

  expect(statusOf({ loggedIn: false, isAdmin: false })).toBe(401);
  expect(statusOf({ loggedIn: true, isAdmin: false })).toBe(403);
  expect(statusOf({ loggedIn: true, isAdmin: false, grantedServices: ['jira'] })).toBe(403);
  expect(statusOf({ loggedIn: true, isAdmin: false, grantedServices: ['calendar'] })).toBe(200);
});

test('mock answers GET /api/conversations with 401 when logged out', () => {
  const [status] = findRoute('GET', '/api/conversations').handle({ session: { loggedIn: false, isAdmin: false } });
  expect(status).toBe(401);
});

test('mock PATCH /api/admin/users answers 422 for bodies the backend contract rejects', () => {
  const route = findRoute('PATCH', '/api/admin/users/abc');
  const validateBody = bodyValidator('PATCH', route.path);
  const validate422 = answerValidator('PATCH', route.path, 422);

  const rejected = [
    null,
    [],
    'x',
    { isAdmin: null },
    { grantedServices: null },
    { grantedServices: ['Jira!'] },
  ];
  for (const body of rejected) {
    expect(validateBody(body), `openapi.json should reject ${JSON.stringify(body)}`).toBe(false);
    const [status, answer] = route.handle({ session: { loggedIn: true, isAdmin: true }, body });
    expect(status, JSON.stringify(body)).toBe(422);
    expect(validate422(answer), ajv.errorsText(validate422.errors)).toBe(true);
  }
});

test('mock PATCH /api/admin/users de-duplicates grants and ignores unknown keys', () => {
  const [status, answer] = findRoute('PATCH', '/api/admin/users/abc').handle({
    session: { loggedIn: true, isAdmin: true },
    body: { grantedServices: ['jira', 'jira'], oldField: 'x' },
  });
  expect(status).toBe(200);
  expect(answer).toEqual({ ...ADMIN_USER, grantedServices: ['jira'] });
});

// openapi.json only knows the id pattern (ADR 0005); which ids are work data the backend checks at runtime.
test('mock PATCH /api/admin/users answers 422 for well-formed ids that are not work data sources', () => {
  const route = findRoute('PATCH', '/api/admin/users/abc');
  const validateBody = bodyValidator('PATCH', route.path);
  for (const body of [{ grantedServices: ['artificial_analysis'] }, { grantedServices: ['unbekannt'] }]) {
    expect(validateBody(body), `openapi.json allows the id pattern in ${JSON.stringify(body)}`).toBe(true);
    const [status] = route.handle({ session: { loggedIn: true, isAdmin: true }, body });
    expect(status, JSON.stringify(body)).toBe(422);
  }
});


test('mock services carry the category their work data status implies', () => {
  for (const service of SERVICES) {
    expect(service.category, service.id).toBe(WORK_DATA_SERVICES.includes(service.id) ? 'work_data' : 'public');
  }
});

test('mock answers the AGALL-109 routes like the backend: 401 logged out, 403 for invitations without admin role', () => {
  const statusOf = (method, path, session, body) =>
    findRoute(method, path).handle({ session: { ...session }, body, password: PASSWORD })[0];
  const loggedOut = { loggedIn: false, isAdmin: false };
  const user = { loggedIn: true, isAdmin: false };
  const admin = { loggedIn: true, isAdmin: true };

  expect(statusOf('GET', '/api/admin/invitations', loggedOut)).toBe(401);
  expect(statusOf('GET', '/api/admin/invitations', user)).toBe(403);
  expect(statusOf('POST', '/api/admin/invitations', user, { email: 'neu@example.com' })).toBe(403);
  expect(statusOf('DELETE', '/api/admin/invitations/abc', user)).toBe(403);
  expect(statusOf('POST', '/api/admin/invitations', admin, { email: 'neu@example.com' })).toBe(201);
  expect(statusOf('POST', '/api/me/password', loggedOut, { currentPassword: 'x', newPassword: PASSWORD })).toBe(401);
  expect(statusOf('POST', '/api/me/delete', loggedOut, { password: 'x' })).toBe(401);
});



test('mock answers invitation links like the backend: 404 for an unknown token, 409 for an existing account', () => {
  const answerOf = (path, body) =>
    findRoute('POST', path).handle({ session: { loggedIn: false, isAdmin: false }, body, password: PASSWORD });
  const accept = (token) => answerOf('/api/auth/invitations/accept', { token, name: 'Neu', password: PASSWORD });

  expect(answerOf('/api/auth/invitations/check', { token: VALID_TOKEN })).toEqual([
    200,
    { email: INVITATION.email, expiresAt: INVITATION.expiresAt },
  ]);
  expect(answerOf('/api/auth/invitations/check', { token: UNKNOWN_TOKEN })[0]).toBe(404);
  expect(accept(UNKNOWN_TOKEN)[0]).toBe(404);
  expect(accept(TAKEN_TOKEN)[0]).toBe(409);
  const [status, me] = accept(VALID_TOKEN);
  expect(status).toBe(201);
  expect(me).toMatchObject({ email: INVITATION.email, name: 'Neu', onboarded: false, isAdmin: false });
});

test('openapi.json has no open registration any more (AGALL-112)', () => {
  expect(openapi.paths['/api/auth/register']).toBeUndefined();
});


test('mock answers password reset like the backend: 429 when limited, 404 for an unknown link, then logged out', () => {
  const answerOf = (path, body, session = { loggedIn: true, isAdmin: false }) =>
    findRoute('POST', path).handle({ session, body, password: PASSWORD });

  expect(answerOf('/api/auth/password-reset', { email: 'niemand@example.com' })).toEqual([202, null]);
  expect(answerOf('/api/auth/password-reset', { email: RATE_LIMITED_EMAIL })[0]).toBe(429);
  expect(answerOf('/api/auth/password-reset/confirm', { token: UNKNOWN_TOKEN, password: PASSWORD })[0]).toBe(404);

  const session = { loggedIn: true, isAdmin: false };
  expect(answerOf('/api/auth/password-reset/confirm', { token: VALID_TOKEN, password: PASSWORD }, session)).toEqual([
    204,
  ]);
  expect(session.loggedIn).toBe(false);
});

test('mock marks only known notifications read, like the backend (AGALL-141)', () => {
  const session = { loggedIn: true, isAdmin: false, notifications: [{ ...WEEKLY_UPDATE }] };
  const read = findRoute('POST', `/api/notifications/${WEEKLY_UPDATE.id}/read`);
  const list = findRoute('GET', '/api/notifications');

  expect(read.handle({ session, path: '/api/notifications/unbekannt/read' })[0]).toBe(404);
  expect(list.handle({ session })[1].unreadCount).toBe(1);
  expect(read.handle({ session, path: `/api/notifications/${WEEKLY_UPDATE.id}/read` })).toEqual([204]);
  expect(list.handle({ session })[1].unreadCount).toBe(0);
});

test('live insights sample with features and try-it prompts matches GET /api/insights (AGALL-165)', () => {
  const validate = answerValidator('GET', '/api/insights', '200');
  expect(validate(LIVE_INSIGHTS_SAMPLE), JSON.stringify(validate.errors)).toBe(true);
  expect(LIVE_INSIGHTS_SAMPLE.features.length).toBeGreaterThan(0);
  expect(LIVE_INSIGHTS_SAMPLE.news.some((n) => n.tryPrompt)).toBe(true);
});
