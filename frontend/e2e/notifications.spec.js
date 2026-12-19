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

/** Log in and open the chat: the weekly update opens by itself only outside Home (AGALL-154). */
async function loginOutsideHome(page) {
  await login(page);
  await page.goto('/chat');
}

// Exact, so the panel's close button „Benachrichtigungen schließen“ does not match too.
const bell = (page) => page.getByRole('button', { name: /^Benachrichtigungen(, \d+ neu)?$/ });
const panel = (page) => page.getByRole('dialog', { name: 'Dein Wochen-Update' });

test('unread weekly update shows the count on the bell and opens the panel once', async ({ page }) => {
  await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await loginOutsideHome(page);

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('listitem')).toHaveText([
    'GPT-6.3 Astra von OpenAI: stark, aber langsam.',
    'MAI Code 2.1 ist neu in den Daten.',
  ]);
  await expect(panel(page)).toContainText('Artificial Analysis · 17.12.2026');
});

test('later closes the panel and keeps the count', async ({ page }) => {
  await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await loginOutsideHome(page);

  await panel(page).getByRole('button', { name: 'Später' }).click();

  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
  await page.goto('/chat');
  await expect(panel(page)).toBeHidden(); // opens by itself only once per visit
});

test('close button marks the update read and removes the count', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await loginOutsideHome(page);

  await panel(page).getByRole('button', { name: 'Wochen-Update schließen' }).click();

  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  expect(session.notifications[0].read).toBe(true);
});

test('escape marks the update read', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await loginOutsideHome(page);
  await expect(panel(page)).toBeVisible();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  expect(session.notifications[0].read).toBe(true);
});

test('a late answer of an older reload does not undo marking the update read', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await loginOutsideHome(page);
  await expect(panel(page)).toBeVisible();

  // Hold the next reload with the old, unread state until the person has closed the panel.
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const stale = { unreadCount: 1, notifications: [WEEKLY_UPDATE] };
  await page.route('**/api/notifications', async (route) => {
    await held;
    await route.fulfill({ json: stale });
  });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  const lateAnswer = page.waitForResponse('**/api/notifications');
  release();
  await lateAnswer;

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  expect(session.notifications[0].read).toBe(true);
});

test('bell reopens a read update', async ({ page }) => {
  await mockApi(page, { notifications: [{ ...WEEKLY_UPDATE, read: true }] });
  await login(page);
  await expect(panel(page)).toBeHidden(); // read updates do not open by themselves

  await bell(page).click();

  await expect(panel(page)).toBeVisible();
});

const CONVERSATION_ID = '00000000-0000-0000-0000-0000000000c1';
const UPDATE_CONTEXT = {
  source: 'Wochen-Update',
  title: 'Dein Wochen-Update vom 17.12.2026',
  detail: 'GPT-6.3 Astra von OpenAI: stark, aber langsam. · MAI Code 2.1 ist neu in den Daten.',
};

test('view marks the update read and opens the chat with the update as context', async ({ page }) => {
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
  await loginOutsideHome(page);

  await panel(page).getByRole('button', { name: 'Ansehen' }).click();

  await expect(page).toHaveURL(/\/chat$/);
  await expect(panel(page)).toBeHidden();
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

test('bell without notifications says there is no weekly update yet', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');

  await bell(page).click();

  const empty = page.getByRole('dialog', { name: 'Benachrichtigungen' });
  await expect(empty).toContainText('Noch kein Wochen-Update');
  await empty.getByRole('link', { name: 'Einstellungen öffnen' }).click();
  await expect(page).toHaveURL(/\/einstellungen\/benachrichtigungen$/);
});

// New mails and appointments in the bell (AGALL-149).
const briefingList = (dialog) => dialog.getByRole('region', { name: 'Neu aus E-Mail und Kalender' });
const emptyPanel = (page) => page.getByRole('dialog', { name: 'Benachrichtigungen' });

test('bell shows no mail or appointment hints without a grant for outlook or calendar (ADR 0003)', async ({ page }) => {
  await mockApi(page, { grantedServices: [] });
  await login(page);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');

  await bell(page).click();

  await expect(emptyPanel(page)).toContainText('Noch kein Wochen-Update');
  await expect(briefingList(emptyPanel(page))).toHaveCount(0);
});

test('bell counts new hints, lists them and stops counting them once opened', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await login(page);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');

  await bell(page).click();

  const list = briefingList(emptyPanel(page));
  await expect(list.getByRole('listitem')).toHaveCount(1);
  const item = list.getByRole('button', { name: new RegExp(BRIEFING.title) });
  await expect(item).toContainText('Outlook');
  await expect(item).toContainText(BRIEFING.summary);
  await expect(item).toContainText(/\d{2}:\d{2}/); // time of the mail
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');

  await page.reload();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

test('a newer hint counts again after the bell was opened', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  await login(page);
  await bell(page).click();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');

  session.briefings = [
    {
      ...BRIEFING,
      id: '00000000-0000-0000-0000-000000000021',
      title: 'Neue Rückfrage',
      createdAt: '2026-12-18T10:00:00Z',
    },
    BRIEFING,
  ];
  await page.reload();

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
});

test('the seen marker belongs to one account, not to the whole browser', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await page.addInitScript(
    (key) => localStorage.setItem(key, '2026-12-31T00:00:00Z'),
    `smile.briefingsSeenAt.${ME.id}`,
  );
  await login(page);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
});

test('a seen marker of another account does not hide new hints', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await page.addInitScript(() => localStorage.setItem('smile.briefingsSeenAt.someone-else', '2026-12-31T00:00:00Z'));
  await login(page);
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
});

test('bell lists at most 10 hints under the weekly update', async ({ page }) => {
  const briefings = Array.from({ length: 12 }, (_, i) => ({
    ...BRIEFING,
    id: `00000000-0000-0000-0000-0000000001${String(i).padStart(2, '0')}`,
    title: `Mail ${i + 1}`,
  }));
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE], grantedServices: ['outlook'] });
  session.briefings = briefings;
  await loginOutsideHome(page);

  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('listitem').first()).toHaveText(WEEKLY_UPDATE.items[0].text);
  await expect(briefingList(panel(page)).getByRole('listitem')).toHaveCount(10);
});

test('clicking a hint opens the chat with the hint as context', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  const sent = [];
  await page.route('**/api/chat', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        text: 'Schreib zuerst einen Entwurf.',
        why: null,
        method: null,
        recommendedModel: null,
        activeServices: [],
        conversationId: CONVERSATION_ID,
      },
    });
  });
  await login(page);
  await bell(page).click();

  await briefingList(emptyPanel(page))
    .getByRole('button', { name: new RegExp(BRIEFING.title) })
    .click();

  await expect(page).toHaveURL(/\/chat$/);
  await expect(emptyPanel(page)).toBeHidden();
  const contextBar = page.getByRole('button', { name: /^Kontext:/ });
  await expect(contextBar).toContainText(`Outlook · ${BRIEFING.title}`);

  await page.getByLabel('Nachricht an SMILE').fill('Hilf mir bei der Antwort.');
  await page.getByRole('button', { name: 'Nachricht senden' }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0].context).toEqual({
    source: 'Outlook',
    title: BRIEFING.title,
    detail: `${BRIEFING.summary} ${BRIEFING.recommendation}`,
  });
});

test('hints count as seen when the panel opens by itself for a new weekly update', async ({ page }) => {
  await mockApi(page, { notifications: [WEEKLY_UPDATE], grantedServices: ['outlook'] });
  await loginOutsideHome(page);

  await expect(briefingList(panel(page)).getByRole('listitem')).toHaveCount(1);
  await panel(page).getByRole('button', { name: 'Später' }).click();

  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu'); // only the unread weekly update
});
