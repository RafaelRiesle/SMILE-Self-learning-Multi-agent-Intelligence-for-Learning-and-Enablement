import { expect, test } from '@playwright/test';
import { ME, mockApi } from './mockApi';

/** Log in through the form and land on the Home page. */
async function loginToHome(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test('home shows all modules in the configured order', async ({ page }) => {
  await mockApi(page);
  const unknownModules = [];
  page.on('console', (msg) => {
    if (msg.text().includes('unknown module ID')) unknownModules.push(msg.text());
  });
  await loginToHome(page);

  await expect(page.getByRole('heading', { level: 2, name: `Hallo ${ME.name}.` })).toBeVisible();
  const headings = page.getByRole('heading', { level: 3 });
  await expect(headings).toHaveText([
    'KI-Kompass',
    'Dein Wochen-Update',
    'Impulse aus deinem Alltag',
    'Welches Modell für welche Aufgabe?',
    'Aktuelle KI-Erkenntnisse',
  ]);
  expect(unknownModules).toEqual([]);
});

test('home with models and news loads insights only once', async ({ page }) => {
  await mockApi(page);
  const insightRequests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/insights') insightRequests.push(request);
  });

  await loginToHome(page);
  await expect(page.getByRole('heading', { name: 'Welches Modell für welche Aufgabe?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aktuelle KI-Erkenntnisse' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  expect(insightRequests).toHaveLength(1);
});

test('impulse module opens the data sources dialog', async ({ page }) => {
  await mockApi(page);
  await loginToHome(page);

  await page.getByRole('button', { name: 'Datenquellen & Leserechte' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
