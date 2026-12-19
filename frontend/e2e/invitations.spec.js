import { expect, test } from '@playwright/test';
import { INVITATION, ME, mockApi } from './mockApi';

/** Log in as admin through the form and open the profile page. */
async function openProfileAsAdmin(page) {
  await mockApi(page, { isAdmin: true });
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/einstellungen/verwaltung');
}

const inviteForm = (page) => page.getByRole('region', { name: 'Person einladen' });
const invitations = (page) => page.getByRole('region', { name: 'Offene Einladungen' });

/** Type `email` into the invitation form and send it. */
async function invite(page, email) {
  await inviteForm(page).getByLabel('E-Mail-Adresse').fill(email);
  await inviteForm(page).getByRole('button', { name: 'Einladen' }).click();
}

test('admin sees open invitations with their expiry date', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
  await openProfileAsAdmin(page);

  const item = invitations(page).getByRole('listitem').filter({ hasText: INVITATION.email });
  await expect(item).toContainText('gültig bis 16.12.2026');
});

test('admin inviting an allowed address sends it and adds it to the list', async ({ page }) => {
  await openProfileAsAdmin(page);
  const requestPromise = page.waitForRequest(
    (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/admin/invitations',
  );

  await invite(page, 'kim.neu@example.com');

  expect((await requestPromise).postDataJSON()).toEqual({ email: 'kim.neu@example.com' });
  await expect(inviteForm(page).getByRole('status')).toHaveText('Einladung an kim.neu@example.com verschickt.');
  await expect(invitations(page).getByRole('listitem').filter({ hasText: 'kim.neu@example.com' })).toBeVisible();
  await expect(inviteForm(page).getByLabel('E-Mail-Adresse')).toHaveValue('');
});

test('admin inviting another domain sees the hint and nothing is added', async ({ page }) => {
  await openProfileAsAdmin(page);

  await invite(page, 'jemand@fremd.org');

  await expect(inviteForm(page).getByRole('alert')).toHaveText('Diese Adresse liegt nicht in einer erlaubten Domain.');
  await expect(invitations(page).getByRole('listitem')).toHaveCount(1);
  await expect(inviteForm(page).getByLabel('E-Mail-Adresse')).toHaveValue('jemand@fremd.org');
});

test('admin inviting an existing account sees the hint', async ({ page }) => {
  await openProfileAsAdmin(page);

  await invite(page, ME.email);

  await expect(inviteForm(page).getByRole('alert')).toHaveText('Für diese Adresse gibt es schon ein Konto.');
});

test('admin resending an invitation calls resend and confirms it', async ({ page }) => {
  await openProfileAsAdmin(page);
  const requestPromise = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/resend'));

  await invitations(page)
    .getByRole('button', { name: `Einladung an ${INVITATION.email} erneut senden` })
    .click();

  expect(new URL((await requestPromise).url()).pathname).toBe(`/api/admin/invitations/${INVITATION.id}/resend`);
  await expect(invitations(page).getByRole('status')).toHaveText(`Neuer Link an ${INVITATION.email} verschickt.`);
});

test('admin revoking an invitation removes it from the list', async ({ page }) => {
  await openProfileAsAdmin(page);
  const requestPromise = page.waitForRequest((r) => r.method() === 'DELETE');

  await invitations(page)
    .getByRole('button', { name: `Einladung an ${INVITATION.email} widerrufen` })
    .click();

  expect(new URL((await requestPromise).url()).pathname).toBe(`/api/admin/invitations/${INVITATION.id}`);
  await expect(invitations(page).getByRole('listitem')).toHaveCount(0);
  await expect(invitations(page).getByText('Keine offenen Einladungen.')).toBeVisible();
});

test('mail failure shows the backend message', async ({ page }) => {
  await openProfileAsAdmin(page);
  await page.route('**/api/admin/invitations', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 503, json: { detail: 'Die Mail konnte gerade nicht verschickt werden.' } })
      : route.fallback(),
  );

  await invite(page, 'kim.neu@example.com');

  await expect(inviteForm(page).getByRole('alert')).toHaveText('Die Mail konnte gerade nicht verschickt werden.');
});

test('failed list load disappears once an invitation was sent', async ({ page }) => {
  await openProfileAsAdmin(page);
  // Registered after the shared mock, so it answers first; then reload the page to load the list again.
  await page.route('**/api/admin/invitations', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ status: 500, json: { detail: 'Einladungen konnten nicht geladen werden.' } })
      : route.fallback(),
  );
  await page.reload();
  await expect(invitations(page).getByRole('alert')).toHaveText('Einladungen konnten nicht geladen werden.');

  await invite(page, 'kim.neu@example.com');

  await expect(invitations(page).getByRole('listitem').filter({ hasText: 'kim.neu@example.com' })).toBeVisible();
  await expect(invitations(page).getByRole('alert')).toHaveCount(0);
});
