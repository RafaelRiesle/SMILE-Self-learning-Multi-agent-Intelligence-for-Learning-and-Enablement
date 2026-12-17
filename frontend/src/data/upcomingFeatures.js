/**
 * Planned features that are not built yet. Components wrap them in <ComingSoon feature="<id>">, which greys them out
 * with "Bald verfügbar". Once a feature is built, delete its entry here: every hint disappears without other changes.
 */
export const UPCOMING_FEATURES = [
  { id: 'conversationActions', description: 'Gespräche archivieren, anheften und umbenennen.' },
  { id: 'chatModes', description: 'Chat-Modi: Tool finden, Prompt verbessern und Erklären.' },
  { id: 'commandLibrary', description: 'Befehlsbibliothek mit geführten Dialogen, z. B. „Modell finden“.' },
  { id: 'historyFilter', description: 'Gespräche nach Methode, Modell und Zeitraum filtern.' },
  {
    id: 'structuredAnswers',
    description: 'Strukturierte Antworten mit Schritten, Prompt-Vorlagen, Vorher/Nachher und Prüfhinweisen.',
  },
  {
    id: 'notificationSchedule',
    description: 'Fokuszeiten, Meldungen pro Tag und die Uhrzeit für dein Wochen-Update festlegen.',
  },
  { id: 'multipleRoles', description: 'Mehrere Rollen für dein Profil auswählen.' },
  { id: 'answerFeedback', description: 'Antworten mit „War das hilfreich?“ bewerten.' },
];

/** Return the entry of a planned feature, or undefined once it is built (or the ID is unknown). */
export const getUpcomingFeature = (id) => UPCOMING_FEATURES.find((feature) => feature.id === id);

/** Return whether a feature is still planned and should show "Bald verfügbar". */
export const isUpcoming = (id) => getUpcomingFeature(id) !== undefined;
