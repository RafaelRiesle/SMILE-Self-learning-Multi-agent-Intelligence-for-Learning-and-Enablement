/**
 * Beispiel-Anlässe (E-Mail / Termin), zu denen SMILE einen KI-Tipp gibt.
 * Werden auf Home (Impulse), im Chat und bei Benachrichtigungen verwendet.
 * Später durch Daten aus dem Backend ersetzbar.
 */

export const CHAT_SCENARIOS = {
  mail: {
    id: 'mail',
    source: 'E-Mail',
    entryLabel: 'KI-Tipp zu meiner Beispiel-Mail',
    topic: 'KI-Tipp zu deiner E-Mail',
    title: 'Projektstatus für Freitag',
    detail: 'Team Nord · Bitte fasse den aktuellen Stand zusammen.',
    question: 'Welche Methode könnte ich für diese Mail ausprobieren?',
    tip: (name) => `Hey ${name}, probiere einen Rollen-Prompt mit Claude Sonnet 5.5 für diese Mail.`,
    homeWhy: 'Warum? Die Mail bittet um eine Zusammenfassung.',
    chatWhy: 'Warum? Eine klare Rolle oder Struktur gibt dem Modell Orientierung.',
    method: 'Rollen-Prompt',
    model: 'Claude Sonnet 5.5',
    steps: [
      'Lege eine Rolle fest, z. B. „Du bist Projektleiter:in von Team Nord“.',
      'Füge den aktuellen Projektstand als Stichpunkte ein.',
      'Bitte um eine kurze Zusammenfassung für die Antwort-Mail.',
    ],
    prompt:
      'Du bist Projektleiter:in von Team Nord. Fasse den folgenden Projektstand in drei Sätzen für eine Status-Mail zusammen: …',
  },
  termin: {
    id: 'termin',
    source: 'Kalender',
    entryLabel: 'KI-Tipp zu meinem Beispiel-Termin',
    topic: 'KI-Tipp zu deinem Termin',
    title: 'Projekt-Kick-off',
    detail: 'Montag · 10:00–10:30 Uhr · Neues Projekt abstimmen.',
    question: 'Welche Methode könnte ich für diesen Termin ausprobieren?',
    tip: (name) =>
      `Hey ${name}, probiere eine Agenda in drei Schritten mit GPT-6.2 Sol für diesen Termin.`,
    homeWhy: 'Warum? Ein Kick-off braucht klare nächste Schritte.',
    chatWhy: 'Warum? Eine feste Struktur hilft, im Termin zu klaren Ergebnissen zu kommen.',
    method: 'Agenda in drei Schritten',
    model: 'GPT-6.2 Sol',
    steps: [
      'Beschreibe Ziel und Teilnehmende des Kick-offs.',
      'Lass dir eine Agenda mit drei Blöcken und Zeitangaben vorschlagen.',
      'Ergänze zum Schluss offene Fragen und nächste Schritte.',
    ],
    prompt:
      'Erstelle eine Agenda in drei Schritten für ein 30-minütiges Projekt-Kick-off. Ziel: …',
  },
};

export const SCENARIO_LIST = Object.values(CHAT_SCENARIOS);
