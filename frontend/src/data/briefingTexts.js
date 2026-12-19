/** Display names of the briefing sources (IDs as in GET /api/briefings, `source`). */
export const BRIEFING_SOURCE_LABELS = {
  outlook: 'Outlook',
  calendar: 'Kalender',
};

// Weekday and date together, so German gives „Fr." with its dot (alone it is „Fr").
const DAY_FORMAT = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
const TIME_FORMAT = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Return how many calendar days `date` lies before `now`, in local time (0 today, 1 yesterday, negative ahead). */
function daysBefore(date, now) {
  const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((startOf(now) - startOf(date)) / 86400000); // round: a day has 23 or 25 h on DST changes
}

/**
 * Format when the mail arrived or the appointment starts (AGALL-154): „Heute, 19:42", „Gestern, 19:42" or else
 * „Fr. 18.12., 19:42"; empty if unknown. Home and the bell use it, so both read the same.
 */
export function formatBriefingTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = TIME_FORMAT.format(date);
  const days = daysBefore(date, new Date());
  if (days === 0) return `Heute, ${time}`;
  if (days === 1) return `Gestern, ${time}`;
  const day = DAY_FORMAT.formatToParts(date)
    .map((part) => (part.type === 'literal' && part.value.startsWith(',') ? ' ' : part.value))
    .join('');
  return `${day}, ${time}`;
}

/** Most hints the bell lists (AGALL-149). */
export const BELL_BRIEFING_LIMIT = 10;

/** Heading of the hint list in the bell panel. */
export const BELL_BRIEFINGS_HEADING = 'Neu aus E-Mail und Kalender';

/** Return the chat context for a hint (limits as ChatContext in backend/app/schemas.py). */
export function briefingContext(briefing) {
  return {
    source: BRIEFING_SOURCE_LABELS[briefing.source] ?? briefing.source,
    title: briefing.title.slice(0, 200),
    detail: `${briefing.summary} ${briefing.recommendation}`.slice(0, 1000),
  };
}

/** Hint under a granted Outlook or calendar switch, from the Microsoft connection (AGALL-149). */
export const MICROSOFT_SERVICE_HINTS = {
  notConnected: 'Microsoft-Konto nicht verbunden',
  reconnect: 'Microsoft-Konto neu verbinden',
  outlook: 'Verbunden – Hinweise zu neuen E-Mails aktiv',
  calendar: 'Verbunden – Hinweise zu neuen Terminen aktiv',
};

/** Texts of the Microsoft account block in Settings › Datenquellen. */
export const MICROSOFT_TEXTS = {
  heading: 'Microsoft-Konto',
  intro: 'SMILE liest neue Mails und Termine nur lesend und fasst sie dir auf der Startseite zusammen.',
  notConnected: 'Nicht verbunden',
  connectedAs: (email) => (email ? `Verbunden als ${email}` : 'Verbunden'),
  reconnect: 'Bitte verbinde dein Konto neu.',
  connect: 'Mit Microsoft verbinden',
  reconnectButton: 'Neu verbinden',
  disconnect: 'Trennen',
  connectedNotice: 'Dein Microsoft-Konto ist jetzt verbunden.',
  errorNotice: 'Die Verbindung mit Microsoft hat nicht geklappt. Versuch es noch einmal.',
  loadError: 'Der Verbindungsstatus konnte nicht geladen werden. Versuch es später noch einmal.',
  confirmTitle: 'Microsoft-Konto trennen?',
  confirmText: 'SMILE liest dann keine neuen Mails und Termine mehr und löscht die Hinweise dazu.',
};
