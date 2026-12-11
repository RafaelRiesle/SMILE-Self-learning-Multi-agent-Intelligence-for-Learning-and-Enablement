import { expect, test } from '@playwright/test';
import { ME, SERVICES, mockApi } from './mockApi';

/** Log in through the form and open an empty chat. */
async function loginToChat(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/chat');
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

  await page.getByLabel('Nachricht an SMILE').fill('Was ist offen?');
  await page.getByRole('button', { name: 'Nachricht senden' }).click();

  await expect(page.getByText('Drei Tickets sind offen.')).toBeVisible();
  await expect(page.getByText('Verbundene Quellen: Jira Cloud')).toBeVisible();
});