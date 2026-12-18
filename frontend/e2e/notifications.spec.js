import { expect, test } from '@playwright/test';
import { ME, WEEKLY_UPDATE, mockApi } from './mockApi';

/** Log in through the form and land on the Home page. */
async function login(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
}

const bell = (page) => page.getByRole('button', { name: /^Benachrichtigungen/ });
const panel = (page) => page.getByRole('dialog', { name: 'Dein Wochen-Update' });

test('unread weekly update shows the count on the bell and opens the panel once', async ({ page }) => {
  await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await login(page);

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
  await login(page);

  await panel(page).getByRole('button', { name: 'Später' }).click();

  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen, 1 neu');
  await page.goto('/chat');
  await expect(panel(page)).toBeHidden(); // opens by itself only once per visit
});

test('close button marks the update read and removes the count', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await login(page);

  await panel(page).getByRole('button', { name: 'Wochen-Update schließen' }).click();

  await expect(panel(page)).toBeHidden();
  await expect(bell(page)).toHaveAccessibleName('Benachrichtigungen');
  expect(session.notifications[0].read).toBe(true);
});

test('escape marks the update read', async ({ page }) => {
  const session = await mockApi(page, { notifications: [WEEKLY_UPDATE] });
  await login(page);
  await expect(panel(page)).toBeVisible();

  await page.keyboard.press('Escape');

  await expect(panel(page)).toBeHidden();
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
  await login(page);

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
