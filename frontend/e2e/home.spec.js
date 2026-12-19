import { expect, test } from '@playwright/test';
import { BRIEFING, ME, mockApi } from './mockApi';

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

const briefings = (page) => page.getByRole('region', { name: 'Neu für dich' });

test('home shows briefing cards with source, summary and recommendation', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);

  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'KI-Kompass',
    'Dein Wochen-Update',
    'Neu für dich',
    'Impulse aus deinem Alltag',
    'Welches Modell für welche Aufgabe?',
    'Aktuelle KI-Erkenntnisse',
  ]);
  const card = briefings(page).getByRole('article', { name: BRIEFING.title });
  await expect(card.getByText('Outlook', { exact: true })).toBeVisible();
  await expect(card.getByText(BRIEFING.summary)).toBeVisible();
  await expect(card.getByText(BRIEFING.recommendation)).toBeVisible();

  const why = card.getByRole('button', { name: 'Warum?' });
  await expect(why).toHaveAttribute('aria-expanded', 'false');
  await expect(card.getByText('Methode: Rollen-Prompt')).toBeHidden();
  await why.click();
  await expect(card.getByText('Methode: Rollen-Prompt')).toBeVisible();
});

test('home shows no briefings without a grant for outlook or calendar', async ({ page }) => {
  await mockApi(page);
  const briefingRequests = [];
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === '/api/briefings') briefingRequests.push(response);
  });
  await loginToHome(page);
  await expect(page.getByRole('heading', { name: 'Aktuelle KI-Erkenntnisse' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  await expect(briefings(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Neu für dich' })).toHaveCount(0);
});

test('home shows an appointment card with the calendar as source', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['calendar'] });
  session.briefings = [{ ...BRIEFING, source: 'calendar', title: 'Workshop KI', method: null }];
  await loginToHome(page);

  const card = briefings(page).getByRole('article', { name: 'Workshop KI' });
  await expect(card.getByText('Kalender', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Warum?' })).toHaveCount(0); // nothing to explain
});

test('home shows a new card when the window gets focus again', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.briefings = [];
  await loginToHome(page);
  await expect(page.getByRole('heading', { name: 'Aktuelle KI-Erkenntnisse' })).toBeVisible();
  await expect(briefings(page)).toHaveCount(0);

  session.briefings = [BRIEFING]; // the watcher found a new mail while the page stayed open
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(briefings(page).getByRole('article', { name: BRIEFING.title })).toBeVisible();
});
