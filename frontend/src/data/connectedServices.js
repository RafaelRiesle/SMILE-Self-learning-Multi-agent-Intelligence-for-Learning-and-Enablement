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

/** IDs of work data sources an admin grants per person (WORK_DATA_SERVICES in backend/app/schemas.py; backend/tests/contracts/test_contract_ids.py checks it). */
export const WORK_DATA_IDS = ['outlook', 'calendar', 'jira', 'confluence'];

/** Work data sources shown as grant switches in the admin user management. */
export const WORK_DATA_SERVICES = CONNECTED_SERVICES.filter((service) => WORK_DATA_IDS.includes(service.id));
