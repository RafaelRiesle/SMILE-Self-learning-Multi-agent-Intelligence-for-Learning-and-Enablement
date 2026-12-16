import { expect, test } from '@playwright/test';
import { ME, mockApi } from './mockApi';

const PASSWORD = 'sehr-geheim-123';

/** Log in through the form. */
async function login(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
}

/** Log in, open the profile and the delete dialog, and return the dialog. */
async function openDeleteDialog(page) {
  await login(page);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/einstellungen/konto');
  const section = page.getByRole('region', { name: 'Konto löschen' });
  await section.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Konto wirklich löschen?' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Enter `password` in the dialog, confirm the warning and delete. */
async function confirmDelete(dialog, password) {
  await dialog.getByLabel('Dein Passwort').fill(password);
  await dialog.getByRole('checkbox', { name: /Ich habe verstanden/ }).check();
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
}

test('delete account with right password logs out and blocks the old login', async ({ page }) => {
  await mockApi(page, { password: PASSWORD });
  const dialog = await openDeleteDialog(page);

  await confirmDelete(dialog, PASSWORD);

  await expect(page).toHaveURL(/\/login$/);
  await login(page);
  await expect(page.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.');
});

test('delete account with wrong password shows hint and keeps the account', async ({ page }) => {
  const session = await mockApi(page, { password: PASSWORD });
  const dialog = await openDeleteDialog(page);

  await confirmDelete(dialog, 'falsch-falsch-1');

  await expect(dialog.getByRole('alert')).toHaveText('Dein Passwort stimmt nicht.');
  await expect(page).toHaveURL(/\/einstellungen\/konto$/);
  expect(session.loggedIn).toBe(true);
});

test('delete account as last admin is refused with a hint', async ({ page }) => {
  const session = await mockApi(page, { password: PASSWORD, isAdmin: true });
  const dialog = await openDeleteDialog(page);

  await confirmDelete(dialog, PASSWORD);

  await expect(dialog.getByRole('alert')).toContainText('Du bist der letzte Admin.');
  expect(session.loggedIn).toBe(true);
});

test('cancel closes the delete dialog without deleting', async ({ page }) => {
  const session = await mockApi(page, { password: PASSWORD });
  const dialog = await openDeleteDialog(page);

  await dialog.getByRole('button', { name: 'Abbrechen' }).click();

  await expect(dialog).toBeHidden();
  expect(session.deleted).toBeUndefined();
});

test('delete stays disabled until the warning is confirmed', async ({ page }) => {
  await mockApi(page, { password: PASSWORD });
  const dialog = await openDeleteDialog(page);
  const confirm = dialog.getByRole('button', { name: 'Endgültig löschen' });

  await dialog.getByLabel('Dein Passwort').fill(PASSWORD);
  await expect(confirm).toBeDisabled();

  await dialog.getByRole('checkbox', { name: /Ich habe verstanden/ }).check();
  await expect(confirm).toBeEnabled();
});
