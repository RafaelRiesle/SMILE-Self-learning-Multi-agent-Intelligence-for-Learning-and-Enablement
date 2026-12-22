/**
 * Inhalte der Home-Seite.
 * MICROSOFT_FEATURES und AI_NEWS sind Beispieldaten für die Wochenupdate-Karte – sie erscheinen nur, solange
 * der Live-Überblick (GET /api/insights, siehe useInsights.js) noch keine Funktionen bzw. Neuerungen hat.
 */

/**
 * Use cases of the agent's model picks (IDs as in agent_service/insights.py). The weekly card no longer shows the
 * models (AGALL-167); the labels stay so the contract test keeps checking the IDs (test_contract_ids.py).
 */
export const USE_CASE_LABELS = {
  texts: 'E-Mails & Texte',
  planning: 'Termine & Planung',
  documents: 'Dokumente & Medien',
};

/** Labels of the Microsoft 365 products (IDs as FeatureProduct in agent_service/insights.py, AGALL-165). */
export const PRODUCT_LABELS = {
  teams: 'Teams',
  outlook: 'Outlook',
  word: 'Word',
  excel: 'Excel',
  powerpoint: 'PowerPoint',
  copilot: 'Copilot',
};

/** Sample features for the slide „Neu in Microsoft 365“ while the overview has none (AGALL-167). */
export const MICROSOFT_FEATURES = [
  {
    product: 'teams',
    title: 'Copilot fasst lange Chats zusammen',
    benefit: 'Nach dem Urlaub weißt du in einer Minute, was besprochen wurde.',
    tryPrompt: 'Wie lasse ich mir einen langen Teams-Chat von Copilot zusammenfassen?',
    url: 'https://learn.microsoft.com/copilot/microsoft-365/release-notes',
  },
  {
    product: 'outlook',
    title: 'Antwortentwürfe im eigenen Stil',
    benefit: 'Copilot übernimmt Ton und Anrede aus deinen bisherigen Mails.',
    tryPrompt: 'Wie schreibe ich mit Copilot in Outlook eine Antwort in meinem Stil?',
    url: 'https://learn.microsoft.com/copilot/microsoft-365/release-notes',
  },
  {
    product: 'excel',
    title: 'Formeln in normaler Sprache',
    benefit: 'Du beschreibst, was du ausrechnen willst, und Copilot baut die Formel.',
    tryPrompt: 'Wie lasse ich mir in Excel von Copilot eine Formel erstellen und erklären?',
    url: 'https://learn.microsoft.com/copilot/microsoft-365/release-notes',
  },
];

/** Sample insights for the slide „Neu bei KI-Modellen“: what you can now do better, each with a question. */
export const AI_NEWS = [
  {
    date: '2026-12-15',
    title: 'Lange PDFs zuverlässiger zusammenfassen',
    description: 'Neue Modelle verlieren bei langen Dokumenten kaum noch Details.',
    tryPrompt: 'Wie fasse ich ein langes PDF mit KI zuverlässig in fünf Punkten zusammen?',
    href: 'https://artificialanalysis.ai/models',
  },
  {
    date: '2026-12-12',
    title: 'Natürlicher auf Deutsch schreiben',
    description: 'Mehrere Modelle formulieren flüssiger und treffen Fachbegriffe besser.',
    tryPrompt: 'Formuliere eine kurze, freundliche E-Mail an mein Team zum Jahresabschluss.',
    href: 'https://artificialanalysis.ai/models',
  },
  {
    date: '2026-12-09',
    title: 'Schnelle Antworten für Alltagsfragen',
    description: 'Kleine Modelle antworten fast ohne Wartezeit und reichen oft völlig aus.',
    tryPrompt: 'Wann reicht ein schnelles, kleines KI-Modell und wann brauche ich ein großes?',
    href: 'https://artificialanalysis.ai/models',
  },
];

/** Fallback link for insights without an own URL. */
export const NEWS_SOURCE = {
  modelsHref: 'https://artificialanalysis.ai/models',
};

/** Slides of the home card „Wochenupdate“ (Figma Home.tsx, AGALL-152; slides 2 and 3 since AGALL-167), in this order. */
export const WEEKLY_SLIDES = {
  update: { eyebrow: '1 · Dein Wochen-Update', action: 'Im Chat besprechen' },
  microsoft: { eyebrow: '2 · Neu in Microsoft 365', source: 'Microsoft Learn' },
  news: { eyebrow: '3 · Neu bei KI-Modellen', source: 'Artificial Analysis' },
};

/** Labels of the actions on the entries of slides 2 and 3 (AGALL-167). */
export const TRY_IT = {
  action: 'Im Chat ausprobieren',
  hint: 'So probierst du es aus',
};
