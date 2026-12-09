import { expect, test } from '@playwright/test';
import { ME, RATE_LIMITED_EMAIL, VALID_TOKEN, mockApi } from './mockApi';

const SENT = 'Wenn es zu dieser Adresse ein Konto gibt, haben wir dir einen Link geschickt. Er gilt eine Stunde.';
const INVALID_LINK = 'Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordere einen neuen an.';
const CHANGED = 'Dein Passwort ist geändert. Melde dich mit dem neuen an.';
const NEW_PASSWORD = 'ganz-neues-passwort-1';

/** Type a new password on the reset page and save it. */
async function saveNewPassword(page, password = NEW_PASSWORD) {
  await page.getByLabel('Neues Passwort').fill(password);
  await page.getByRole('button', { name: 'Passwort speichern' }).click();
}

test('login page links to the forgot password page', async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');

  await page.getByRole('link', { name: 'Passwort vergessen?' }).click();

  await expect(page).toHaveURL(/\/passwort-vergessen$/);
});

test('requesting a reset shows the same confirmation for any address', async ({ page }) => {
  await mockApi(page);
  await page.goto('/passwort-vergessen');
  const request = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/auth/password-reset');

  await page.getByLabel('E-Mail').fill('niemand@example.com');
  await page.getByRole('button', { name: 'Link schicken' }).click();

  expect((await request).postDataJSON()).toEqual({ email: 'niemand@example.com' });
  await expect(page.getByRole('status')).toHaveText(SENT);
  await expect(page.getByRole('button', { name: 'Link schicken' })).toHaveCount(0);
});

test('too many reset requests show the hint', async ({ page }) => {
  await mockApi(page);
  await page.goto('/passwort-vergessen');

  await page.getByLabel('E-Mail').fill(RATE_LIMITED_EMAIL);
  await page.getByRole('button', { name: 'Link schicken' }).click();

  await expect(page.getByRole('alert')).toHaveText('Zu viele Anfragen. Bitte versuch es später noch einmal.');
});

test('reset link sets the new password and opens the login with a confirmation', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/passwort-zuruecksetzen#${VALID_TOKEN}`);
  await expect(page).toHaveURL(/\/passwort-zuruecksetzen$/);
  const confirm = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/auth/password-reset/confirm');

  await saveNewPassword(page);

  expect((await confirm).postDataJSON()).toEqual({ token: VALID_TOKEN, password: NEW_PASSWORD });
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('status')).toHaveText(CHANGED);
});

test('resetting while logged in ends at the login form', async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto(`/passwort-zuruecksetzen#${VALID_TOKEN}`);
  await saveNewPassword(page);

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
});

test('new password shorter than 10 characters keeps the button disabled', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/passwort-zuruecksetzen#${VALID_TOKEN}`);

  await page.getByLabel('Neues Passwort').fill('kurz-1234');

  await expect(page.getByRole('button', { name: 'Passwort speichern' })).toBeDisabled();
});

test('used or expired reset link shows a hint and a way to request a new one', async ({ page }) => {
  await mockApi(page);
  await page.goto('/passwort-zuruecksetzen#abgelaufener-token-0123456789');

  await saveNewPassword(page);

  await expect(page.getByRole('alert')).toHaveText(INVALID_LINK);
  await expect(page.getByRole('button', { name: 'Passwort speichern' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Neuen Link anfordern' })).toHaveAttribute('href', '/passwort-vergessen');
});

test('reset link without token shows the hint', async ({ page }) => {
  await mockApi(page);
  await page.goto('/passwort-zuruecksetzen');

  await expect(page.getByRole('alert')).toHaveText(INVALID_LINK);
  await expect(page.getByRole('button', { name: 'Passwort speichern' })).toHaveCount(0);
});