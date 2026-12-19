import { expect, test } from '@playwright/test';
import { BRIEFING, ME, WEEKLY_UPDATE, mockApi } from './mockApi';

/** Log in through the form and land on the Home page. */
async function login(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Open `path` as a logged-in person without passing Home, which counts everything as seen (AGALL-155). */
async function openLoggedIn(page, session, path = '/chat') {
  session.loggedIn = true;
  await page.goto(path);
}

// The bell leads to Home (AGALL-155); there is no notifications pop-up any more.
const bell = (page) => page.getByRole('link', { name: /^Benachrichtigungen(, \d+ neu)?$/ });
const SEEN_KEY = `smile.briefingsSeenAt.${ME.id}`;
const HIDDEN_KEY = `smile.impulsesHidden.${ME.id}`;
const impulseCard = (page, title) =>
  page.getByRole('region', { name: 'Impulse aus deinem Alltag' }).getByRole('article', { name: title });

test('bell counts an unread weekly update and new hints on other pages', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE], grantedServices: ['outlook'] });
  await openLoggedIn(page, session);

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 2 neu');
  await expect(page.getByRole('dialog')).toHaveCount(0); // nothing opens by itself
});

test('bell leads to home, opens no pop-up and home counts everything as seen', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE], grantedServices: ['outlook'] });
  await openLoggedIn(page, session);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 2 neu');

  await bell(page).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 3, name: 'Wochenupdate' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  await expect.poll(() => session.notifications[0].read).toBe(true);

  await page.goto('/chat');
  await expect(page.getByLabel('Nachricht an SMILE')).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

test('the new dot on a hint stays until the next visit of home', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await openLoggedIn(page, session);
  await bell(page).click();

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  const card = impulseCard(page, BRIEFING.title);
  await expect(card.getByText('neu', { exact: true })).toBeAttached(); // screen reader text of the dot

  await page.getByRole('link', { name: 'Chat', exact: true }).first().click();
  await page.getByRole('link', { name: 'Home', exact: true }).first().click();

  await expect(card).toBeVisible();
  await expect(card.getByText('neu', { exact: true })).toHaveCount(0);
});

test('bell on home scrolls back to the top', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await mockApi(page, { grantedServices: ['outlook'] });
  await login(page);
  await expect(impulseCard(page, BRIEFING.title)).toBeVisible(); // Home is long enough to scroll
  await expect.poll(() => page.evaluate(() => (window.scrollTo(0, 400), window.scrollY))).toBeGreaterThan(0);

  await bell(page).click();

  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('a newer hint counts again after home was visited', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await login(page);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), SEEN_KEY)).toBe(BRIEFING.createdAt);

  session.briefings = [
    {
      ...BRIEFING,
      id: '00000000-0000-0000-0000-000000000021',
      title: 'Neue Rückfrage',
      createdAt: '2026-12-18T10:00:00Z',
    },
    BRIEFING,
  ];
  await page.goto('/chat');

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
});

test('a hidden hint does not count on the bell', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await page.addInitScript(([key, id]) => localStorage.setItem(key, JSON.stringify([id])), [HIDDEN_KEY, BRIEFING.id]);
  await openLoggedIn(page, session);

  await expect(page.getByLabel('Nachricht an SMILE')).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

test('hiding a hint on home keeps it out of the count after a newer one arrived', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  const newer = {
    ...BRIEFING,
    id: '00000000-0000-0000-0000-000000000022',
    title: 'Termin morgen',
    createdAt: '2026-12-18T11:00:00Z',
  };
  await login(page);
  await impulseCard(page, BRIEFING.title)
    .getByRole('button', { name: `${BRIEFING.title} ausblenden` })
    .click();

  // A newer hint arrives; the seen marker of another browser tab is older than both.
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), SEEN_KEY)).toBe(BRIEFING.createdAt);
  await page.evaluate((key) => localStorage.removeItem(key), SEEN_KEY);
  session.briefings = [newer, BRIEFING];
  await page.goto('/chat');

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu'); // only the newer, not the hidden one
});

test('the seen marker belongs to one account, not to the whole browser', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await page.addInitScript((key) => localStorage.setItem(key, '2026-12-31T00:00:00Z'), SEEN_KEY);
  await openLoggedIn(page, session);
  await expect(page.getByLabel('Nachricht an SMILE')).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

test('a seen marker of another account does not hide new hints', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await page.addInitScript(() => localStorage.setItem('smile.briefingsSeenAt.someone-else', '2026-12-31T00:00:00Z'));
  await openLoggedIn(page, session);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
});

test('without a grant for outlook or calendar the bell counts no hints (ADR 0003)', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: [] });
  await openLoggedIn(page, session);

  await expect(page.getByLabel('Nachricht an SMILE')).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

test('a late answer of an older reload does not undo marking the update read', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await openLoggedIn(page, session);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');

  // Hold the next reload with the old, unread state until Home has marked the update read.
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const stale = { unreadCount: 1, notifications: [WEEKLY_UPDATE] };
  await page.route('**/api/notifications', async (route) => {
    await held;
    await route.fulfill({ json: stale });
  });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await bell(page).click();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  await expect.poll(() => session.notifications[0].read).toBe(true);
  const lateAnswer = page.waitForResponse('**/api/notifications');
  release();
  await lateAnswer;

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

const CONVERSATION_ID = '00000000-0000-0000-0000-0000000000c1';
const UPDATE_CONTEXT = {
  source: 'Wochen-Update',
  title: 'Dein Wochen-Update vom 17.12.2026',
  detail: 'GPT-6.3 Astra von OpenAI: stark, aber langsam. · MAI Code 2.1 ist neu in den Daten.',
};

test('im chat besprechen on home opens the chat with the update as context', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  const sent = [];
  await page.route('**/api/chat', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        text: 'Schau dir zuerst MAI Code an.',
        why: null,
        method: null,
        recommendedModel: null,
        activeServices: [],
        conversationId: CONVERSATION_ID,
      },
    });
  });
  await login(page);

  await page.getByRole('button', { name: 'Im Chat besprechen' }).click();

  await expect(page).toHaveURL(/\/chat$/);
  expect(session.notifications[0].read).toBe(true);
  const contextBar = page.getByRole('button', { name: /^Kontext:/ });
  await expect(contextBar).toContainText('Wochen-Update · Dein Wochen-Update vom 17.12.2026');
  await expect(contextBar).not.toContainText('Beispiel');

  await page.getByLabel('Nachricht an SMILE').fill('Was davon lohnt sich für mich?');
  await page.getByRole('button', { name: 'Nachricht senden' }).click();

  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].scenario).toBeUndefined();
  expect(sent[0].context).toEqual(UPDATE_CONTEXT);

  // After the first answer the chat moves to its own URL; the update must stay the context of follow-up questions.
  await expect(page).toHaveURL(new RegExp(`/chat/verlauf/${CONVERSATION_ID}$`));
  await expect(contextBar).toContainText('Wochen-Update · Dein Wochen-Update vom 17.12.2026');
  await page.getByLabel('Nachricht an SMILE').fill('Erzähl mehr zum ersten Punkt.');
  await page.getByRole('button', { name: 'Nachricht senden' }).click();

  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1].context).toEqual(UPDATE_CONTEXT);
});
