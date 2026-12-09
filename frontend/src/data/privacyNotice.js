/**
 * Privacy notice shown before registration (AGALL-116).
 * Provisional text: the legally reviewed version comes from the team or the practice partner
 * and replaces SECTIONS; keep `DRAFT` true until then.
 */

export const DRAFT = true;

/** Short notice on the registration page. */
export const SUMMARY =
  'SMILE speichert deinen Namen, deine E-Mail-Adresse und deine Gespräche. Damit SMILE antworten kann, ' +
  'gehen deine Chat-Nachrichten an das KI-Modell von DeepSeek.';

/** Full text in the dialog: one heading per section, each with one or more paragraphs. */
export const SECTIONS = [
  {
    heading: 'Welche Daten SMILE speichert',
    paragraphs: [
      'Für dein Konto speichert SMILE deine E-Mail-Adresse, deinen Namen und dein Passwort (nur als Hash, nie im Klartext). ' +
        'Dazu kommen die Angaben aus der Einrichtung, zum Beispiel deine Rolle und wie ausführlich SMILE antworten soll.',
      'Deine Gespräche mit SMILE werden gespeichert, damit du sie im Verlauf wiederfindest und SMILE den Zusammenhang kennt.',
    ],
  },
  {
    heading: 'Weitergabe an DeepSeek',
    paragraphs: [
      'Die Antworten erzeugt ein KI-Modell von DeepSeek. Dafür sendet SMILE deine Nachricht zusammen mit dem bisherigen ' +
        'Gespräch an DeepSeek. Schreib deshalb keine vertraulichen oder besonders schützenswerten Daten in den Chat.',
    ],
  },
  {
    heading: 'Arbeitsdaten',
    paragraphs: [
      'Zugriff auf Arbeitsdaten wie Jira oder Confluence ist zunächst ausgeschaltet. Nur eine Administratorin oder ein ' +
        'Administrator kann ihn für dich und eine bestimmte Datenquelle einschalten. SMILE liest diese Daten nur und ändert nichts. ' +
        'Ist der Zugriff eingeschaltet, gehen die gelesenen Inhalte ebenfalls an DeepSeek, damit SMILE antworten kann.',
    ],
  },
  {
    heading: 'Deine Rechte',
    paragraphs: [
      'Du kannst dein Konto jederzeit im Profil löschen. Dabei werden dein Konto und deine Gespräche endgültig entfernt.',
      'Fragen zum Datenschutz beantwortet das SMILE-Team.',
    ],
  },
];
