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
import { ME, MOCK_ROUTES, findRoute, matchesTemplate } from './mockApi';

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

// Request bodies every entry with a documented request body is called with (good and bad case).
const SAMPLE_BODIES = {
  'POST /api/auth/login': [
    { email: ME.email, password: PASSWORD },
    { email: ME.email, password: 'falsches-passwort' },
  ],
  'PATCH /api/admin/users/{user_id}': [{ grantedServices: ['jira', 'confluence'] }, { isAdmin: true }],
};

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

    for (const loggedIn of [false, true]) {
      for (const body of bodies) {
        const [status, answer] = entry.handle({ session: { loggedIn }, body, password: PASSWORD });
        const where = `${name} (loggedIn=${loggedIn}, body=${JSON.stringify(body)}) answered ${status}`;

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
          expect(validateError(answer), `${where}: ${ajv.errorsText(validateError.errors)}`).toBe(true);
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
