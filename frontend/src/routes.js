/** Alle URL-Pfade an einer Stelle. */
export const ROUTES = {
  login: '/login',
  invitation: '/einladung',
  forgotPassword: '/passwort-vergessen',
  resetPassword: '/passwort-zuruecksetzen',
  onboarding: '/einrichtung',
  home: '/',
  chat: '/chat',
  settings: '/einstellungen',
  // Old addresses from before AGALL-136; they redirect to the matching settings section.
  legacyProfile: '/profil',
  legacyNotifications: '/benachrichtigungen',
};

/** Section of the page "Profil & Einstellungen" (IDs in src/data/settingsItems.js). */
export const settingsSection = (sectionId) => `${ROUTES.settings}/${sectionId}`;

/** Neues Gespräch zu einem Beispiel-Anlass (mail | termin) */
export const chatWithScenario = (scenarioId) => `${ROUTES.chat}/${scenarioId}`;

/** Gespeichertes Gespräch aus dem Verlauf */
export const chatConversation = (conversationId) => `${ROUTES.chat}/verlauf/${conversationId}`;
