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

/** Answer PATCH /api/me like the backend: ME with the sent changes applied (the shared mock has no such route). */
async function acceptProfileChanges(page) {
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const changes = route.request().postDataJSON();
    const notifications = { ...ME.notifications, ...changes.notifications };
    return route.fulfill({ json: { ...ME, ...changes, notifications } });
  });
}

const sectionNav = (page) => page.getByRole('navigation', { name: 'Einstellungsbereiche' });
const contextHelp = (page) => page.getByRole('complementary', { name: 'Kontext-Hilfe' });
const saveStatus = (page) => page.getByRole('status').filter({ hasText: /Gespeichert|nicht gespeichert/ });

test('sidebar link opens settings with the sections for a person', async ({ page }) => {
  await mockApi(page);
  await login(page);

  await page.getByRole('link', { name: /Profil & Einstellungen/ }).click();

  await expect(page).toHaveURL(/\/einstellungen\/ueber-dich$/);
  await expect(sectionNav(page).getByRole('link')).toHaveText([
    'Über dich',
    'Impulse & Benachrichtigungen',
    'Datenquellen',
    'Konto',
  ]);
});

test('admin sees the administration section in settings', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.goto('/einstellungen');

  await expect(sectionNav(page).getByRole('link')).toHaveText([
    'Über dich',
    'Impulse & Benachrichtigungen',
    'Datenquellen',
    'Konto',
    'Verwaltung',
  ]);
  await sectionNav(page).getByRole('link', { name: 'Verwaltung' }).click();
  await expect(page.getByRole('region', { name: 'Nutzerverwaltung' })).toBeVisible();
});

test('administration section is closed to a person without admin role', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/verwaltung');

  await expect(page).toHaveURL(/\/einstellungen\/ueber-dich$/);
  await expect(page.getByRole('region', { name: 'Nutzerverwaltung' })).toHaveCount(0);
});

test('old profile and notification addresses land in the matching section', async ({ page }) => {
  await mockApi(page);
  await login(page);

  await page.goto('/profil');
  await expect(page).toHaveURL(/\/einstellungen\/ueber-dich$/);
  await expect(page.getByRole('heading', { name: 'Über dich', level: 2 })).toBeVisible();

  await page.goto('/benachrichtigungen');
  await expect(page).toHaveURL(/\/einstellungen\/benachrichtigungen$/);
  await expect(page.getByRole('heading', { name: 'Impulse & Benachrichtigungen', level: 2 })).toBeVisible();
});

test('context help explains the setting under the mouse', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/ueber-dich');

  await page.getByRole('radiogroup', { name: 'Antwortstil' }).hover();

  const help = contextHelp(page);
  await expect(help.getByRole('heading', { name: 'Antwortstil' })).toBeVisible();
  await expect(help.getByRole('heading', { name: 'Warum fragt SMILE das?' })).toBeVisible();
  await expect(help.getByRole('heading', { name: 'Was ändert sich?' })).toBeVisible();
});

test('context help follows keyboard focus', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/ueber-dich');

  await page.getByRole('radio', { name: 'Führungskraft' }).focus();

  await expect(contextHelp(page).getByRole('heading', { name: 'Rolle' })).toBeVisible();
});

test('changing the answer style saves at once and shows saved', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/ueber-dich');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await page.getByRole('radio', { name: 'Ausführlich' }).click();

  expect((await patch).postDataJSON()).toEqual({ answerStyle: 'detailed' });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
  await expect(page.getByRole('radio', { name: 'Ausführlich' })).toHaveAttribute('aria-checked', 'true');
});

test('failed save shows an error and restores the old value', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 500, json: { detail: 'Speichern fehlgeschlagen.' } })
      : route.fallback(),
  );
  await page.goto('/einstellungen/ueber-dich');

  await page.getByRole('radio', { name: 'Ausführlich' }).click();

  await expect(page.getByRole('alert')).toContainText('Speichern fehlgeschlagen.');
  await expect(page.getByRole('radio', { name: 'Kurz & prägnant' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Ausführlich' })).toHaveAttribute('aria-checked', 'false');
});

test('name is saved when leaving the field', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/ueber-dich');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await page.getByLabel('Dein Name').fill('Robin');
  await page.getByLabel('Dein Name').blur();

  expect((await patch).postDataJSON()).toEqual({ name: 'Robin' });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
});

test('notification rhythm saves at once and planned schedule is coming soon', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/benachrichtigungen');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await page.getByRole('radio', { name: /Einmal täglich/ }).click();

  expect((await patch).postDataJSON()).toEqual({ notifications: { rhythm: 'daily' } });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
  await expect(page.getByRole('group', { name: 'Bald verfügbar' })).toHaveAccessibleDescription(
    'Fokuszeiten, Meldungen pro Tag und die Uhrzeit für dein Wochen-Update festlegen.',
  );
});

test('failed data source switch replaces an earlier saved notice', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.route('**/api/services', (route) =>
    route.fulfill({
      json: [
        { id: 'artificial_analysis', label: 'Artificial Analysis', available: true, granted: true, category: 'public' },
        { id: 'jira', label: 'Jira', available: true, granted: true, category: 'work_data' },
      ],
    }),
  );
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const { enabledServices } = route.request().postDataJSON();
    if (enabledServices.includes('jira')) {
      return route.fulfill({ status: 403, json: { detail: 'Für Jira fehlt dir die Freigabe. Frag einen Admin.' } });
    }
    return route.fulfill({ json: { ...ME, enabledServices } });
  });
  await page.goto('/einstellungen/datenquellen');

  await page.getByRole('switch', { name: 'Artificial Analysis verbinden' }).click();
  await expect(saveStatus(page)).toHaveText('Gespeichert');
  await page.getByRole('switch', { name: 'Jira verbinden' }).click();

  await expect(page.getByRole('alert')).toHaveText('Für Jira fehlt dir die Freigabe. Frag einen Admin.');
  await expect(saveStatus(page)).toHaveCount(0);
});
