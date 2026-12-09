import { expect, test } from '@playwright/test';
import { INVITATION, TAKEN_TOKEN, VALID_TOKEN, mockApi } from './mockApi';

const INVALID_LINK = 'Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.';
const PASSWORD = 'sehr-geheim-123';

/** Open the invitation link from the mail: the token is in the URL fragment after `#`. */
async function openLink(page, token) {
  await mockApi(page);
  await page.goto(`/einladung#${token}`);
}

/** Fill in name and password and send the form. */
async function createAccount(page, { name = 'Neu', password = PASSWORD } = {}) {
  await page.getByLabel('Dein Name').fill(name);
  await page.getByLabel('Passwort').fill(password);
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
}

test('valid link shows the invited address fixed and removes the token from the address bar', async ({ page }) => {
  await mockApi(page);
  const check = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/auth/invitations/check');
  await page.goto(`/einladung#${VALID_TOKEN}`);

  expect((await check).postDataJSON()).toEqual({ token: VALID_TOKEN });
  await expect(page.getByLabel('E-Mail')).toHaveValue(INVITATION.email);
  await expect(page.getByLabel('E-Mail')).not.toBeEditable();
  await expect(page).toHaveURL(/\/einladung$/);
});

test('accepting the link creates the account and opens the onboarding', async ({ page }) => {
  await openLink(page, VALID_TOKEN);
  const accept = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/auth/invitations/accept');

  await createAccount(page);

  expect((await accept).postDataJSON()).toEqual({ token: VALID_TOKEN, name: 'Neu', password: PASSWORD });
  await expect(page).toHaveURL(/\/einrichtung$/);
});

test('password shorter than 10 characters keeps the button disabled', async ({ page }) => {
  await openLink(page, VALID_TOKEN);

  await page.getByLabel('Dein Name').fill('Neu');
  await page.getByLabel('Passwort').fill('kurz-1234');

  await expect(page.getByRole('button', { name: 'Konto erstellen' })).toBeDisabled();
});

test('used or expired link shows a hint and no form', async ({ page }) => {
  await openLink(page, 'abgelaufener-token-0123456789');

  await expect(page.getByRole('alert')).toHaveText(INVALID_LINK);
  await expect(page.getByRole('button', { name: 'Konto erstellen' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Zur Anmeldung' })).toHaveAttribute('href', '/login');
});

test('link without token shows the hint', async ({ page }) => {
  await mockApi(page);
  await page.goto('/einladung');

  await expect(page.getByRole('alert')).toHaveText(INVALID_LINK);
  await expect(page.getByRole('button', { name: 'Konto erstellen' })).toHaveCount(0);
});

test('link for an address that already has an account points to the login', async ({ page }) => {
  await openLink(page, TAKEN_TOKEN);

  await createAccount(page);

  await expect(page.getByRole('alert')).toHaveText('Für diese Adresse gibt es schon ein Konto. Melde dich an.');
  await expect(page.getByRole('link', { name: 'Zur Anmeldung' })).toBeVisible();
  await expect(page).toHaveURL(/\/einladung$/);
});