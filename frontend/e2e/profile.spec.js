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

const SECTION_TITLES = { datenquellen: 'Datenquellen', verwaltung: 'Verwaltung' };

/** Open a section of the settings page (`datenquellen` or `verwaltung`) of the logged-in user. */
async function openProfile(page, section = 'datenquellen') {
  await page.goto(`/einstellungen/${section}`);
  await expect(page.getByRole('heading', { name: SECTION_TITLES[section], level: 2 })).toBeVisible();
}

/** Switch to another settings section through the section navigation, keeping the app state. */
async function switchSection(page, name) {
  await page.getByRole('navigation', { name: 'Einstellungsbereiche' }).getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
}

/** Log in, then open a section of the settings page. */
async function loginToProfile(page, section) {
  await login(page);
  await openProfile(page, section);
}

/** A GET /api/services answer with Jira granted or not. */
const servicesWithJira = (granted) => [
  {
    id: 'artificial_analysis',
    label: 'Artificial Analysis',
    reads: 'Öffentliche Modellbewertungen',
    available: true,
    granted: true,
    category: 'public',
  },
  { id: 'jira', label: 'Jira', reads: 'Tickets aus deinen Projekten', available: true, granted, category: 'work_data' },
];

/** The admin's own row in the user management list. */
const SELF = { id: ME.id, email: ME.email, name: ME.name, isAdmin: true, grantedServices: [] };
const connectedServices = (page) => page.getByRole('region', { name: 'Datenquellen' });
const userManagement = (page) => page.getByRole('region', { name: 'Personen' });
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

test('services that cannot be loaded show an error and no switches', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.route('**/api/services', (route) => route.fulfill({ status: 500, json: {} }));
  await openProfile(page);

  await expect(page.getByRole('alert')).toHaveText(
    'Dienste konnten nicht geladen werden. Versuch es später noch einmal.',
  );
  await expect(connectedServices(page).getByRole('switch')).toHaveCount(0);
});

test('service the API adds shows its switch without a frontend change', async ({ page }) => {
  await mockApi(page);
  await login(page);
  const wiki = {
    id: 'wiki',
    label: 'Wiki',
    reads: 'Seiten im Wiki',
    available: true,
    granted: true,
    category: 'public',
  };
  await page.route('**/api/services', (route) => route.fulfill({ json: [...servicesWithJira(false), wiki] }));
  await openProfile(page);

  await expect(page.getByRole('switch', { name: 'Wiki verbinden' })).toBeEnabled();
  await expect(connectedServices(page).getByText('Liest: Seiten im Wiki')).toBeVisible();
  await expect(connectedServices(page).getByRole('switch')).toHaveCount(3);
});

test('profile shows a loading state until the services arrive', async ({ page }) => {
  await mockApi(page);
  await login(page);
  let answer;
  const answered = new Promise((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/services', async (route) => {
    await answered;
    await route.fulfill({ json: servicesWithJira(false) });
  });
  await openProfile(page);

  const services = connectedServices(page);
  await expect(services.getByRole('status')).toHaveText('Dienste werden geladen …');
  answer();
  await expect(services.getByRole('switch', { name: 'Jira verbinden' })).toBeVisible();
  await expect(services.getByRole('status')).toHaveCount(0);
});

test('admin granting and revoking for a person sends the full list and shows it', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.route('**/api/admin/users', (route) =>
    route.fulfill({ json: [{ ...ADMIN_USER, grantedServices: ['outlook'] }] }),
  );
  await openProfile(page, 'verwaltung');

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

test('admin grant switches are exactly the work data services from the API', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  const wiki = {
    id: 'wiki',
    label: 'Wiki',
    reads: 'Seiten im Wiki',
    available: true,
    granted: false,
    category: 'work_data',
  };
  await page.route('**/api/services', (route) => route.fulfill({ json: [...servicesWithJira(false), wiki] }));
  await openProfile(page, 'verwaltung');

  const row = userManagement(page).getByRole('row').filter({ hasText: ADMIN_USER.email });
  await expect(row.getByRole('switch')).toHaveCount(3);
  await expect(row.getByRole('switch', { name: 'Jira für Kim freigeben' })).toBeVisible();
  await expect(row.getByRole('switch', { name: 'Wiki für Kim freigeben' })).toBeVisible();
  await expect(row.getByRole('switch', { name: 'Admin-Rolle für Kim' })).toBeVisible();
  await expect(userManagement(page).getByRole('columnheader')).toHaveText([
    'Name',
    'E-Mail',
    'Jira',
    'Wiki',
    'Admin',
    'Aktionen',
  ]);
});

test('admin search filters people by name or email and says when nobody matches', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  const mei = {
    ...ADMIN_USER,
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Jana Meier',
    email: 'jana@example.com',
  };
  const lou = {
    ...ADMIN_USER,
    id: '00000000-0000-0000-0000-000000000004',
    name: 'Lou',
    email: 'lou.MEIsner@example.com',
  };
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: [ADMIN_USER, mei, lou] }));
  await openProfile(page, 'verwaltung');

  const people = userManagement(page);
  const rows = people.getByRole('row').filter({ has: page.getByRole('rowheader') });
  await expect(rows).toHaveCount(3);

  await people.getByLabel('Personen suchen').fill('mei');
  await expect(rows.getByRole('rowheader')).toHaveText(['Jana Meier', 'Lou']);

  await people.getByLabel('Personen suchen').fill('xyz');
  await expect(rows).toHaveCount(0);
  await expect(people.getByText('Keine Person gefunden.')).toBeVisible();

  // "meier jana" spans name and email of Jana Meier but is in neither of them.
  await people.getByLabel('Personen suchen').fill('meier jana');
  await expect(rows).toHaveCount(0);

  await people.getByLabel('Personen suchen').fill('');
  await expect(rows).toHaveCount(3);
});

test('failed grant change shows the error and keeps the switch', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await page.route('**/api/admin/users/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 409, json: { detail: 'Es muss mindestens einen Admin geben.' } })
      : route.fallback(),
  );
  await loginToProfile(page, 'verwaltung');

  const admin = userManagement(page).getByRole('switch', { name: 'Admin-Rolle für Kim' });
  await admin.click();

  await expect(userManagement(page).getByRole('alert')).toHaveText('Es muss mindestens einen Admin geben.');
  await expect(admin).toHaveAttribute('aria-checked', 'false');
});

test('admin deletes an account only after confirming in the dialog', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await loginToProfile(page, 'verwaltung');
  const people = userManagement(page);
  const kim = people.getByRole('rowheader', { name: 'Kim' });
  const dialog = page.getByRole('alertdialog', { name: 'Konto löschen?' });

  await people.getByRole('button', { name: 'Konto von Kim löschen' }).click();
  await expect(dialog).toContainText('Kims Konto wird endgültig gelöscht');
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(kim).toBeVisible();

  await people.getByRole('button', { name: 'Konto von Kim löschen' }).click();
  await dialog.getByRole('button', { name: 'Konto löschen' }).click();

  await expect(dialog).toHaveCount(0);
  await expect(kim).toHaveCount(0);
});

test('own row in the admin table has no delete button', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.route('**/api/admin/users', (route) => route.fulfill({ json: [SELF, ADMIN_USER] }));
  await openProfile(page, 'verwaltung');
  const people = userManagement(page);

  await expect(people.getByRole('button', { name: 'Konto von Kim löschen' })).toBeVisible();
  await expect(people.getByRole('button', { name: /^Konto von .* löschen$/ })).toHaveCount(1);
});

test('refused account deletion shows the backend message below the table and keeps the person', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await page.route('**/api/admin/users/*', (route) =>
    route.request().method() === 'DELETE'
      ? route.fulfill({ status: 409, json: { detail: 'Es muss mindestens einen Admin geben.' } })
      : route.fallback(),
  );
  await loginToProfile(page, 'verwaltung');
  const people = userManagement(page);

  await people.getByRole('button', { name: 'Konto von Kim löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Konto löschen' }).click();

  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(people.getByRole('alert')).toHaveText('Es muss mindestens einen Admin geben.');
  await expect(people.getByRole('rowheader', { name: 'Kim' })).toBeVisible();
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
  await switchSection(page, 'Verwaltung');
  await userManagement(page)
    .getByRole('switch', { name: `Jira für ${ME.name} freigeben` })
    .click();
  await switchSection(page, 'Datenquellen');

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
  await openProfile(page, 'verwaltung');

  await userManagement(page)
    .getByRole('switch', { name: `Admin-Rolle für ${ME.name}` })
    .click();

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
  await page.goto('/einstellungen/verwaltung');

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
  await switchSection(page, 'Verwaltung');
  await userManagement(page)
    .getByRole('switch', { name: `Jira für ${ME.name} freigeben` })
    .click();
  await switchSection(page, 'Datenquellen');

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
  await openProfile(page, 'verwaltung');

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
