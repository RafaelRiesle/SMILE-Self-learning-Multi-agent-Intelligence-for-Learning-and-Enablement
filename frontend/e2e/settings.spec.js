import { expect, test } from '@playwright/test';
import { ME, MICROSOFT_AUTHORIZATION_URL, mockApi } from './mockApi';

/** Log in through the form and land on the Home page. */
async function login(page) {
  await page.goto('/login');
  await page.getByLabel('E-Mail').fill(ME.email);
  await page.getByLabel('Passwort').fill('sehr-geheim-123');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/);
}

/** Answer PATCH /api/me like the backend: ME with the sent changes applied (the shared mock has no such route). */
async function acceptProfileChanges(page) {
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const changes = route.request().postDataJSON();
    const notifications = { ...ME.notifications, ...changes.notifications };
    return route.fulfill({ json: { ...ME, ...changes, notifications } });
  });
}

const sectionNav = (page) => page.getByRole('navigation', { name: 'Einstellungsbereiche' });
const contextHelp = (page) => page.getByRole('complementary', { name: 'Kontext-Hilfe' });
const saveStatus = (page) => page.getByRole('status').filter({ hasText: /Gespeichert|nicht gespeichert/ });

test('sidebar link opens settings with the sections for a person', async ({ page }) => {
  await mockApi(page);
  await login(page);

  await page.getByRole('link', { name: /Profil & Einstellungen/ }).click();

  await expect(page).toHaveURL(/\/einstellungen\/ueber-dich$/);
  await expect(sectionNav(page).getByRole('link')).toHaveText([
    'Über dich',
    'Impulse & Benachrichtigungen',
    'Datenquellen',
    'Konto',
  ]);
  await expect(sectionNav(page).getByText('Nur für Admins')).toHaveCount(0);
});

test('every settings section in the navigation has its icon', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.goto('/einstellungen/ueber-dich');

  const links = sectionNav(page).getByRole('link');
  await expect(links).toHaveCount(5);
  for (const link of await links.all()) {
    await expect(link.locator('svg')).toHaveCount(1);
  }
});

test('admin sees the administration section in settings', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.goto('/einstellungen');

  await expect(sectionNav(page).getByRole('link')).toHaveText([
    'Über dich',
    'Impulse & Benachrichtigungen',
    'Datenquellen',
    'Konto',
    'Verwaltung',
  ]);
  await expect(sectionNav(page).getByText('Nur für Admins')).toBeVisible();
  await expect(page.getByText('Admin-Ansicht')).toHaveCount(0);
  await sectionNav(page).getByRole('link', { name: 'Verwaltung' }).click();
  await expect(page.getByRole('region', { name: 'Personen' })).toBeVisible();
  await expect(page.getByText('Admin-Ansicht')).toBeVisible();
});

test('administration shows invite, open invitations and people with their own help', async ({ page }) => {
  await mockApi(page, { isAdmin: true });
  await login(page);
  await page.goto('/einstellungen/verwaltung');

  for (const name of ['Person einladen', 'Offene Einladungen', 'Personen']) {
    await expect(page.getByRole('region', { name })).toBeVisible();
  }
  await page.getByRole('region', { name: 'Personen' }).hover();
  await expect(contextHelp(page).getByRole('heading', { name: 'Personen' })).toBeVisible();
  await expect(contextHelp(page)).toContainText(
    'Eine Freigabe erlaubt nur das Einschalten. Lesen beginnt erst, wenn die Person selbst zustimmt.',
  );
  await page.getByRole('region', { name: 'Offene Einladungen' }).hover();
  await expect(contextHelp(page)).toContainText('Zurückgezogene Links funktionieren sofort nicht mehr.');
  await page.getByRole('region', { name: 'Person einladen' }).hover();
  await expect(contextHelp(page)).toContainText('Die Person bekommt einen persönlichen Link per E-Mail.');
});

test('administration section is closed to a person without admin role', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/verwaltung');

  await expect(page).toHaveURL(/\/einstellungen\/ueber-dich$/);
  await expect(page.getByRole('region', { name: 'Personen' })).toHaveCount(0);
});

test('old profile and notification addresses land in the matching section', async ({ page }) => {
  await mockApi(page);
  await login(page);

  await page.goto('/profil');
  await expect(page).toHaveURL(/\/einstellungen\/ueber-dich$/);
  await expect(page.getByRole('heading', { name: 'Über dich', level: 2 })).toBeVisible();

  await page.goto('/benachrichtigungen');
  await expect(page).toHaveURL(/\/einstellungen\/benachrichtigungen$/);
  await expect(page.getByRole('heading', { name: 'Impulse & Benachrichtigungen', level: 2 })).toBeVisible();
});

test('context help explains the setting under the mouse', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/ueber-dich');

  await page.getByRole('radiogroup', { name: 'Antwortstil' }).hover();

  const help = contextHelp(page);
  await expect(help.getByRole('heading', { name: 'Antwortstil' })).toBeVisible();
  await expect(help.getByRole('heading', { name: 'Warum fragt SMILE das?' })).toBeVisible();
  await expect(help.getByRole('heading', { name: 'Was ändert sich?' })).toBeVisible();
});

test('context help follows keyboard focus', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/ueber-dich');

  await page.getByRole('radio', { name: 'Führungskraft' }).focus();

  await expect(contextHelp(page).getByRole('heading', { name: 'Rolle' })).toBeVisible();
});

test('changing the answer style saves at once and shows saved', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/ueber-dich');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await page.getByRole('radio', { name: 'Ausführlich' }).click();

  expect((await patch).postDataJSON()).toEqual({ answerStyle: 'detailed' });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
  await expect(page.getByRole('radio', { name: 'Ausführlich' })).toHaveAttribute('aria-checked', 'true');
});

test('about section shows the saved AI experience and saves a change at once', async ({ page }) => {
  const session = await mockApi(page);
  session.account = { aiExperience: 'intermediate' };
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/ueber-dich');

  const levels = page.getByRole('radiogroup', { name: 'KI-Erfahrung' });
  // The chosen option adds a check mark after its label.
  await expect(levels.getByRole('radio')).toHaveText([
    /^Ich fange gerade an/,
    /^Ich nutze KI ab und zu/,
    /^Ich nutze KI regelmäßig/,
  ]);
  await expect(levels.getByRole('radio', { name: 'Ich nutze KI ab und zu' })).toHaveAttribute('aria-checked', 'true');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await levels.getByRole('radio', { name: 'Ich nutze KI regelmäßig' }).click();

  expect((await patch).postDataJSON()).toEqual({ aiExperience: 'advanced' });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
  await expect(levels.getByRole('radio', { name: 'Ich nutze KI regelmäßig' })).toHaveAttribute('aria-checked', 'true');
});

test('about section without an AI experience selects no level and shows no error', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/ueber-dich');

  const levels = page.getByRole('radiogroup', { name: 'KI-Erfahrung' });
  await expect(levels.getByRole('radio')).toHaveCount(3);
  for (const radio of await levels.getByRole('radio').all()) {
    await expect(radio).toHaveAttribute('aria-checked', 'false');
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(saveStatus(page)).toHaveCount(0);
});

test('failed save shows an error and restores the old value', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.route('**/api/me', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 500, json: { detail: 'Speichern fehlgeschlagen.' } })
      : route.fallback(),
  );
  await page.goto('/einstellungen/ueber-dich');

  await page.getByRole('radio', { name: 'Ausführlich' }).click();

  await expect(page.getByRole('alert')).toContainText('Speichern fehlgeschlagen.');
  await expect(page.getByRole('radio', { name: 'Kurz & prägnant' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Ausführlich' })).toHaveAttribute('aria-checked', 'false');
});

test('name is saved when leaving the field', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/ueber-dich');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await page.getByLabel('Dein Name').fill('Robin');
  await page.getByLabel('Dein Name').blur();

  expect((await patch).postDataJSON()).toEqual({ name: 'Robin' });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
});

test('notification rhythm saves at once', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/benachrichtigungen');
  const patch = page.waitForRequest((request) => request.method() === 'PATCH');

  await page.getByRole('radio', { name: /Einmal täglich/ }).click();

  expect((await patch).postDataJSON()).toEqual({ notifications: { rhythm: 'daily' } });
  await expect(saveStatus(page)).toHaveText('Gespeichert');
});

test('notification settings show no sample hint and no planned settings', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/benachrichtigungen');
  await expect(page.getByRole('heading', { name: 'Impulse & Benachrichtigungen', level: 2 })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'So könnte ein Hinweis aussehen' })).toHaveCount(0);
  await expect(page.getByText('SMILE · Beispiel, wird nicht gesendet')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Bald verfügbar' })).toHaveCount(0);
  await expect(page.getByText('Meldungen pro Tag')).toHaveCount(0);
});

test('failed data source switch replaces an earlier saved notice', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.route('**/api/services', (route) =>
    route.fulfill({
      json: [
        {
          id: 'artificial_analysis',
          label: 'Artificial Analysis',
          reads: 'Öffentliche Modellbewertungen',
          available: true,
          granted: true,
          category: 'public',
        },
        {
          id: 'jira',
          label: 'Jira',
          reads: 'Tickets aus deinen Projekten',
          available: true,
          granted: true,
          category: 'work_data',
        },
      ],
    }),
  );
  await page.route('**/api/me', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const { enabledServices } = route.request().postDataJSON();
    if (enabledServices.includes('jira')) {
      return route.fulfill({ status: 403, json: { detail: 'Für Jira fehlt dir die Freigabe. Frag einen Admin.' } });
    }
    return route.fulfill({ json: { ...ME, enabledServices } });
  });
  await page.goto('/einstellungen/datenquellen');

  await page.getByRole('switch', { name: 'Artificial Analysis verbinden' }).click();
  await expect(saveStatus(page)).toHaveText('Gespeichert');
  await page.getByRole('switch', { name: 'Jira verbinden' }).click();

  await expect(page.getByRole('alert')).toHaveText('Für Jira fehlt dir die Freigabe. Frag einen Admin.');
  await expect(saveStatus(page)).toHaveCount(0);
});

const microsoftAccount = (page) => page.getByRole('region', { name: 'Microsoft-Konto' });

test('microsoft account cannot be connected without a grant for outlook or calendar', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await expect(page.getByRole('switch', { name: 'Outlook verbinden' })).toBeVisible(); // service list has loaded
  await expect(microsoftAccount(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mit Microsoft verbinden' })).toHaveCount(0);
});

test('connect microsoft leads to the microsoft sign-in and shows connected afterwards', async ({ page, baseURL }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  const signIns = [];
  // Stand-in for Microsoft: the backend's callback redirects back with ?microsoft=connected.
  await page.route('https://login.microsoftonline.com/**', (route) => {
    signIns.push(route.request().url());
    session.microsoft = { state: 'connected', accountEmail: 'testperson@example.com', lastCheckedAt: null };
    return route.fulfill({
      status: 302,
      headers: { location: `${baseURL}/einstellungen/datenquellen?microsoft=connected` },
    });
  });
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await expect(microsoftAccount(page).getByText('Nicht verbunden')).toBeVisible();
  await microsoftAccount(page).getByRole('button', { name: 'Mit Microsoft verbinden' }).click();

  await expect(page).toHaveURL(/\/einstellungen\/datenquellen\?microsoft=connected$/);
  expect(signIns).toEqual([MICROSOFT_AUTHORIZATION_URL]);
  await expect(microsoftAccount(page).getByRole('status')).toHaveText('Dein Microsoft-Konto ist jetzt verbunden.');
  await expect(microsoftAccount(page).getByText('Verbunden als testperson@example.com')).toBeVisible();
});

test('failed microsoft sign-in shows an error after returning', async ({ page }) => {
  await mockApi(page, { grantedServices: ['calendar'] });
  await login(page);
  await page.goto('/einstellungen/datenquellen?microsoft=error');

  await expect(microsoftAccount(page).getByRole('alert')).toHaveText(
    'Die Verbindung mit Microsoft hat nicht geklappt. Versuch es noch einmal.',
  );
  await expect(microsoftAccount(page).getByRole('button', { name: 'Mit Microsoft verbinden' })).toBeVisible();
});

test('disconnect microsoft asks first and then shows not connected', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.microsoft = { state: 'connected', accountEmail: 'testperson@example.com', lastCheckedAt: null };
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await microsoftAccount(page).getByRole('button', { name: 'Trennen' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Microsoft-Konto trennen?' });
  await dialog.getByRole('button', { name: 'Trennen' }).click();

  await expect(dialog).toHaveCount(0);
  await expect(microsoftAccount(page).getByText('Nicht verbunden')).toBeVisible();
});

test('microsoft account asks to reconnect when the sign-in expired', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.microsoft = { state: 'reconnect_required', accountEmail: 'testperson@example.com', lastCheckedAt: null };
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await expect(microsoftAccount(page).getByText('Bitte verbinde dein Konto neu.')).toBeVisible();
  await expect(microsoftAccount(page).getByRole('button', { name: 'Neu verbinden' })).toBeVisible();
});

// Status of Outlook and calendar comes from the Microsoft connection, not from the MCP catalog (AGALL-149).
test('granted outlook says the microsoft account is not connected instead of not set up', async ({ page }) => {
  await mockApi(page, { grantedServices: ['outlook'] });
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await expect(page.getByRole('switch', { name: 'Outlook verbinden' })).toHaveAccessibleDescription(
    'Microsoft-Konto nicht verbunden',
  );
  await expect(page.getByRole('switch', { name: 'Kalender verbinden' })).toHaveAccessibleDescription(
    'Von einem Admin freizuschalten',
  );
  await expect(page.getByText('Im Backend nicht eingerichtet')).toHaveCount(0);
});

test('connected microsoft account says hints for mails and appointments are active', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook', 'calendar'] });
  session.microsoft = { state: 'connected', accountEmail: 'testperson@example.com', lastCheckedAt: null };
  session.account = { enabledServices: ['outlook', 'calendar'] }; // hints only run for switched-on sources
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  const outlook = page.getByRole('switch', { name: 'Outlook verbinden' });
  await expect(outlook).toHaveAccessibleDescription('Verbunden – Hinweise zu neuen E-Mails aktiv');
  await expect(page.getByRole('switch', { name: 'Kalender verbinden' })).toHaveAccessibleDescription(
    'Verbunden – Hinweise zu neuen Terminen aktiv',
  );

  await microsoftAccount(page).getByRole('button', { name: 'Trennen' }).click();
  await page
    .getByRole('alertdialog', { name: 'Microsoft-Konto trennen?' })
    .getByRole('button', { name: 'Trennen' })
    .click();

  await expect(outlook).toHaveAccessibleDescription('Microsoft-Konto nicht verbunden');
});

test('expired microsoft sign-in asks to reconnect next to outlook', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.microsoft = { state: 'reconnect_required', accountEmail: 'testperson@example.com', lastCheckedAt: null };
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await expect(page.getByRole('switch', { name: 'Outlook verbinden' })).toHaveAccessibleDescription(
    'Microsoft-Konto neu verbinden',
  );
});

// Figma „Datenquellen“: one row per source with what smile reads, status and switch (AGALL-151).
const dataSources = (page) => page.getByRole('region', { name: 'Datenquellen' }).getByRole('list');
const sourceRow = (page, name) =>
  dataSources(page)
    .getByRole('listitem')
    .filter({ hasText: new RegExp(`^${name}`) });

test('data sources show one row per source with what smile reads and its status', async ({ page }) => {
  const session = await mockApi(page, { grantedServices: ['outlook'] });
  session.account = { enabledServices: ['artificial_analysis'] };
  await login(page);
  await page.goto('/einstellungen/datenquellen');

  await expect(page.getByText('Was SMILE als Kontext lesen darf. Immer nur lesen.')).toBeVisible();
  await expect(dataSources(page).getByRole('listitem')).toHaveCount(9);
  // One name for the section, not three: heading and region carry it, the list inside needs none.
  await expect(page.getByRole('list', { name: 'Datenquellen' })).toHaveCount(0);
  const jira = sourceRow(page, 'Jira');
  await expect(jira.getByText('Liest: Tickets aus deinen Projekten')).toBeVisible();
  await expect(jira.getByText('Nur lesen')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Jira verbinden' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Jira verbinden' })).toHaveAccessibleDescription(
    'Von einem Admin freizuschalten',
  );
  await expect(page.getByRole('switch', { name: 'Artificial Analysis verbinden' })).toHaveAccessibleDescription(
    'Verbunden',
  );
  await expect(page.getByRole('switch', { name: 'Microsoft Learn verbinden' })).toHaveAccessibleDescription('Aus');
  await expect(
    sourceRow(page, 'Outlook').getByText('Liest: Betreff und Inhalt freigegebener Nachrichten'),
  ).toBeVisible();
});

test('context help explains the data source under the mouse or keyboard focus', async ({ page }) => {
  const session = await mockApi(page);
  session.account = { enabledServices: ['artificial_analysis'] };
  await login(page);
  await acceptProfileChanges(page);
  await page.goto('/einstellungen/datenquellen');

  await sourceRow(page, 'Jira').hover();
  await expect(contextHelp(page).getByRole('heading', { name: 'Jira' })).toBeVisible();
  await expect(contextHelp(page).getByText('Damit Impulse zu deinen echten Aufgaben passen.')).toBeVisible();
  await expect(
    contextHelp(page).getByText(/^SMILE liest nur\. .* Diese Quelle muss zuerst ein Admin für dich freischalten\.$/),
  ).toBeVisible();
  await expect(
    contextHelp(page).getByText('Erst nach Freischaltung durch einen Admin. Bis dahin liest SMILE hier nichts.'),
  ).toBeVisible();

  await sourceRow(page, 'Artificial Analysis').hover();
  await expect(contextHelp(page).getByRole('heading', { name: 'Artificial Analysis' })).toBeVisible();
  await expect(
    contextHelp(page).getByText('Damit Empfehlungen auf aktuellen, öffentlichen Daten beruhen.'),
  ).toBeVisible();
  await expect(contextHelp(page).getByText('Artificial Analysis · Beispiel')).toBeVisible();
  await expect(contextHelp(page).getByText('Der Impuls nennt die Quelle immer oben in der Karte.')).toBeVisible();

  await page.getByRole('switch', { name: 'Microsoft Learn verbinden' }).focus();
  await expect(contextHelp(page).getByRole('heading', { name: 'Microsoft Learn' })).toBeVisible();
  await expect(contextHelp(page).getByText('Die Quelle ist aus. Es erscheinen keine Impulse daraus.')).toBeVisible();

  // Switching the source under the focus updates the preview without moving the focus away.
  await page.getByRole('switch', { name: 'Microsoft Learn verbinden' }).press('Space');
  await expect(page.getByRole('switch', { name: 'Microsoft Learn verbinden' })).toBeChecked();
  await expect(contextHelp(page).getByText('Microsoft Learn · Beispiel')).toBeVisible();
  await expect(contextHelp(page).getByText('Die Quelle ist aus. Es erscheinen keine Impulse daraus.')).toHaveCount(0);
});
