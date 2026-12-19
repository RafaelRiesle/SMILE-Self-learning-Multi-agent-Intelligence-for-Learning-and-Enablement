/** Display names of the briefing sources (IDs as in GET /api/briefings, `source`). */
export const BRIEFING_SOURCE_LABELS = {
  outlook: 'Outlook',
  calendar: 'Kalender',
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
