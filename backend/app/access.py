"""Which data sources a person may use: public sources always, work data sources only with an admin's grant (ADR 0003).

Every place that decides this (GET /api/services, /api/me, the agent request in /api/chat) uses ServiceAccess,
so the rule cannot drift apart.
"""

from collections.abc import Iterable

from .models import User
from .schemas import WORK_DATA_SERVICES, ServiceId

SERVICE_LABELS: dict[ServiceId, str] = {
    'artificial_analysis': 'Artificial Analysis',
    'outlook': 'Outlook',
    'calendar': 'Kalender',
    'jira': 'Jira',
    'confluence': 'Confluence',
}


class ServiceAccess:
    """Decide which data sources a person may switch on and which ones reach the agent."""

    def __init__(self, labels: dict[ServiceId, str] = SERVICE_LABELS) -> None:
        """Keep the display labels, which also fix the order of sources in messages."""
        self._labels = labels

    def is_granted(self, user: User, service_id: ServiceId) -> bool:
        """Return True for a public source or a work data source an admin granted to `user`."""
        return service_id not in WORK_DATA_SERVICES or service_id in user.granted_services

    def usable(self, user: User) -> list[ServiceId]:
        """Return the sources `user` switched on and may use; only these reach the agent."""
        return [sid for sid in user.enabled_services if self.is_granted(user, sid)]

    def ungranted(self, user: User, service_ids: Iterable[ServiceId]) -> list[ServiceId]:
        """Return the requested sources `user` may not switch on, in label order and without duplicates."""
        requested = set(service_ids)
        return [sid for sid in self._labels if sid in requested and not self.is_granted(user, sid)]

    def missing_grant_message(self, service_ids: list[ServiceId]) -> str:
        """Return the German error text for switching on work data sources without a grant."""
        labels = [self._labels[sid] for sid in service_ids]
        if not labels:
            raise ValueError('service_ids must not be empty')
        names = labels[0] if len(labels) == 1 else f'{", ".join(labels[:-1])} und {labels[-1]}'
        return f'Für {names} fehlt dir die Freigabe. Frag einen Admin.'
