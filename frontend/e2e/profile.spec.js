import { expect, test } from '@playwright/test';
import { ADMIN_USER, ME, mockApi } from './mockApi';

/** Log in through the form and land on the Home page. */
async function login(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Open the profile page of the logged-in user. */
async function openProfile(page) {
  await page.goto('/profil');
  await expect(page.getByRole('heading', { name: 'Dein Profil' })).toBeVisible();
}

/** Log in, then open the profile page. */
async function loginToProfile(page) {
  await login(page);
  await openProfile(page);
}

/** A GET /api/services answer with Jira granted or not. */
const servicesWithJira = (granted) => [
  { id: 'artificial_analysis', label: 'Artificial Analysis', available: true, granted: true, category: 'public' },
  { id: 'jira', label: 'Jira', available: true, granted, category: 'work_data' },
];

/** The admin's own row in the user management list. */
const SELF = { id: ME.id, email: ME.email, name: ME.name, isAdmin: true, grantedServices: [] };

const userManagement = (page) => page.getByRole('region', { name: 'Nutzerverwaltung' });
const LOCK_HINT = 'Von einem Admin freizuschalten';

test('profile without admin role hides user management and loads no users', async ({ page }) => {
  await mockApi(page);
  const adminRequests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/admin/')) adminRequests.push(request);
  });

  await loginToProfile(page);
  await expect(page.getByRole('switch', { name: 'Jira verbinden' })).toHaveAccessibleDescription(LOCK_HINT);
  await page.waitForLoadState('networkidle');

  await expect(userManagement(page)).toHaveCount(0);
  expect(adminRequests).toEqual([]);
});

test('service without grant is locked with admin hint', async ({ page }) => {
  await mockApi(page);
  await loginToProfile(page);

  const jira = page.getByRole('switch', { name: 'Jira verbinden' });
  await expect(jira).toHaveAccessibleDescription(LOCK_HINT);
  await expect(jira).toBeDisabled();
  await expect(jira).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('switch', { name: 'Artificial Analysis verbinden' })).toBeEnabled();
});

test('work data stays locked when grants cannot be loaded', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.route('**/api/services', (route) => route.fulfill({ status: 500, json: {} }));
  await openProfile(page);

  await expect(page.getByRole('alert')).toHaveText('Freigaben konnten nicht geladen werden. Arbeitsdaten bleiben gesperrt.');
  await expect(page.getByRole('switch', { name: 'Jira verbinden' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Artificial Analysis verbinden' })).toBeEnabled();
});

test('admin granting and revoking for a person sends the full list and shows it', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.route('**/api/admin/users', (route) =>
    route.fulfill({ json: [{ ...ADMIN_USER, grantedServices: ['outlook'] }] }),
  );
  await openProfile(page);

  const outlook = userManagement(page).getByRole('switch', { name: 'Outlook für Kim freigeben' });
  const jira = userManagement(page).getByRole('switch', { name: 'Jira für Kim freigeben' });
  await expect(outlook).toHaveAttribute('aria-checked', 'true');
  await expect(jira).toHaveAttribute('aria-checked', 'false');
  const nextPatch = () => page.waitForRequest((request) => request.method() === 'PATCH');

  let patch = nextPatch();
  await jira.click();
  let request = await patch;
  expect(new URL(request.url()).pathname).toBe(`/api/admin/users/${ADMIN_USER.id}`);
  expect(request.postDataJSON()).toEqual({ grantedServices: ['outlook', 'jira'] });
  await expect(jira).toHaveAttribute('aria-checked', 'true');
  await expect(outlook).toHaveAttribute('aria-checked', 'true');

  patch = nextPatch();
  await outlook.click();
  request = await patch;
  expect(request.postDataJSON()).toEqual({ grantedServices: ['jira'] });
  await expect(outlook).toHaveAttribute('aria-checked', 'false');
  await expect(jira).toHaveAttribute('aria-checked', 'true');
});

test('failed grant change shows the error and keeps the switch', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await page.route('**/api/admin/users/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 409, json: { detail: 'Es muss mindestens einen Admin geben.' } })
      : route.fallback(),
  );
  await loginToProfile(page);

  const admin = userManagement(page).getByRole('switch', { name: 'Admin-Rolle für Kim' });
  await admin.click();

  await expect(userManagement(page).getByRole('alert')).toHaveText('Es muss mindestens einen Admin geben.');
  await expect(admin).toHaveAttribute('aria-checked', 'false');
});

test('admin granting jira to themselves unlocks their own jira switch', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  let granted = false;
  await page.route('**/api/services', (route) => route.fulfill({ json: servicesWithJira(granted) }));
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: [SELF] }));
  await page.route(`**/api/admin/users/${ME.id}`, (route) => {
    granted = true;
    return route.fulfill({ json: { ...SELF, grantedServices: ['jira'] } });
  });
  await openProfile(page);

  const ownJira = page.getByRole('switch', { name: 'Jira verbinden' });
  await expect(ownJira).toHaveAccessibleDescription(LOCK_HINT);
  await userManagement(page).getByRole('switch', { name: `Jira für ${ME.name} freigeben` }).click();

  await expect(ownJira).toBeEnabled();
  await expect(ownJira).toHaveAttribute('aria-checked', 'false');
});

test('admin removing own admin role hides user management', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  let demoted = false;
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { ...ME, isAdmin: !demoted } }) : route.fallback(),
  );
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: [SELF] }));
  await page.route(`**/api/admin/users/${ME.id}`, (route) => {
    demoted = true;
    return route.fulfill({ json: { ...SELF, isAdmin: false } });
  });
  await openProfile(page);

  await userManagement(page).getByRole('switch', { name: `Admin-Rolle für ${ME.name}` }).click();

  await expect(userManagement(page)).toHaveCount(0);
});

test('admin demoted by someone else loses user management on the next 403', async ({ page }) => {
  await mockApi(page);
  await login(page);
  // The page still believes it is an admin until the backend rejects an admin request.
  let rejected = false;
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { ...ME, isAdmin: !rejected } }) : route.fallback(),
  );
  await page.route('**/api/admin/users', (route) => {
    rejected = true;
    return route.fulfill({ status: 403, json: { detail: 'Nur für Admins.' } });
  });
  await openProfile(page);

  await expect.poll(() => rejected).toBe(true);
  await expect(userManagement(page)).toHaveCount(0);
});

test('service rejected by the backend shows the error and locks the switch', async ({ page }) => {
  await mockApi(page);
  await login(page);
  let revoked = false;
  await page.route('**/api/services', (route) => route.fulfill({ json: servicesWithJira(!revoked) }));
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    revoked = true;
    return route.fulfill({ status: 403, json: { detail: 'Für Jira fehlt dir die Freigabe. Frag einen Admin.' } });
  });
  await openProfile(page);

  const jira = page.getByRole('switch', { name: 'Jira verbinden' });
  await expect(jira).toBeEnabled();
  await jira.click();

  await expect(page.getByRole('alert')).toHaveText('Für Jira fehlt dir die Freigabe. Frag einen Admin.');
  await expect(jira).toHaveAccessibleDescription(LOCK_HINT);
  await expect(jira).toBeDisabled();
  await expect(jira).toHaveAttribute('aria-checked', 'false');
});

test('failed service reload after a rejected switch locks work data', async ({ page }) => {
  await mockApi(page);
  await login(page);
  let rejected = false;
  await page.route('**/api/services', (route) =>
    rejected
      ? route.fulfill({ status: 500, json: { detail: 'Interner Fehler.' } })
      : route.fulfill({ json: servicesWithJira(true) }),
  );
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    rejected = true;
    return route.fulfill({ status: 403, json: { detail: 'Für Jira fehlt dir die Freigabe. Frag einen Admin.' } });
  });
  await openProfile(page);

  const jira = page.getByRole('switch', { name: 'Jira verbinden' });
  await expect(jira).toBeEnabled();
  await jira.click();

  await expect(page.getByText('Freigaben konnten nicht geladen werden. Arbeitsdaten bleiben gesperrt.')).toBeVisible();
  await expect(jira).toBeDisabled();
});

test('own grant change clears an earlier switch error', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  const denied = 'Für Jira fehlt dir die Freigabe. Frag einen Admin.';
  let granted = true;
  await page.route('**/api/services', (route) => route.fulfill({ json: servicesWithJira(granted) }));
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    granted = false;
    return route.fulfill({ status: 403, json: { detail: denied } });
  });
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: [SELF] }));
  await page.route(`**/api/admin/users/${ME.id}`, (route) => {
    granted = true;
    return route.fulfill({ json: { ...SELF, grantedServices: ['jira'] } });
  });
  await openProfile(page);

  const jira = page.getByRole('switch', { name: 'Jira verbinden' });
  await jira.click();
  await expect(page.getByText(denied)).toBeVisible();
  await userManagement(page).getByRole('switch', { name: `Jira für ${ME.name} freigeben` }).click();

  await expect(jira).toBeEnabled();
  await expect(page.getByText(denied)).toHaveCount(0);
});

test('admin demoted by someone else loses user management when a change is rejected', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  let rejected = false;
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { ...ME, isAdmin: !rejected } }) : route.fallback(),
  );
  await page.route('**/api/admin/users/*', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    rejected = true;
    return route.fulfill({ status: 403, json: { detail: 'Nur für Admins.' } });
  });
  await openProfile(page);

  await userManagement(page).getByRole('switch', { name: 'Admin-Rolle für Kim' }).click();

  await expect(userManagement(page)).toHaveCount(0);
});

test('service switches stay disabled until the running change is answered', async ({ page }) => {
  await mockApi(page);
  await login(page);
  let answer;
  const answered = new Promise((resolve) => (answer = resolve));
  await page.route('**/api/me', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    await answered;
    return route.fallback();
  });
  await openProfile(page);

  const switchAa = page.getByRole('switch', { name: 'Artificial Analysis verbinden' });
  await switchAa.click();
  await expect(switchAa).toBeDisabled();
  answer();
  await expect(switchAa).toBeEnabled();
});
