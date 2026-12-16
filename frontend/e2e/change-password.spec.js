import { expect, test } from '@playwright/test';
import { ME, mockApi } from './mockApi';

const OLD_PASSWORD = 'sehr-geheim-123';
const NEW_PASSWORD = 'noch-geheimer-456';

/** Log in with `password` through the form. */
async function login(page, password) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill(password);
  await page.getByRole('button', { name: 'Anmelden' }).click();
}

/** Log in and open the password section of the profile page. */
async function openPasswordSection(page) {
  await login(page, OLD_PASSWORD);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/einstellungen/konto');
  const section = page.getByRole('region', { name: 'Passwort ändern' });
  await expect(section).toBeVisible();
  return section;
}

/** Fill both password fields of the section and submit. */
async function changePassword(section, current, next) {
  await section.getByLabel('Aktuelles Passwort').fill(current);
  await section.getByLabel('Neues Passwort').fill(next);
  await section.getByRole('button', { name: 'Passwort ändern' }).click();
}

test('change password with right current password confirms and allows only the new login', async ({ page }) => {
  const session = await mockApi(page, { password: OLD_PASSWORD });
  const section = await openPasswordSection(page);

  await changePassword(section, OLD_PASSWORD, NEW_PASSWORD);

  await expect(section.getByRole('status')).toHaveText('✓ Dein Passwort ist geändert. Andere Geräte sind abgemeldet.');
  await expect(section.getByLabel('Aktuelles Passwort')).toHaveValue('');
  await expect(section.getByLabel('Neues Passwort')).toHaveValue('');

  session.loggedIn = false; // log in again as from another device
  await login(page, OLD_PASSWORD);
  await expect(page.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.');
  await login(page, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/$/);
});

test('change password with wrong current password shows hint and keeps the old one', async ({ page }) => {
  const session = await mockApi(page, { password: OLD_PASSWORD });
  const section = await openPasswordSection(page);

  await changePassword(section, 'falsch-falsch-1', NEW_PASSWORD);

  await expect(section.getByRole('alert')).toHaveText('Dein aktuelles Passwort stimmt nicht.');
  await expect(section.getByRole('status')).toHaveText('');
  session.loggedIn = false;
  await login(page, OLD_PASSWORD);
  await expect(page).toHaveURL(/\/$/);
});

test('change password stays disabled until the new password has 10 characters', async ({ page }) => {
  await mockApi(page, { password: OLD_PASSWORD });
  const section = await openPasswordSection(page);
  const submit = section.getByRole('button', { name: 'Passwort ändern' });

  await section.getByLabel('Aktuelles Passwort').fill(OLD_PASSWORD);
  await section.getByLabel('Neues Passwort').fill('kurz');
  await expect(submit).toBeDisabled();

  await section.getByLabel('Neues Passwort').fill(NEW_PASSWORD);
  await expect(submit).toBeEnabled();
});
