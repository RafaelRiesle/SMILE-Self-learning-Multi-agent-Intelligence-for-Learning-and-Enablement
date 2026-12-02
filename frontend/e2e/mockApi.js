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
};

const INSIGHTS = { status: 'unavailable', asOf: null, message: null, models: [], news: [] };

/** Route all /api calls of `page` to fixed answers; `password` is the only accepted login password. */
export async function mockApi(page, { password = 'sehr-geheim-123' } = {}) {
  let loggedIn = false;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (status, body) => route.fulfill({ status, json: body });

    if (path === '/api/me') return loggedIn ? json(200, ME) : json(401, { detail: 'Nicht angemeldet.' });
    if (path === '/api/auth/login') {
      if (request.postDataJSON().password !== password) {
        return json(401, { detail: 'E-Mail oder Passwort ist falsch.' });
      }
      loggedIn = true;
      return json(200, ME);
    }
    if (path === '/api/insights') return json(200, INSIGHTS);
    if (path === '/api/services' || path === '/api/conversations') return json(200, []);
    return json(404, { detail: `Not mocked: ${request.method()} ${path}` });
  });
}
