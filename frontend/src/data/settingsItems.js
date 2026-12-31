/**
 * Texts of the page "Profil & Einstellungen": sections (left navigation, each with its Figma icon) and one entry per
 * setting.
 * `label` names the setting, `plain` (optional) explains it in one line below it, `why` and `effect` fill the context help
 * ("Warum fragt SMILE das?" / "Was ändert sich?"). Option IDs and labels stay in profileOptions.js and
 * notificationOptions.js.
 */

export const SETTINGS_SECTIONS = [
  {
    id: 'ueber-dich',
    icon: 'user',
    label: 'Über dich',
    intro: 'Deine Angaben, damit Antworten und Beispiele zu deinem Arbeitsalltag passen.',
    items: ['name', 'position', 'aiExperience', 'answerStyle'],
  },
  {
    id: 'benachrichtigungen',
    icon: 'bell',
    label: 'Impulse & Benachrichtigungen',
    intro: 'Du steuerst, wann und wie ausführlich SMILE dir neue Möglichkeiten zeigt.',
    items: ['notificationsAllowed', 'rhythm', 'detail', 'updateDay'],
  },
  {
    id: 'datenquellen',
    icon: 'database',
    label: 'Datenquellen',
    intro: 'Was SMILE als Kontext lesen darf. Immer nur lesen.',
    items: ['dataSources'],
  },
  {
    id: 'konto',
    icon: 'key',
    label: 'Konto',
    intro: 'Anmeldung, Passwort und dein Konto bei SMILE.',
    items: ['account', 'password', 'deleteAccount'],
  },
  {
    id: 'verwaltung',
    icon: 'users',
    label: 'Verwaltung',
    intro: 'Personen einladen und Arbeitsdaten pro Person freigeben.',
    items: ['invite', 'invites', 'people'],
    adminOnly: true,
  },
];

export const SETTINGS_ITEMS = {
  name: {
    label: 'Dein Name',
    plain: 'So spricht SMILE dich an.',
    why: 'Mit deinem Namen wirken Antworten und Hinweise persönlicher.',
    effect: 'SMILE begrüßt dich im Chat und auf der Startseite mit diesem Namen.',
  },
  position: {
    label: 'Rolle',
    plain: 'Damit Beispiele zu deinen Aufgaben passen.',
    why: 'Eine Projektleitung braucht andere Beispiele als das Marketing. Deine Rolle hilft SMILE, passende Methoden auszuwählen.',
    effect: 'Beispiele, Methoden und Tipps orientieren sich an dieser Rolle.',
  },
  aiExperience: {
    label: 'KI-Erfahrung',
    plain: 'Damit Erklärungen zu deinem Kenntnisstand passen.',
    why: 'Wer gerade anfängt, braucht andere Erklärungen als jemand, der KI jeden Tag nutzt. So bekommst du weder zu viel noch zu wenig Hintergrund.',
    effect:
      'Einsteiger:innen bekommen Fachbegriffe erklärt und einen Beispiel-Prompt zum Kopieren; mit mehr Erfahrung nennt SMILE Methoden direkt beim Namen und auch ihre Grenzen.',
  },
  answerStyle: {
    label: 'Antwortstil',
    plain: 'So ausführlich antwortet dein KI-Begleiter.',
    why: 'Manche wollen schnell die Kernaussage, andere lieber Beispiele oder Hintergründe.',
    effect: 'Neue Antworten im Chat werden kürzer, enthalten Beispiele oder gehen mehr in die Tiefe.',
  },
  notificationsAllowed: {
    label: 'Benachrichtigungen erlauben',
    plain: 'Hinweise zu neuen Terminen und relevanten E-Mails.',
    why: 'SMILE zeigt dir nur dann von sich aus Ideen, wenn du das ausdrücklich erlaubst.',
    effect: 'Mit Erlaubnis gelten Rhythmus und Detailgrad unten. Ohne Erlaubnis meldet sich SMILE nicht von selbst.',
  },
  rhythm: {
    label: 'Wie oft möchtest du einen Hinweis?',
    plain: 'Lege den Rhythmus vorab fest. Aktiv wird er erst mit deiner Erlaubnis.',
    why: 'Zu viele Hinweise stören, zu wenige verpassen gute Gelegenheiten. Du entscheidest, was zu deinem Tag passt.',
    effect: 'Hinweise kommen einzeln, stündlich gebündelt oder einmal täglich als Überblick.',
  },
  detail: {
    label: 'Wie viel Detail soll ein Hinweis enthalten?',
    plain: 'Kurz: Anlass, Modell und Tipp. Mit Begründung: zusätzlich, warum der Vorschlag passt.',
    why: 'Eine kurze Meldung ist schnell gelesen, eine Begründung hilft beim Einschätzen.',
    effect: 'Hinweise enthalten nur den Tipp oder zusätzlich, warum er zu deinem Anlass passt.',
  },
  updateDay: {
    label: 'Wöchentliches KI-Update',
    plain: 'An diesem Wochentag erhältst du neue Tipps.',
    why: 'Ein fester Tag macht das Update planbar, statt dass es zwischendurch auftaucht.',
    effect: 'Dein Wochen-Update auf der Startseite erscheint an diesem Tag.',
  },
  dataSources: {
    label: 'Datenquellen',
    why: 'Mit Zugriff auf deine Arbeitsdaten kann SMILE Fragen zu deinen Tickets oder Seiten beantworten.',
    effect:
      'Eingeschaltete Quellen darf SMILE lesen, nie ändern. Arbeitsdaten sind aus, bis ein Admin sie für dich freigibt.',
  },
  account: {
    label: 'Anmeldung',
    plain: 'Mit dieser E-Mail-Adresse meldest du dich an.',
    why: 'Dein Konto hält Profil, Gespräche und Einstellungen zusammen.',
    effect: 'Abmelden beendet die Sitzung auf diesem Gerät. Deine Daten bleiben gespeichert.',
  },
  password: {
    label: 'Passwort ändern',
    why: 'Ein eigenes, sicheres Passwort schützt deine Gespräche und Angaben.',
    effect: 'Danach meldest du dich mit dem neuen Passwort an.',
  },
  deleteAccount: {
    label: 'Konto löschen',
    why: 'Du entscheidest selbst, ob SMILE deine Daten weiter speichert.',
    effect: 'Alles wird sofort gelöscht und lässt sich nicht wiederherstellen.',
  },
  invite: {
    label: 'Person einladen',
    plain: 'Der Link gilt 7 Tage und funktioniert nur einmal.',
    why: 'Nur eingeladene Personen können SMILE nutzen.',
    effect: 'Die Person bekommt einen persönlichen Link per E-Mail.',
  },
  invites: {
    label: 'Offene Einladungen',
    plain: 'Noch nicht angenommene Einladungen.',
    why: 'Damit du siehst, wer noch fehlt.',
    effect: 'Zurückgezogene Links funktionieren sofort nicht mehr.',
  },
  people: {
    label: 'Personen',
    plain:
      'Arbeitsdaten sind standardmäßig aus. Schalte sie pro Person frei, danach schaltet die Person sie selbst ein.',
    why: 'Arbeitsdaten brauchen eine bewusste Freigabe.',
    effect: 'Eine Freigabe erlaubt nur das Einschalten. Lesen beginnt erst, wenn die Person selbst zustimmt.',
  },
};

/**
 * Context help for one data source row, per category of GET /api/services (Figma items.ts); the sources themselves
 * come only from the API (frontend/AGENTS.md).
 */
export const SOURCE_HELP = {
  work_data: {
    why: 'Damit Impulse zu deinen echten Aufgaben passen.',
    effect:
      'SMILE liest nur. Nichts wird gesendet, geändert oder gelöscht, und Inhalte gehen nicht automatisch an externe Modelle.',
  },
  public: {
    why: 'Damit Empfehlungen auf aktuellen, öffentlichen Daten beruhen.',
    effect: 'Öffentliche Daten ohne persönliche Inhalte. SMILE aktualisiert sie täglich.',
  },
  lockedEffect: 'Diese Quelle muss zuerst ein Admin für dich freischalten.',
  preview: {
    locked: 'Erst nach Freischaltung durch einen Admin. Bis dahin liest SMILE hier nichts.',
    on: 'Der Impuls nennt die Quelle immer oben in der Karte.',
    off: 'Die Quelle ist aus. Es erscheinen keine Impulse daraus.',
  },
};

/** Return the context help of a data source row: its label, why, effect and preview state. */
export function sourceHelp({ id, label, category }, { locked, on }) {
  const texts = SOURCE_HELP[category] ?? SOURCE_HELP.work_data;
  return {
    key: `src-${id}`,
    label,
    why: texts.why,
    effect: locked ? `${texts.effect} ${SOURCE_HELP.lockedEffect}` : texts.effect,
    preview: { label, state: locked ? 'locked' : on ? 'on' : 'off' },
  };
}

/** Return the section with this ID, or undefined. */
export const getSettingsSection = (id) => SETTINGS_SECTIONS.find((section) => section.id === id);
