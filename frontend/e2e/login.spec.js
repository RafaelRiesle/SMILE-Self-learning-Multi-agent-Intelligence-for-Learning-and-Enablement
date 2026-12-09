import { expect, test } from '@playwright/test';
import { ME, mockApi } from './mockApi';

test('login with valid credentials shows home', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: `Hallo ${ME.name}.` })).toBeVisible();
});

test('login with wrong password shows error', async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');

  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('falsches-passwort');
  await page.getByRole('button', { name: 'Anmelden' }).click();

  await expect(page.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.');
  await expect(page).toHaveURL(/\/login$/);
});


test('login page offers no registration', async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');

  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
  await expect(page.getByText('Konto erstellen')).toHaveCount(0);
  await expect(page.getByLabel('Dein Name')).toHaveCount(0);
});