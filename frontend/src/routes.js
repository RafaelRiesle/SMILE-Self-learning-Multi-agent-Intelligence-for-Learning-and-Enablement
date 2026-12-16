/** All URL paths in one place. */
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

/** Return the path of a section of the page "Profil & Einstellungen" (IDs in src/data/settingsItems.js). */
export const settingsSection = (sectionId) => `${ROUTES.settings}/${sectionId}`;

/** Return the path of a new conversation about a sample occasion (mail | termin). */
export const chatWithScenario = (scenarioId) => `${ROUTES.chat}/${scenarioId}`;

/** Return the path of a saved conversation from the history. */
export const chatConversation = (conversationId) => `${ROUTES.chat}/verlauf/${conversationId}`;
