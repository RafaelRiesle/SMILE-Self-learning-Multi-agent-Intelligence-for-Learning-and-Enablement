import { expect, test } from '@playwright/test';
import { BRIEFING, LIVE_INSIGHTS_SAMPLE, ME, WEEKLY_UPDATE, mockApi } from './mockApi';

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
  await expect(headings).toHaveText(['Wochenupdate', 'KI-Kompass', 'Impulse aus deinem Alltag']);
  expect(unknownModules).toEqual([]);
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

test('hints newer than the last visit of home are counted and marked as new', async ({ page }) => {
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

/** Return `count` hints with their own ids and titles, newest first. */
const hintsOf = (count) =>
  Array.from({ length: count }, (_, i) => ({
    ...BRIEFING,
    id: `${BRIEFING.id.slice(0, -2)}${String(i + 10)}`,
    title: `Mail ${i + 1}`,
  }));

test('one hint shows no arrows and says that new ones appear by themselves', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);

  await expect(impulses(page).getByRole('article')).toHaveCount(1);
  await expect(impulses(page).getByText(/Neue Impulse erscheinen hier automatisch\.$/)).toBeVisible();
  await expect(impulses(page).getByRole('button', { name: 'Nächste Impulse' })).toHaveCount(0);
  await expect(impulses(page).getByText('Mehr kommt automatisch')).toHaveCount(0);
});

test('more hints than fit stay in one row that the arrows move', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.briefings = hintsOf(5);
  await loginToHome(page);

  await expect(impulses(page).getByRole('article')).toHaveCount(5);
  await expect(impulses(page).getByText(/1–3 von 5$/)).toBeVisible();
  const previous = impulses(page).getByRole('button', { name: 'Vorherige Impulse' });
  const next = impulses(page).getByRole('button', { name: 'Nächste Impulse' });
  await expect(previous).toBeDisabled();
  await expect(impulses(page).getByRole('article', { name: 'Mail 5' })).not.toBeInViewport();

  await next.click();
  await expect(impulses(page).getByText(/3–5 von 5$/)).toBeVisible();
  await expect(impulses(page).getByRole('article', { name: 'Mail 5' })).toBeInViewport();
  await expect(next).toBeDisabled();
  await previous.click();
  await expect(impulses(page).getByText(/1–3 von 5$/)).toBeVisible();
});

test('a narrow screen shows one hint at a time and names its position', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.briefings = hintsOf(5);
  await loginToHome(page);

  await expect(impulses(page).getByText(/Impuls 1 von 5$/)).toBeVisible();
});

test('a hidden hint stays hidden after a reload and can be brought back at once', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.briefings = hintsOf(2);
  await loginToHome(page);

  await impulses(page).getByRole('button', { name: 'Mail 1 ausblenden' }).click();
  await expect(impulses(page).getByRole('article', { name: 'Mail 1' })).toHaveCount(0);
  const undo = page.getByRole('status').filter({ hasText: '„Mail 1“ ausgeblendet' });
  await undo.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(impulses(page).getByRole('article', { name: 'Mail 1' })).toBeVisible();

  await impulses(page).getByRole('button', { name: 'Mail 1 ausblenden' }).click();
  await expect(impulses(page).getByText('1 neu', { exact: true })).toBeVisible(); // only the visible hint counts
  await page.reload();
  await expect(impulses(page).getByRole('article', { name: 'Mail 2' })).toBeVisible();
  await expect(impulses(page).getByRole('article', { name: 'Mail 1' })).toHaveCount(0);
});

test('hiding every hint leaves a short note instead of the sample cards', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await loginToHome(page);

  await impulses(page)
    .getByRole('button', { name: `${BRIEFING.title} ausblenden` })
    .click();
  await expect(impulses(page).getByText('Alle Impulse ausgeblendet. Neue erscheinen hier automatisch.')).toBeVisible();
  await expect(sampleCards(page)).toHaveCount(0);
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

// One time format for hints on Home: today, yesterday or weekday with date (AGALL-154).
test.describe('hint times', () => {
  test.use({ timezoneId: 'Europe/Berlin' });

  test('hints say today, yesterday or the date', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-19T21:00:00+01:00'));
    const session = await mockApi(page, { grantedServices: ['outlook'] });
    session.briefings = [
      { ...BRIEFING, id: '00000000-0000-0000-0000-000000000031', title: 'Mail A', occurredAt: '2026-12-19T18:42:00Z' },
      { ...BRIEFING, id: '00000000-0000-0000-0000-000000000032', title: 'Mail B', occurredAt: '2026-12-18T18:42:00Z' },
      { ...BRIEFING, id: '00000000-0000-0000-0000-000000000033', title: 'Mail C', occurredAt: '2026-12-11T18:42:00Z' },
    ];
    await loginToHome(page);

    const card = (title) => impulses(page).getByRole('article', { name: title });
    await expect(card('Mail A')).toContainText('Heute, 19:42');
    await expect(card('Mail B')).toContainText('Gestern, 19:42');
    await expect(card('Mail C')).toContainText('Fr. 11.12., 19:42');
  });
});

// KI-Kompass: count with the right grammar, card only as tall as its content (AGALL-154).
const compass = (page) => page.getByRole('region', { name: 'KI-Kompass' });

test('ai compass says one method in the singular and stays as tall as its content', async ({ page }) => {
  const session = await mockApi(page);
  session.account = { appliedMethodsThisWeek: 1 };
  await loginToHome(page);

  await expect(compass(page).getByText('Methode angewendet', { exact: true })).toBeVisible();
  const compassBox = await compass(page).boundingBox();
  const weeklyBox = await page.getByRole('region', { name: 'Wochenupdate' }).boundingBox();
  expect(compassBox.height).toBeLessThan(weeklyBox.height);
});

for (const count of [0, 2]) {
  test(`ai compass says methods in the plural for ${count}`, async ({ page }) => {
    const session = await mockApi(page);
    session.account = { appliedMethodsThisWeek: count };
    await loginToHome(page);

    await expect(compass(page).getByText(String(count), { exact: true })).toBeVisible();
    await expect(compass(page).getByText('Methoden angewendet', { exact: true })).toBeVisible();
  });
}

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
  await expect(slide(page).getByText('2 · Neu in Microsoft 365')).toBeVisible();
  await expect(slide(page).getByText('Quelle: Microsoft Learn · Beispieldaten')).toBeVisible();
  await expect(dot(2)).toHaveAttribute('aria-current', 'true');
  await expect(dot(1)).toHaveAttribute('aria-current', 'false');

  await dot(3).press('Enter');
  await expect(slide(page).getByText('3 · Neu bei KI-Modellen')).toBeVisible();
  await weeklyCard(page).getByRole('button', { name: 'Nächstes Wochenupdate' }).click();
  await expect(slide(page).getByText('1 · Dein Wochen-Update')).toBeVisible();
  await weeklyCard(page).getByRole('button', { name: 'Vorheriges Wochenupdate' }).click();
  await expect(slide(page).getByText('3 · Neu bei KI-Modellen')).toBeVisible();
});

test('weekly update slide has one chat button that opens the update and marks it read', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await loginToHome(page);

  await expect(slide(page).getByText(WEEKLY_UPDATE.items[0].text)).toBeVisible();
  await expect(slide(page).getByRole('button')).toHaveCount(1); // no action per point (AGALL-154)
  await expect(slide(page).getByRole('link')).toHaveCount(0);
  await slide(page).getByRole('button', { name: 'Im Chat besprechen' }).click();

  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByText(/Dein Wochen-Update vom/)).toBeVisible();
  expect(session.notifications[0].read).toBe(true);
});

const [LIVE_FEATURE] = LIVE_INSIGHTS_SAMPLE.features;
const [LIVE_NEWS] = LIVE_INSIGHTS_SAMPLE.news;

test('microsoft slide shows product, title, benefit and how to try each feature', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS_SAMPLE }));
  await loginToHome(page);

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 2 anzeigen' }).click();
  await expect(slide(page).getByText('2 · Neu in Microsoft 365')).toBeVisible();
  await expect(slide(page).getByText('Quelle: Microsoft Learn', { exact: true })).toBeVisible();
  const entry = slide(page).getByTestId('weekly-entry').first();
  await expect(entry.getByText('Teams', { exact: true })).toBeVisible();
  await expect(entry.getByText(LIVE_FEATURE.title, { exact: true })).toBeVisible();
  await expect(entry.getByText(LIVE_FEATURE.benefit, { exact: true })).toBeVisible();
  await expect(entry.getByText(`So probierst du es aus: „${LIVE_FEATURE.tryPrompt}“`)).toBeVisible();
  await expect(slide(page).getByTestId('weekly-entry')).toHaveCount(LIVE_INSIGHTS_SAMPLE.features.length);
});

test('trying a feature opens a new chat and sends its question once', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS_SAMPLE }));
  const sent = await routeChat(page);
  await loginToHome(page);

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 2 anzeigen' }).click();
  await slide(page).getByTestId('weekly-entry').first().getByRole('button', { name: 'Im Chat ausprobieren' }).click();

  await expect(page.getByText(HERO_ANSWER.text)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${HERO_ANSWER.conversationId}$`));
  expect(sent).toEqual([LIVE_FEATURE.tryPrompt]);
});

test('trying an ai insight opens a new chat and sends its question once', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS_SAMPLE }));
  const sent = await routeChat(page);
  await loginToHome(page);

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 3 anzeigen' }).click();
  await slide(page).getByRole('button', { name: 'Im Chat ausprobieren' }).click();

  await expect(page.getByText(HERO_ANSWER.text)).toBeVisible();
  expect(sent).toEqual([LIVE_NEWS.tryPrompt]);
});

test('an entry without a question links its source through "Mehr erfahren"', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS }));
  await loginToHome(page);

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 3 anzeigen' }).click();
  await expect(slide(page).getByRole('button')).toHaveCount(0);
  const link = slide(page).getByRole('link', { name: /Mehr erfahren/ });
  await expect(link).toHaveAttribute('href', 'https://example.com/n');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(slide(page).getByText(/So probierst du es aus/)).toHaveCount(0);
});

test('ai slide is called "Neu bei KI-Modellen" and shows no model list any more', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS }));
  await loginToHome(page);

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 3 anzeigen' }).click();
  await expect(slide(page).getByText('3 · Neu bei KI-Modellen')).toBeVisible();
  await expect(weeklyCard(page).getByText('Live-Modell Text')).toHaveCount(0);
  await expect(weeklyCard(page).getByText('E-Mails & Texte')).toHaveCount(0);
  await expect(weeklyCard(page).getByText(/Änderungen bei den KI-Modellen/)).toHaveCount(0);
});

test('all weekly slides share one background and the card keeps its height', async ({ page }) => {
  await mockApi(page, { notifications: [{ ...WEEKLY_UPDATE, read: true }] });
  await loginToHome(page);

  const akzentSubtle = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.background = 'var(--color-akzent-subtle)';
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  });
  const heights = [];
  for (const n of [1, 2, 3]) {
    await weeklyCard(page)
      .getByRole('button', { name: `Wochenupdate ${n} anzeigen` })
      .click();
    await expect(slide(page).getByText(new RegExp(`^${n} · `))).toBeVisible();
    expect(await slide(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(akzentSubtle);
    heights.push((await weeklyCard(page).boundingBox()).height);
  }
  expect(new Set(heights).size).toBe(1);
});

test('every weekly entry shows a label, a title and its benefit', async ({ page }) => {
  await mockApi(page, { notifications: [{ ...WEEKLY_UPDATE, read: true }] });
  await loginToHome(page);
  const entry = (n) => slide(page).getByTestId('weekly-entry').nth(n);

  await expect(entry(0).getByText('Punkt 1', { exact: true })).toBeVisible();
  await expect(entry(0).getByText(WEEKLY_UPDATE.items[0].text)).toBeVisible();

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 2 anzeigen' }).click();
  await expect(entry(0).getByText('Teams', { exact: true })).toBeVisible();
  await expect(entry(0).getByText('Copilot fasst lange Chats zusammen', { exact: true })).toBeVisible();
  await expect(entry(0).getByText('Nach dem Urlaub weißt du in einer Minute, was besprochen wurde.')).toBeVisible();

  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 3 anzeigen' }).click();
  await expect(entry(0).getByText('15. Dez.', { exact: true })).toBeVisible();
  await expect(entry(0).getByText('Lange PDFs zuverlässiger zusammenfassen', { exact: true })).toBeVisible();
});

test('weekly update without an update points to the update day and shows sample data', async ({ page }) => {
  await mockApi(page);
  await loginToHome(page);

  await expect(weeklyCard(page).getByText(/^KW \d+$/)).toBeVisible();
  await expect(slide(page).getByText(/^Noch kein Wochen-Update\. Es kommt an deinem Update-Tag/)).toBeVisible();
  await expect(slide(page).getByText(/Beispieldaten/)).toHaveCount(0);

  // features is empty in the default mock, so the Microsoft slide shows its samples (AGALL-167).
  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 2 anzeigen' }).click();
  await expect(slide(page).getByText('Quelle: Microsoft Learn · Beispieldaten')).toBeVisible();
  await expect(slide(page).getByText('Copilot fasst lange Chats zusammen')).toBeVisible();
  await expect(slide(page).getByRole('button', { name: 'Im Chat ausprobieren' })).toHaveCount(3);
});

test('weekly update shows live insights from artificial analysis', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/insights', (route) => route.fulfill({ json: LIVE_INSIGHTS_SAMPLE }));
  await loginToHome(page);

  await expect(weeklyCard(page).getByText(/^KW \d+$/)).toBeVisible();
  await weeklyCard(page).getByRole('button', { name: 'Wochenupdate 3 anzeigen' }).click();
  await expect(slide(page).getByText('Quelle: Artificial Analysis', { exact: true })).toBeVisible();
  await expect(slide(page).getByText(LIVE_NEWS.title)).toBeVisible();
  await expect(slide(page).getByText('20. Dez.', { exact: true })).toBeVisible();
  await expect(slide(page).getByText(`So probierst du es aus: „${LIVE_NEWS.tryPrompt}“`)).toBeVisible();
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

// Hero at the top of Home (AGALL-162): ask SMILE, two suggestions, continue the newest conversation.
const hero = (page) => page.getByRole('region', { name: `Hallo ${ME.name}.` });
const HERO_ANSWER = {
  text: 'Probier einen Rollen-Prompt.',
  why: 'Eine klare Rolle gibt dem Modell Orientierung.',
  method: 'Rollen-Prompt',
  recommendedModel: 'Claude Sonnet 5.5',
  activeServices: [],
  conversationId: '00000000-0000-0000-0000-000000000099',
};

/** Answer POST /api/chat with HERO_ANSWER and collect the sent messages. */
async function routeChat(page) {
  const sent = [];
  await page.route('**/api/chat', (route) => {
    sent.push(route.request().postDataJSON().message);
    return route.fulfill({ json: HERO_ANSWER });
  });
  return sent;
}

test('hero greets and offers a question field with the ask button', async ({ page }) => {
  await mockApi(page);
  await loginToHome(page);

  await expect(hero(page).getByText('Was möchtest du heute mit KI ausprobieren?')).toBeVisible();
  const field = hero(page).getByLabel('Frage an SMILE');
  await expect(field).toHaveAttribute(
    'placeholder',
    'Frag SMILE, z. B. „Wie fasse ich ein Meeting mit Copilot zusammen?“',
  );
  await expect(hero(page).getByRole('button', { name: 'Fragen' })).toBeVisible();
});

test('asking in the hero opens a new chat and sends the question once', async ({ page }) => {
  await mockApi(page);
  const sent = await routeChat(page);
  await loginToHome(page);

  await hero(page).getByLabel('Frage an SMILE').fill('Wie schreibe ich einen guten Prompt?');
  await hero(page).getByRole('button', { name: 'Fragen' }).click();

  await expect(page.getByText(HERO_ANSWER.text)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${HERO_ANSWER.conversationId}$`));
  expect(sent).toEqual(['Wie schreibe ich einen guten Prompt?']);
});

test('pressing Enter in the hero field sends the question too', async ({ page }) => {
  await mockApi(page);
  const sent = await routeChat(page);
  await loginToHome(page);

  await hero(page).getByLabel('Frage an SMILE').fill('Was ist ein Rollen-Prompt?');
  await hero(page).getByLabel('Frage an SMILE').press('Enter');

  await expect(page.getByText(HERO_ANSWER.text)).toBeVisible();
  expect(sent).toEqual(['Was ist ein Rollen-Prompt?']);
});

test('asking with an empty field opens an empty chat without sending', async ({ page }) => {
  await mockApi(page);
  const sent = await routeChat(page);
  await loginToHome(page);

  await hero(page).getByRole('button', { name: 'Fragen' }).click();

  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole('heading', { name: 'Wo könntest du KI heute ausprobieren?' })).toBeVisible();
  expect(sent).toEqual([]);
});

for (const suggestion of ['Wie fasse ich ein Meeting zusammen?', 'Was ist neu in Copilot?']) {
  test(`suggestion "${suggestion}" sends exactly its text`, async ({ page }) => {
    await mockApi(page);
    const sent = await routeChat(page);
    await loginToHome(page);

    await hero(page).getByRole('button', { name: suggestion }).click();

    await expect(page.getByText(HERO_ANSWER.text)).toBeVisible();
    expect(sent).toEqual([suggestion]);
  });
}

test('hero continues the newest conversation', async ({ page }) => {
  await mockApi(page);
  await page.route(
    (url) => url.pathname === '/api/conversations',
    (route) =>
      route.fulfill({
        json: [
          {
            id: '00000000-0000-0000-0000-000000000101',
            title: 'Kundenmail formulieren',
            scenario: null,
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
  );
  await loginToHome(page);

  const resume = hero(page).getByRole('link', { name: /Weiter, wo du aufgehört hast/ });
  await expect(resume).toContainText('Kundenmail formulieren');
  await resume.click();

  await expect(page).toHaveURL(/\/chat\/verlauf\/00000000-0000-0000-0000-000000000101$/);
});

test('hero shows no resume entry without conversations or when they cannot be loaded', async ({ page }) => {
  await mockApi(page);
  await loginToHome(page);
  await expect(hero(page).getByRole('button', { name: 'Fragen' })).toBeVisible();
  await expect(hero(page).getByText('Weiter, wo du aufgehört hast')).toHaveCount(0);

  await page.route(
    (url) => url.pathname === '/api/conversations',
    (route) => route.fulfill({ status: 500, json: { detail: 'kaputt' } }),
  );
  await page.reload();
  await expect(hero(page).getByRole('button', { name: 'Fragen' })).toBeVisible();
  await expect(hero(page).getByText('Weiter, wo du aufgehört hast')).toHaveCount(0);
});

test('reloading the chat while the answer is pending does not send the question again', async ({ page }) => {
  await mockApi(page);
  const sent = [];
  let release;
  const answered = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/chat', async (route) => {
    sent.push(route.request().postDataJSON().message);
    if (sent.length === 1) await answered;
    return route.fulfill({ json: HERO_ANSWER });
  });
  await loginToHome(page);

  await hero(page).getByLabel('Frage an SMILE').fill('Einmal bitte');
  await hero(page).getByRole('button', { name: 'Fragen' }).click();
  await expect.poll(() => sent.length).toBe(1);
  await page.reload();
  release();
  // A second send would start right after the first render, so wait until the network is quiet before checking.
  await page.waitForLoadState('networkidle');

  await expect(page).toHaveURL(/\/chat$/);
  await expect(page.getByRole('heading', { name: 'Wo könntest du KI heute ausprobieren?' })).toBeVisible();
  expect(sent).toEqual(['Einmal bitte']);
});
