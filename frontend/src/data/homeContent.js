/**
 * Inhalte der Home-Seite.
 * MODEL_RECOMMENDATIONS und AI_NEWS sind Beispieldaten – sie erscheinen nur, solange noch kein
 * Live-Überblick aus Artificial Analysis vorliegt (GET /api/insights, siehe useInsights.js).
 */

/** Einsatzzwecke der Modellkarten (IDs wie im Agent: agent_service/insights.py) */
export const USE_CASE_LABELS = {
  texts: 'E-Mails & Texte',
  planning: 'Termine & Planung',
  documents: 'Dokumente & Medien',
};

export const MODEL_RECOMMENDATIONS = [
  {
    useCase: 'E-Mails & Texte',
    model: 'Claude Sonnet 5.5',
    description: 'Ausprobieren für Formulierungen, Tonalität und das Überarbeiten von Texten.',
    href: 'https://artificialanalysis.ai/models/claude-sonnet-5-5',
  },
  {
    useCase: 'Termine & Planung',
    model: 'GPT-6.2 Sol',
    description: 'Ausprobieren für Agenden, strukturierte Abläufe und die Vorbereitung von Gesprächen.',
    href: 'https://artificialanalysis.ai/models/gpt-6-2-sol',
  },
  {
    useCase: 'Dokumente & Medien',
    model: 'Gemini 4 Neon',
    description: 'Ausprobieren, um freigegebene Texte, Bilder oder Medien inhaltlich zu erschließen.',
    href: 'https://artificialanalysis.ai/models/gemini-4-neon',
  },
];

export const AI_NEWS = [
  {
    date: '27. NOV.',
    title: 'Quasar 1.2 neu bewertet',
    description: 'Neue Modellbewertung: Fähigkeiten, Kosten und Geschwindigkeit im Vergleich.',
    href: 'https://artificialanalysis.ai/models/quasar-1-2-358b',
  },
  {
    date: '26. NOV.',
    title: 'ERNIE 5.5 Flash Preview im Vergleich',
    description: 'Eine weitere Modelloption für den Vergleich mit deinen Arbeitsaufgaben.',
    href: 'https://artificialanalysis.ai/models/ernie-5-5-flash',
  },
  {
    date: '24. NOV.',
    title: 'Intelligence Index aktualisiert',
    description: 'Version 5.0.2 bündelt neun Evaluationen zur Einordnung von KI-Modellen.',
    href: 'https://artificialanalysis.ai/methodology/intelligence-benchmarking',
  },
];

export const NEWS_SOURCE = {
  label: 'Artificial Analysis',
  href: 'https://artificialanalysis.ai',
  note: 'Artificial Analysis · Stand: 29.11.2026 · Modellzuordnung als Anwendungsidee, kein Live-Feed',
  modelsHref: 'https://artificialanalysis.ai/models',
};

/** Slides of the home card „Wochenupdate“ (Figma Home.tsx, AGALL-152), in this order. */
export const WEEKLY_SLIDES = {
  update: { eyebrow: '1 · Dein Wochen-Update', action: 'Wie geht das?' },
  models: { eyebrow: '2 · Änderungen bei den KI-Modellen', source: 'Artificial Analysis', action: 'Modelldaten' },
  news: { eyebrow: '3 · Aktuelle KI-Erkenntnisse', source: 'Artificial Analysis', action: 'Mehr erfahren' },
};
