"""Which data sources a person may use: public sources always, work data sources only with an admin's grant (ADR 0003).

Every place that decides this (GET /api/services, /api/me, the agent request in /api/chat) uses ServiceAccess,
so the rule cannot drift apart. Names and categories come from the agent's service catalog (ADR 0005).
"""

from collections.abc import Iterable
from typing import Annotated

from fastapi import Depends, Request

from .catalog import CatalogEntry
from .models import User
from .schemas import WORK_DATA_SERVICES, ServiceId


class ServiceAccess:
    """Decide which data sources a person may switch on and which ones reach the agent."""

    def __init__(self, catalog: list[CatalogEntry]) -> None:
        """Keep the catalog's labels and public sources; its order is the order of sources in messages."""
        self._labels: dict[ServiceId, str] = {entry.id: entry.label for entry in catalog}
        # Public only if the agent says so AND the backend agrees; anything unknown needs a grant (safe default).
        self._public: set[ServiceId] = {
            entry.id for entry in catalog if entry.category == 'public' and entry.id not in WORK_DATA_SERVICES
        }

    def is_granted(self, user: User, service_id: ServiceId) -> bool:
        """Return True for a public source or a source an admin granted to `user`."""
        return service_id in self._public or service_id in user.granted_services

    def usable(self, user: User) -> list[ServiceId]:
        """Return the sources `user` switched on and may use; only these reach the agent."""
        return [sid for sid in user.enabled_services if self.is_granted(user, sid)]

    def ungranted(self, user: User, service_ids: Iterable[ServiceId]) -> list[ServiceId]:
        """Return the requested sources `user` may not switch on, in catalog order and without duplicates."""
        requested = list(dict.fromkeys(service_ids))
        ordered = [sid for sid in self._labels if sid in requested] + [s for s in requested if s not in self._labels]
        return [sid for sid in ordered if not self.is_granted(user, sid)]

    def missing_grant_message(self, service_ids: list[ServiceId]) -> str:
        """Return the German error text for switching on work data sources without a grant."""
        labels = [self._labels.get(sid, sid) for sid in service_ids]
        if not labels:
            raise ValueError('service_ids must not be empty')
        names = labels[0] if len(labels) == 1 else f'{", ".join(labels[:-1])} und {labels[-1]}'
        return f'Für {names} fehlt dir die Freigabe. Frag einen Admin.'


async def service_access(request: Request) -> ServiceAccess:
    """Build ServiceAccess from the app's cached service catalog (asks the agent at most every few minutes)."""
    return ServiceAccess(await request.app.state.catalog.entries())


# Put it before CurrentUser/DbSession in a signature, so a catalog fetch never holds a database connection.
Access = Annotated[ServiceAccess, Depends(service_access)]
