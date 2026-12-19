/** Texts for notifications (AGALL-143); the API only sends the kind, the German wording lives here. */

const NOTIFICATION_TITLES = {
  weekly_update: 'Dein Wochen-Update',
};

/** Source shown in the chat's context bar when a weekly update is opened there. */
export const WEEKLY_UPDATE_SOURCE = 'Wochen-Update';

// Limits of ChatContext in backend/app/schemas.py.
const CONTEXT_DETAIL_LIMIT = 1000;

const dateOf = (iso) => new Date(iso);

/** Return „17.12.2026“ for an ISO timestamp, in the browser's time zone. */
const formatDate = (iso) =>
  dateOf(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Return the chat context for a weekly update: source, title and its points as one line. */
export function weeklyUpdateContext(notification) {
  return {
    source: WEEKLY_UPDATE_SOURCE,
    title: `${NOTIFICATION_TITLES.weekly_update} vom ${formatDate(notification.createdAt)}`,
    detail: notification.items
      .map((item) => item.text)
      .join(' · ')
      .slice(0, CONTEXT_DETAIL_LIMIT),
  };
}
