/**
 * Dienste, die SMILE (nur lesend) als Kontext nutzen kann.
 * Jede ID entspricht einem MCP-Server im Backend (ServiceId in app/schemas.py).
 */
export const CONNECTED_SERVICES = [
  { id: 'artificial_analysis', label: 'Artificial Analysis' },
  { id: 'outlook', label: 'Outlook' },
  { id: 'calendar', label: 'Kalender' },
  { id: 'jira', label: 'Jira' },
  { id: 'confluence', label: 'Confluence' },
];
