"""The agent's service catalog (GET /services, ADR 0005), cached so the backend keeps no list of its own."""

import asyncio
import logging
import time
from collections.abc import Callable
from typing import Any

from pydantic import BaseModel, Field, ValidationError

from .agent_client import AgentClient, AgentError
from .schemas import ServiceCategory, ServiceId

log = logging.getLogger('smile.catalog')


class CatalogEntry(BaseModel):
    """Describe one data source as the agent reports it."""

    id: ServiceId
    label: str
    reads: str = Field(min_length=1, max_length=120)  # same bounds as ServiceInfo, so one bad entry is skipped
    available: bool
    category: ServiceCategory


class ServiceCatalog:
    """Fetch the catalog from the agent and keep it for `ttl` seconds; holds no user state."""

    def __init__(
        self,
        agent: AgentClient,
        ttl: float = 300,
        retry_after: float = 30,
        timeout: float = 5,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        """Start without entries; the first call asks the agent."""
        self._agent = agent
        self._ttl = ttl
        self._retry_after = retry_after
        self._timeout = timeout
        self._clock = clock
        self._entries: list[CatalogEntry] = []
        self._next_fetch: float | None = None
        # One fetch at a time: requests arriving meanwhile wait for it instead of asking the agent again.
        self._lock = asyncio.Lock()

    async def entries(self) -> list[CatalogEntry]:
        """Return the cached entries, asking the agent again once they are older than `ttl`."""
        if self._is_fresh():  # no lock: fresh entries never wait for a running fetch
            return self._entries
        async with self._lock:
            if self._is_fresh():  # another request fetched while this one waited
                return self._entries
            return await self._fetch()

    async def refresh(self) -> list[CatalogEntry]:
        """Ask the agent now; if unreachable, mark the last entries unavailable (empty before the first answer)."""
        async with self._lock:
            return await self._fetch()

    def _is_fresh(self) -> bool:
        """Return True while the cache may be used without asking the agent."""
        return self._next_fetch is not None and self._clock() < self._next_fetch

    async def _fetch(self) -> list[CatalogEntry]:
        """Ask the agent and update the cache; the caller holds the lock."""
        try:
            raw = await self._agent.services(timeout=self._timeout)
            if not isinstance(raw, list):
                raise TypeError(f'expected a list, got {type(raw).__name__}')
        except (AgentError, ValueError, TypeError):
            # ValueError: the body is no JSON; TypeError: JSON of the wrong shape. Both count as unreachable.
            # Retry soon, but not on every request: each failed call can wait for the connect timeout.
            log.warning('Agent-Service nicht erreichbar – letzter bekannter Dienst-Katalog bleibt aktiv')
            self._next_fetch = self._clock() + self._retry_after
            # Keep names and categories for the access rule, but nothing is reachable while the agent is down.
            self._entries = [entry.model_copy(update={'available': False}) for entry in self._entries]
            return self._entries
        self._entries = [entry for item in raw if (entry := self._parse(item)) is not None]
        self._next_fetch = self._clock() + self._ttl
        return self._entries

    @staticmethod
    def _parse(item: Any) -> CatalogEntry | None:  # Any: one JSON value from the agent
        """Return the entry, or None with a warning for an unknown id or category or a malformed entry."""
        try:
            return CatalogEntry.model_validate(item)
        except ValidationError:
            service_id = item.get('id') if isinstance(item, dict) else None
            log.warning('Unbekannter Dienst im Katalog des Agents wird ignoriert: %s', service_id)
            return None
