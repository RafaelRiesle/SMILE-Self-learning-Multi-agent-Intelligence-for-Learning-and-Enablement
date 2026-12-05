import { expect, test } from '@playwright/test';
import { ME, mockApi } from './mockApi';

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

const userManagement = (page) => page.getByRole('region', { name: 'Nutzerverwaltung' });

test('profile without admin role hides user management and loads no users', async ({ page }) => {
  await mockApi(page);
  const adminRequests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/admin/')) adminRequests.push(request);
  });

  await loginToProfile(page);
  await expect(page.getByRole('switch', { name: 'Jira verbinden' })).toBeDisabled();
  await page.waitForLoadState('networkidle');

  await expect(userManagement(page)).toHaveCount(0);
  expect(adminRequests).toEqual([]);
});

test('service without grant is locked with admin hint', async ({ page }) => {
  await mockApi(page);
  await loginToProfile(page);

  const jira = page.getByRole('switch', { name: 'Jira verbinden' });
  await expect(jira).toBeDisabled();
  await expect(jira).toHaveAttribute('aria-checked', 'false');
  await expect(jira).toHaveAccessibleDescription('Von einem Admin freizuschalten');
  await expect(page.getByRole('switch', { name: 'Artificial Analysis verbinden' })).toBeEnabled();
});

test('admin granting jira to a person sends the full list and shows it on', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await loginToProfile(page);

  const jira = userManagement(page).getByRole('switch', { name: 'Jira für Kim freigeben' });
  await expect(jira).toHaveAttribute('aria-checked', 'false');

  const patch = page.waitForRequest(
    (request) => request.method() === 'PATCH' && request.url().includes('/api/admin/users/'),
  );
  await jira.click();

  expect((await patch).postDataJSON()).toEqual({ grantedServices: ['jira'] });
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

test('admin removing own admin role hides user management', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  const self = { id: ME.id, email: ME.email, name: ME.name, isAdmin: true, grantedServices: [] };
  let demoted = false;
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { ...ME, isAdmin: !demoted } }) : route.fallback(),
  );
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: [self] }));
  await page.route(`**/api/admin/users/${ME.id}`, (route) => {
    demoted = true;
    return route.fulfill({ json: { ...self, isAdmin: false } });
  });
  await openProfile(page);

  await userManagement(page).getByRole('switch', { name: `Admin-Rolle für ${ME.name}` }).click();

  await expect(userManagement(page)).toHaveCount(0);
});

test('service rejected by the backend shows the error', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 403, json: { detail: 'Für Artificial Analysis fehlt dir die Freigabe. Frag einen Admin.' } })
      : route.fallback(),
  );
  await loginToProfile(page);

  const service = page.getByRole('switch', { name: 'Artificial Analysis verbinden' });
  await service.click();

  await expect(page.getByRole('alert')).toHaveText('Für Artificial Analysis fehlt dir die Freigabe. Frag einen Admin.');
  await expect(service).toHaveAttribute('aria-checked', 'false');
});
