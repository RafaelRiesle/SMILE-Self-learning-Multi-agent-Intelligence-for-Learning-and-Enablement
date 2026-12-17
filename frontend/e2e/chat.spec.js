import { expect, test } from '@playwright/test';
import { ME, SERVICES, mockApi } from './mockApi';

const DAY = 24 * 60 * 60 * 1000;
const ago = (ms) => new Date(Date.now() - ms).toISOString();

/** Saved conversations as GET /api/conversations lists them, newest first. */
const CONVERSATIONS = [
  { id: '00000000-0000-0000-0000-000000000101', title: 'Statusbericht kürzen', scenario: null, updatedAt: ago(60_000) },
  { id: '00000000-0000-0000-0000-000000000102', title: 'Agenda für den Workshop', scenario: null, updatedAt: ago(3 * DAY) },
  { id: '00000000-0000-0000-0000-000000000103', title: 'Risikoliste mit KI', scenario: null, updatedAt: ago(30 * DAY) },
];

/** A chat answer with method and model (ChatResponse in backend/app/schemas.py). */
const ANSWER = {
  text: 'Probier einen Rollen-Prompt.',
  why: 'Eine klare Rolle gibt dem Modell Orientierung.',
  method: 'Rollen-Prompt',
  recommendedModel: 'Claude Sonnet 5.5',
  activeServices: [],
  conversationId: '00000000-0000-0000-0000-000000000099',
};

/** Answer GET /api/conversations (with any query) with `list`. */
const routeConversations = (page, list) =>
  page.route(
    (url) => url.pathname === '/api/conversations',
    (route) => route.fulfill({ json: list }),
  );

/** The history row that opens the conversation `title` (its name also holds the date). */
const historyRow = (scope, title) => scope.getByRole('button', { name: new RegExp(`^${title}`) });

/** Log in through the form and open an empty chat. */
async function loginToChat(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/chat');
}

/** Type a message into the composer and send it. */
async function send(page, text) {
  await page.getByLabel('Nachricht an SMILE').fill(text);
  await page.getByRole('button', { name: 'Nachricht senden' }).click();
}

test('answer names its sources with the labels from the API', async ({ page }) => {
  await mockApi(page);
  const renamed = SERVICES.map((s) => (s.id === 'jira' ? { ...s, label: 'Jira Cloud' } : s));
  await page.route('**/api/services', (route) => route.fulfill({ json: renamed }));
  await page.route('**/api/chat', (route) =>
    route.fulfill({
      json: {
        text: 'Drei Tickets sind offen.',
        why: null,
        method: null,
        recommendedModel: null,
        activeServices: ['jira'],
        conversationId: '00000000-0000-0000-0000-000000000099',
      },
    }),
  );
  await loginToChat(page);

  await send(page, 'Was ist offen?');

  await expect(page.getByText('Drei Tickets sind offen.')).toBeVisible();
  await expect(page.getByText('Verbundene Quellen: Jira Cloud')).toBeVisible();
});

test('history groups conversations by calendar day and week, filters by title and collapses', async ({ page }) => {
  // Wednesday noon: Monday belongs to this week, the Sunday before to „Älter“, although it is only three days ago.
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00'));
  await mockApi(page);
  await routeConversations(page, [
    { id: '00000000-0000-0000-0000-000000000101', title: 'Statusbericht kürzen', scenario: null, updatedAt: '2026-12-16T09:00:00' },
    { id: '00000000-0000-0000-0000-000000000102', title: 'Agenda für den Workshop', scenario: null, updatedAt: '2026-12-14T10:00:00' },
    { id: '00000000-0000-0000-0000-000000000103', title: 'Risikoliste mit KI', scenario: null, updatedAt: '2026-12-13T18:00:00' },
  ]);
  await loginToChat(page);

  const history = page.getByRole('complementary', { name: 'Gesprächsverlauf' });
  await expect(history.getByRole('region', { name: 'Heute' })).toContainText('Statusbericht kürzen');
  await expect(history.getByRole('region', { name: 'Diese Woche' })).toContainText('Agenda für den Workshop');
  await expect(history.getByRole('region', { name: 'Älter' })).toContainText('Risikoliste mit KI');

  await history.getByLabel('Gespräche durchsuchen').fill('agenda');
  await expect(historyRow(history, 'Agenda für den Workshop')).toBeVisible();
  await expect(historyRow(history, 'Statusbericht kürzen')).toHaveCount(0);

  await history.getByRole('button', { name: 'Verlauf ausblenden' }).click();
  await expect(page.getByLabel('Gespräche durchsuchen')).toHaveCount(0);
  await page.getByRole('button', { name: 'Verlauf einblenden' }).click();
  await expect(page.getByLabel('Gespräche durchsuchen')).toBeVisible();
});

test('history opens a saved conversation at its URL', async ({ page }) => {
  await mockApi(page);
  await routeConversations(page, CONVERSATIONS);
  const [first] = CONVERSATIONS;
  await page.route(`**/api/conversations/${first.id}`, (route) =>
    route.fulfill({
      json: {
        ...first,
        appliedMethods: [],
        messages: [{ role: 'user', text: 'Wie kürze ich den Bericht?', createdAt: first.updatedAt }],
      },
    }),
  );
  await loginToChat(page);

  await historyRow(page, first.title).click();

  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${first.id}$`));
  await expect(page.getByText('Wie kürze ich den Bericht?')).toBeVisible();
});

test('empty chat shows the SMILE symbol and the opening question', async ({ page }) => {
  await mockApi(page);
  await loginToChat(page);

  const conversation = page.getByRole('region', { name: 'Gespräch' });
  await expect(conversation.getByRole('img', { name: 'SMILE' })).toBeVisible();
  await expect(conversation.getByRole('heading', { name: 'Wo könntest du KI heute ausprobieren?' })).toBeVisible();
});

test('answer with method and model shows a recommendation card', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/chat', (route) => route.fulfill({ json: ANSWER }));
  await loginToChat(page);

  await send(page, 'Wie schreibe ich die Status-Mail?');

  const card = page.getByRole('region', { name: 'Empfehlung' });
  await expect(card).toContainText('Rollen-Prompt');
  await expect(card).toContainText('Claude Sonnet 5.5');
  await expect(card.getByText('Warum?')).toBeVisible();
  await expect(card).toContainText('Eine klare Rolle gibt dem Modell Orientierung.');
  await expect(card.getByRole('button', { name: 'Als angewendet markieren' })).toBeVisible();
});

test('pending answer shows thinking, a failure offers retry that sends again', async ({ page }) => {
  await mockApi(page);
  let calls = 0;
  let release;
  const firstCallHeld = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/api/chat', async (route) => {
    calls += 1;
    if (calls === 1) {
      await firstCallHeld;
      await route.fulfill({ status: 502, json: { detail: 'Der Agent antwortet gerade nicht.' } });
    } else {
      await route.fulfill({ json: ANSWER });
    }
  });
  await loginToChat(page);

  await send(page, 'Hilf mir bei der Mail.');
  await expect(page.getByText('SMILE denkt nach …')).toBeVisible();
  release();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Antwort konnte nicht geladen werden');
  await alert.getByRole('button', { name: 'Erneut versuchen' }).click();

  await expect(page.getByText('Probier einen Rollen-Prompt.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(calls).toBe(2);
  await expect(page.getByText('Hilf mir bei der Mail.')).toHaveCount(1);
});

test('modes, archive and command library are coming soon and send nothing', async ({ page }) => {
  await mockApi(page);
  let chatCalls = 0;
  await page.route('**/api/chat', (route) => {
    chatCalls += 1;
    return route.fulfill({ json: ANSWER });
  });
  await loginToChat(page);

  for (const name of ['Tool finden', 'Prompt verbessern', 'Erklären', 'Archiv', 'Befehlsbibliothek']) {
    const button = page.getByRole('button', { name });
    await expect(page.getByRole('group', { name: 'Bald verfügbar' }).filter({ has: button })).toBeVisible();
    await expect(button).toBeDisabled();
    await button.click({ force: true });
  }
  await expect(page.getByRole('button', { name: 'Regel-Check' })).toHaveCount(0);
  expect(chatCalls).toBe(0);
});

test('deleting a conversation asks first and removes it from the history', async ({ page }) => {
  await mockApi(page);
  let list = CONVERSATIONS;
  await page.route(
    (url) => url.pathname === '/api/conversations',
    (route) => route.fulfill({ json: list }),
  );
  let deleted = null;
  await page.route('**/api/conversations/*', (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    deleted = route.request().url().split('/').pop();
    list = list.filter((c) => c.id !== deleted);
    return route.fulfill({ status: 204 });
  });
  await loginToChat(page);

  const [first] = CONVERSATIONS;
  await page.getByRole('button', { name: `Aktionen für „${first.title}“` }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();

  const dialog = page.getByRole('alertdialog', { name: 'Gespräch löschen?' });
  await expect(dialog).toContainText(first.title);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  expect(deleted).toBeNull();

  await page.getByRole('button', { name: `Aktionen für „${first.title}“` }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Endgültig löschen' }).click();

  await expect(historyRow(page, first.title)).toHaveCount(0);
  expect(deleted).toBe(first.id);
});

test('sample occasion shows its context bar and a recommendation with steps', async ({ page }) => {
  await mockApi(page);
  await loginToChat(page);
  await page.goto('/chat/mail');

  const bar = page.getByRole('button', { name: /Kontext: E-Mail · Projektstatus für Freitag/ });
  await bar.click();
  await expect(page.getByText('Nur gelesen. SMILE speichert und versendet nichts.')).toBeVisible();

  const card = page.getByRole('region', { name: 'Empfehlung' });
  await expect(card).toContainText('Rollen-Prompt');
  await page.getByRole('button', { name: 'Schritte und Prompt ansehen' }).click();
  await expect(page.getByText('Prompt-Vorlage')).toBeVisible();
});

test('reopening a just created conversation from the history shows it again', async ({ page }) => {
  await mockApi(page);
  const created = { id: ANSWER.conversationId, title: 'Status-Mail schreiben', scenario: null, updatedAt: ago(0) };
  const other = CONVERSATIONS[1];
  await routeConversations(page, [created, other]);
  await page.route('**/api/chat', (route) => route.fulfill({ json: ANSWER }));
  const stored = {
    [created.id]: [
      { role: 'user', text: 'Wie schreibe ich die Status-Mail?', createdAt: created.updatedAt },
      { role: 'assistant', text: ANSWER.text, createdAt: created.updatedAt },
    ],
    [other.id]: [{ role: 'user', text: 'Wie plane ich den Workshop?', createdAt: other.updatedAt }],
  };
  await page.route('**/api/conversations/*', (route) => {
    const id = route.request().url().split('/').pop();
    if (route.request().method() !== 'GET' || !stored[id]) return route.fallback();
    const summary = id === created.id ? created : other;
    return route.fulfill({ json: { ...summary, appliedMethods: [], messages: stored[id] } });
  });
  await loginToChat(page);

  await send(page, 'Wie schreibe ich die Status-Mail?');
  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${created.id}$`));
  await historyRow(page, other.title).click();
  await expect(page.getByText('Wie plane ich den Workshop?')).toBeVisible();

  await historyRow(page, created.title).click();

  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${created.id}$`));
  await expect(page.getByText('Wie schreibe ich die Status-Mail?')).toBeVisible();
  await expect(page.getByText('Wie plane ich den Workshop?')).toHaveCount(0);
});

test('a first answer that arrives after opening another conversation keeps that conversation open', async ({ page }) => {
  await mockApi(page);
  const other = CONVERSATIONS[1];
  await routeConversations(page, [other]);
  let release;
  const answerHeld = new Promise((resolve) => {
    release = resolve;
  });
  let answered = false;
  await page.route('**/api/chat', async (route) => {
    await answerHeld;
    await route.fulfill({ json: ANSWER });
    answered = true;
  });
  await page.route(`**/api/conversations/${other.id}`, (route) =>
    route.fulfill({
      json: {
        ...other,
        appliedMethods: [],
        messages: [{ role: 'user', text: 'Wie plane ich den Workshop?', createdAt: other.updatedAt }],
      },
    }),
  );
  await loginToChat(page);

  await send(page, 'Wie schreibe ich die Status-Mail?');
  await expect(page.getByText('SMILE denkt nach …')).toBeVisible();
  await historyRow(page, other.title).click();
  await expect(page.getByText('Wie plane ich den Workshop?')).toBeVisible();
  release();
  await expect.poll(() => answered).toBe(true);
  await page.waitForTimeout(300);

  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${other.id}$`));
  await expect(page.getByText('Wie plane ich den Workshop?')).toBeVisible();
});
