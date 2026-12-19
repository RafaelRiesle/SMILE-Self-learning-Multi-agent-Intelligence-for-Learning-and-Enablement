import { expect, test } from '@playwright/test';
import { BRIEFING, ME, WEEKLY_UPDATE, mockApi } from './mockApi';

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
    'Wochenupdate',
    'KI-Kompass',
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

// „Impulse aus deinem Alltag“: real hints on mails and appointments, else the sample cards (AGALL-153).
const impulses = (page) => page.getByRole('region', { name: 'Impulse aus deinem Alltag' });
const sampleCards = (page) => impulses(page).getByRole('article').filter({ hasText: 'Beispiel' });
const SEEN_KEY = `smile.briefingsSeenAt.${ME.id}`;

test('home shows hint cards with source, context, next step and why', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);

  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Wochenupdate',
    'KI-Kompass',
    'Impulse aus deinem Alltag',
    'Welches Modell für welche Aufgabe?',
    'Aktuelle KI-Erkenntnisse',
  ]);
  await expect(
    impulses(page).getByText('Aus Outlook und Kalender · SMILE liest nur, schreibt oder sendet nichts.'),
  ).toBeVisible();
  const card = impulses(page).getByRole('article', { name: BRIEFING.title });
  await expect(card.getByText('Outlook', { exact: true })).toBeVisible();
  await expect(card.getByText(BRIEFING.summary)).toBeVisible();
  await expect(card.getByText('Dein nächster Schritt')).toBeVisible();
  await expect(card.getByText(BRIEFING.recommendation)).toBeVisible();
  await expect(sampleCards(page)).toHaveCount(0);

  const why = card.getByRole('button', { name: 'Warum?' });
  await expect(why).toHaveAttribute('aria-expanded', 'false');
  await expect(card.getByText('Methode: Rollen-Prompt')).toBeHidden();
  await why.click();
  await expect(card.getByText('Methode: Rollen-Prompt')).toBeVisible();
});

test('home shows only the sample impulses without a grant for outlook or calendar', async ({ page }) => {
  await mockApi(page);
  await loginToHome(page);
  await expect(page.getByRole('heading', { name: 'Aktuelle KI-Erkenntnisse' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  await expect(sampleCards(page)).toHaveCount(2);
  await expect(impulses(page).getByRole('article', { name: BRIEFING.title })).toHaveCount(0);
  await expect(impulses(page).getByRole('button', { name: 'Im Chat ausprobieren' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Neu für dich' })).toHaveCount(0);
});

test('home shows an appointment card with the calendar as source', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['calendar'] });
  session.briefings = [{ ...BRIEFING, source: 'calendar', title: 'Workshop KI', method: null }];
  await loginToHome(page);

  const card = impulses(page).getByRole('article', { name: 'Workshop KI' });
  await expect(card.getByText('Kalender', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Warum?' })).toHaveCount(0); // nothing to explain
});

test('hint card opens the chat with the hint as context', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);

  await impulses(page)
    .getByRole('article', { name: BRIEFING.title })
    .getByRole('button', { name: 'Im Chat ausprobieren' })
    .click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole('button', { name: /^Kontext:/ })).toContainText(`Outlook · ${BRIEFING.title}`);
});

test('hints newer than the last look into the bell are counted and marked as new', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);

  await expect(impulses(page).getByText('1 neu', { exact: true })).toBeVisible();
  const card = impulses(page).getByRole('article', { name: BRIEFING.title });
  await expect(card.getByText('neu', { exact: true })).toBeAttached(); // screen reader text of the dot

  await page.evaluate(([key, at]) => localStorage.setItem(key, at), [SEEN_KEY, BRIEFING.createdAt]);
  await page.reload();
  await expect(card).toBeVisible();
  await expect(impulses(page).getByText('1 neu', { exact: true })).toHaveCount(0);
  await expect(card.getByText('neu', { exact: true })).toHaveCount(0);
});

test('fewer than three hints leave room for the „more comes by itself“ tile', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);
  await expect(impulses(page).getByText('Mehr kommt automatisch')).toBeVisible();

  session.briefings = ['1', '2', '3'].map((n) => ({
    ...BRIEFING,
    id: `${BRIEFING.id.slice(0, -1)}${n}`,
    title: `Mail ${n}`,
  }));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(impulses(page).getByRole('article')).toHaveCount(3);
  await expect(impulses(page).getByText('Mehr kommt automatisch')).toHaveCount(0);
});

test('home shows a new card when the window gets focus again', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.briefings = [];
  await loginToHome(page);
  await expect(sampleCards(page)).toHaveCount(2);

  session.briefings = [BRIEFING]; // the watcher found a new mail while the page stayed open
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(impulses(page).getByRole('article', { name: BRIEFING.title })).toBeVisible();
  await expect(sampleCards(page)).toHaveCount(0);
});

// Figma „Wochenupdate“: card with three slides next to the AI compass (AGALL-152).
const weeklyCard = (page) => page.getByRole('region', { name: 'Wochenupdate' });
const slide = (page) => weeklyCard(page).getByTestId('weekly-slide');
const LIVE_INSIGHTS = {
  status: 'ok',
  asOf: '2026-12-16T06:00:00Z',
  message: null,
  models: [
    {
      useCase: 'texts',
      model: 'Live-Modell Text',
      creator: 'Anbieter A',
      highlight: 'Intelligence Index 70',
      description: 'Für Texte.',
      url: null,
    },
  ],
  news: [{ date: '2026-12-15', title: 'Live-Erkenntnis', description: 'Neu bewertet.', url: 'https://example.com/n' }],
};

test('weekly update card pages through its slides with buttons and dots', async ({ page }) => {
  // Monday of KW 52, before the new update: the card names the week of the update it shows (KW 51).
  await page.clock.setFixedTime(new Date('2026-12-21T08:00:00'));
  await mockApi(page, { notifications: [{ ...WEEKLY_UPDATE, read: true }] });
  await loginToHome(page);

  await expect(weeklyCard(page).getByText('KW 51', { exact: true })).toBeVisible();
  await expect(slide(page).getByText('Quelle: Artificial Analysis', { exact: true })).toBeVisible();
  await expect(slide(page)).toHaveAttribute('aria-live', 'polite');
  await expect(slide(page).getByText('1 · Dein Wochen-Update')).toBeVisible();
  await expect(slide(page).getByText('GPT-6.3 Astra von OpenAI: stark, aber langsam.')).toBeVisible();
  const dot = (n) => weeklyCard(page).getByRole('button', { name: `Wochenupdate ${n} anzeigen` });
  await expect(dot(1)).toHaveAttribute('aria-current', 'true');

  await weeklyCard(page).getByRole('button', { name: 'Nächstes Wochenupdate' }).press('Enter');
  await expect(slide(page).getByText('2 · Änderungen bei den KI-Modellen')).toBeVisible();
  await expect(slide(page).getByText('Quelle: Artificial Analysis · Beispieldaten')).toBeVisible();
  await expect(dot(2)).toHaveAttribute('aria-current', 'true');
  await expect(dot(1)).toHaveAttribute('aria-current', 'false');

  await dot(3).press('Enter');
  await expect(slide(page).getByText('3 · Aktuelle KI-Erkenntnisse')).toBeVisible();
  await weeklyCard(page).getByRole('button', { name: 'Nächstes Wochenupdate' }).click();
  await expect(slide(page).getByText('1 · Dein Wochen-Update')).toBeVisible();
  await weeklyCard(page).getByRole('button', { name: 'Vorheriges Wochenupdate' }).click();
  await expect(slide(page).getByText('3 · Aktuelle KI-Erkenntnisse')).toBeVisible();
});

test('weekly update slide opens the chat with the update', async ({ page }) => {
  await mockApi(page, { notifications: [{ ...WEEKLY_UPDATE, read: true }] });
  await loginToHome(page);

  await slide(page)
    .getByRole('button', { name: /Wie geht das\?/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByText(/Dein Wochen-Update vom/)).toBeVisible();
});

test('weekly update without an update points to the update day and shows sample data', async ({ page }) => {
  await mockApi(page);
  await loginToHome(page);

  await expect(weeklyCard(page).getByText(/^KW \d+$/)).toBeVisible();
  await expect(slide(page).getByText(/^Noch kein Wochen-Update\. Es kommt an deinem Update-Tag/)).toBeVisible();
  await expect(slide(page).getByText(/Beispieldaten/)).toHaveCount(0);

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 2 anzeigen' }).click();
  await expect(slide(page).getByText('Quelle: Artificial Analysis · Beispieldaten')).toBeVisible();
  await expect(slide(page).getByText('Claude Sonnet 5.5')).toBeVisible();
  await expect(
    slide(page).getByText('Ausprobieren für Formulierungen, Tonalität und das Überarbeiten von Texten.'),
  ).toBeVisible();
});

test('weekly update shows live models and insights from artificial analysis', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS }));
  await loginToHome(page);

  await expect(weeklyCard(page).getByText(/^KW \d+$/)).toBeVisible();
  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 2 anzeigen' }).click();
  await expect(slide(page).getByText('E-Mails & Texte')).toBeVisible();
  await expect(slide(page).getByText('Live-Modell Text')).toBeVisible();
  await expect(slide(page).getByText('Für Texte.')).toBeVisible();
  await expect(slide(page).getByText('Quelle: Artificial Analysis', { exact: true })).toBeVisible();

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 3 anzeigen' }).click();
  await expect(slide(page).getByText('Live-Erkenntnis')).toBeVisible();
  await expect(slide(page).getByRole('link', { name: /Mehr erfahren/ })).toHaveAttribute(
    'href',
    'https://example.com/n',
  );
});

test('weekly update with two equal points shows both without a key warning', async ({ page }) => {
  const warnings = [];
  page.on('console', (message) => message.text().includes('same key') && warnings.push(message.text()));
  const point = { text: 'Ein Punkt kommt doppelt vor.', why: null };
  await mockApi(page, { notifications: [{ ...WEEKLY_UPDATE, items: [point, point], read: true }] });
  await loginToHome(page);

  await expect(slide(page).getByText(point.text)).toHaveCount(2);
  expect(warnings).toEqual([]);
});
