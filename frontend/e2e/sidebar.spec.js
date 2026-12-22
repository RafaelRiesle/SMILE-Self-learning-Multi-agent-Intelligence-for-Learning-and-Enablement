import { expect, test } from '@playwright/test';
import { ME, VALID_TOKEN, mockApi } from './mockApi';

const HOME_LINK = 'SMILE, zur Startseite';

/** Log in through the form and land on the Home page. */
async function login(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
}

test('clicking the logo leads back to home', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/chat');

  await page.getByRole('link', { name: HOME_LINK }).click();

  await expect(page).toHaveURL(/\/$/);
});

test('collapsed sidebar keeps the logo as a link to home', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen');
  await page.getByRole('button', { name: 'Seitenleiste einklappen' }).click();

  await page.getByRole('link', { name: HOME_LINK }).click();

  await expect(page).toHaveURL(/\/$/);
});

test('logo is no link during onboarding', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/einladung#${VALID_TOKEN}`);
  await page.getByLabel('Dein Name').fill('Neu');
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByLabel('Ich habe den Datenschutzhinweis gelesen.').check();
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
  await expect(page).toHaveURL(/\/einrichtung$/);

  await expect(page.getByRole('img', { name: 'SMILE' })).toBeVisible();
  await expect(page.getByRole('link', { name: HOME_LINK })).toHaveCount(0);
});
