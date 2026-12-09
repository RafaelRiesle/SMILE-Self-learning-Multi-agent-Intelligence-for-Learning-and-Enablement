/** Alle URL-Pfade an einer Stelle. */
export const ROUTES = {
  login: '/login',
  invitation: '/einladung',
  forgotPassword: '/passwort-vergessen',
  resetPassword: '/passwort-zuruecksetzen',
  onboarding: '/einrichtung',
  home: '/',
  chat: '/chat',
  profile: '/profil',
  notifications: '/benachrichtigungen',
};

/** Neues Gespräch zu einem Beispiel-Anlass (mail | termin) */
export const chatWithScenario = (scenarioId) => `${ROUTES.chat}/${scenarioId}`;

/** Gespeichertes Gespräch aus dem Verlauf */
export const chatConversation = (conversationId) => `${ROUTES.chat}/verlauf/${conversationId}`;
