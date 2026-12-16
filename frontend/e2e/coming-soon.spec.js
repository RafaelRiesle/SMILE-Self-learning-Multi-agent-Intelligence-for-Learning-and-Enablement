import { expect, test } from '@playwright/test';
import { mockApi } from './mockApi';

/** Mount ComingSoon for one feature ID on a blank app page. */
async function mount(page, feature) {
  await mockApi(page);
  await page.goto('/login');
  await page.evaluate(async (id) => {
    const { mountComingSoon } = await import('/e2e/fixtures/mountComingSoon.jsx');
    mountComingSoon(id);
  }, feature);
}

test('upcoming feature is announced as coming soon with its description', async ({ page }) => {
  await mount(page, 'conversationActions');

  const group = page.getByRole('group', { name: 'Bald verfügbar' });
  await expect(group).toHaveAttribute('aria-disabled', 'true');
  await expect(group).toHaveAccessibleDescription('Gespräche archivieren, anheften und umbenennen.');
  await expect(page.getByRole('button', { name: 'Gespräch archivieren' })).toBeDisabled();
});

test('controls of an upcoming feature cannot get keyboard focus', async ({ page }) => {
  await mount(page, 'conversationActions');

  const button = page.getByRole('button', { name: 'Gespräch archivieren' });
  await button.evaluate((element) => element.focus());
  await expect(button).not.toBeFocused();
});

test('feature missing from the upcoming list renders without coming-soon hint', async ({ page }) => {
  await mount(page, 'featureNotInList');

  await expect(page.getByRole('button', { name: 'Gespräch archivieren' })).toBeEnabled();
  await expect(page.getByText('Bald verfügbar')).toHaveCount(0);
});
