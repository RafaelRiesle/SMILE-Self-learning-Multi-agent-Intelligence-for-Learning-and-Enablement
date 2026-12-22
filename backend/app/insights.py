"""
Home-Überblick aus Artificial Analysis: zwischenspeichern und bei Bedarf im Hintergrund erneuern.

- GET /api/insights liefert immer sofort den letzten gespeicherten Stand (oder nichts).
- Ist er älter als SMILE_INSIGHTS_TTL_HOURS, startet EIN Hintergrund-Abruf beim Agenten
  (pro Backend-Prozess; nach Fehlschlägen frühestens nach SMILE_INSIGHTS_RETRY_MINUTES erneut).
- So bleibt die Startseite schnell, und das Modell wird höchstens einmal pro Tag bemüht.
"""

import asyncio
import logging
import time
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from .agent_client import AgentClient, AgentError
from .models import InsightsSnapshot

log = logging.getLogger('smile.insights')


class InsightsService:
    def __init__(
        self, sessionmaker, agent: AgentClient, ttl_hours: float, retry_minutes: float, timeout: float | None = None
    ) -> None:
        self._sessionmaker = sessionmaker
        self._agent = agent
        self._timeout = timeout
        self._ttl = timedelta(hours=ttl_hours)
        self._retry_seconds = retry_minutes * 60
        self._task: asyncio.Task | None = None
        self._last_failure: float | None = None
        self.last_error: str | None = None

    @property
    def refreshing(self) -> bool:
        return self._task is not None and not self._task.done()

    async def latest(self) -> InsightsSnapshot | None:
        async with self._sessionmaker() as db:
            return await db.scalar(select(InsightsSnapshot).order_by(InsightsSnapshot.id.desc()).limit(1))

    def is_stale(self, snapshot: InsightsSnapshot | None) -> bool:
        return snapshot is None or datetime.now(UTC) - snapshot.created_at > self._ttl

    def refresh_in_background(self) -> None:
        if self.refreshing:
            return
        if self._last_failure is not None and time.monotonic() - self._last_failure < self._retry_seconds:
            return
        self._task = asyncio.create_task(self._refresh())

    async def refresh_if_stale(self) -> None:
        """Beim Start: nur abrufen, wenn nichts oder nur ein veralteter Stand gespeichert ist."""
        try:
            if self.is_stale(await self.latest()):
                self.refresh_in_background()
        except Exception:  # noqa: BLE001 – z. B. DB noch nicht migriert; der Start soll trotzdem klappen
            log.exception('Home-Überblick: gespeicherten Stand nicht lesbar')

    async def _refresh(self) -> None:
        try:
            data = await self._agent.insights(timeout=self._timeout)
            if not data.get('models'):
                # Leere Ergebnisse NICHT speichern – sonst stünde 24 h lang nichts auf der Startseite
                self._fail(
                    'Artificial Analysis hat keine Modelle geliefert. Prüfen mit: '
                    'python -m agent_service.check_insights (siehe README).'
                )
                return
            async with self._sessionmaker() as db:
                snapshot = {
                    'models': data.get('models', []),
                    'news': data.get('news', []),
                    'features': data.get('features', []),
                }
                db.add(InsightsSnapshot(data=snapshot))
                await db.commit()
        except AgentError as exc:
            self._fail(exc.message)
            return
        except Exception as exc:  # noqa: BLE001 – ein Hintergrund-Task darf nicht still sterben
            log.exception('Home-Überblick: unerwarteter Fehler')
            self._fail(f'Unerwarteter Fehler beim Abruf ({type(exc).__name__}).')
            return
        self._last_failure = self.last_error = None
        log.info('Home-Überblick aktualisiert')

    def _fail(self, message: str) -> None:
        self._last_failure, self.last_error = time.monotonic(), message
        log.warning('Home-Überblick nicht aktualisiert: %s', message)

    async def wait(self) -> None:
        """Nur für Tests: laufenden Abruf abwarten."""
        if self._task:
            await asyncio.gather(self._task, return_exceptions=True)

    async def aclose(self) -> None:
        """Beim Herunterfahren: laufenden Abruf abbrechen (vor dem Schließen von DB und Agent-Client)."""
        if self._task is not None and not self._task.done():
            self._task.cancel()
        await self.wait()
