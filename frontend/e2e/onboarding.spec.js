import { expect, test } from '@playwright/test';
import { ME, VALID_TOKEN, mockApi } from './mockApi';

/** Accept the invitation and land in the onboarding with a new, not yet onboarded account. */
async function startOnboarding(page) {
  await page.goto(`/einladung#${VALID_TOKEN}`);
  await page.getByLabel('Dein Name').fill('Neu');
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByLabel('Ich habe den Datenschutzhinweis gelesen.').check();
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
  await expect(page).toHaveURL(/\/einrichtung$/);
}

/** Answer PATCH /api/me like the backend and collect every sent body (the shared mock has no such route). */
async function collectProfileChanges(page) {
  const sent = [];
  let me = { ...ME, name: 'Neu', position: null, answerStyle: null, updateDay: null, onboarded: false };
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const changes = route.request().postDataJSON();
    sent.push(changes);
    me = { ...me, ...changes };
    return route.fulfill({ json: me });
  });
  return sent;
}

test('onboarding asks for the AI experience right after the role and saves it at once', async ({ page }) => {
  await mockApi(page);
  const sent = await collectProfileChanges(page);
  await startOnboarding(page);

  await expect(page.getByText('Vier kurze Fragen. Deine Angaben kannst du später im Profil ändern.')).toBeVisible();
  await expect(page.getByText('Einrichtung · 1 von 4')).toBeVisible();
  await page.getByRole('button', { name: 'Projektmanager:in' }).click();

  await expect(page.getByText('Wie viel Erfahrung hast du mit KI?')).toBeVisible();
  await expect(page.getByText('Einrichtung · 2 von 4')).toBeVisible();
  for (const label of ['Ich fange gerade an', 'Ich nutze KI ab und zu', 'Ich nutze KI regelmäßig']) {
    await expect(page.getByRole('button', { name: label })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Ich fange gerade an' }).click();

  await expect(page.getByText('Wie möchtest du Antworten erhalten?')).toBeVisible();
  await expect(page.getByText('KI-Erfahrung:')).toBeVisible();
  expect(sent).toEqual([{ position: 'project_manager' }, { aiExperience: 'beginner' }]);
});
