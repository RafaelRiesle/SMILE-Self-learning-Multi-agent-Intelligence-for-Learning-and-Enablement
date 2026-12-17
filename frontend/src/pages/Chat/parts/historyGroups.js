/** Date groups of the conversation history, in display order (Figma: „Heute“, „Diese Woche“, „Älter“). */
export const HISTORY_GROUPS = ['Heute', 'Diese Woche', 'Älter'];

/** Return local midnight of the Monday that starts the calendar week of `date`. */
function startOfWeek(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7)); // getDay(): Sunday 0 … Saturday 6
  return monday;
}

/** Return the history group of a conversation that was last changed at `updatedAt`; weeks start on Monday. */
export function groupOf(updatedAt, now = new Date()) {
  const date = new Date(updatedAt);
  if (date.toDateString() === now.toDateString()) return 'Heute';
  return date >= startOfWeek(now) ? 'Diese Woche' : 'Älter';
}

const timeFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' });

/** Format the date of a history row: the time for today, otherwise day and month. */
export function formatHistoryDate(updatedAt, now = new Date()) {
  const date = new Date(updatedAt);
  return date.toDateString() === now.toDateString() ? timeFormat.format(date) : dayFormat.format(date);
}

/** Split conversations whose title contains `query` (case ignored) into the history groups, newest first. */
export function groupConversations(conversations, query = '', now = new Date()) {
  const q = query.trim().toLowerCase();
  const matching = conversations
    .filter((c) => !q || c.title.toLowerCase().includes(q))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  return HISTORY_GROUPS.map((group) => ({
    group,
    items: matching.filter((c) => groupOf(c.updatedAt, now) === group),
  })).filter(({ items }) => items.length > 0);
}
