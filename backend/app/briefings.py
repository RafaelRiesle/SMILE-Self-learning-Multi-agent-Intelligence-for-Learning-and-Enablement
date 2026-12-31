"""Check connected Microsoft accounts for new mails and appointments and turn them into briefing cards (ADR 0006).

One round per interval and process. Per person, the notification rhythm decides whether the round reads Microsoft
("event": every round, "hourly"/"daily": once the window since the last check has passed), and only the sources
ServiceAccess allows are read; Graph delta queries say what changed since the last check. The agent is called only
when something is new, and never with an open database transaction. Tokens are never logged; log lines name the user
id only.
"""

import asyncio
import logging
import uuid
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from .access import ServiceAccess
from .agent_client import AgentBriefing, AgentBriefingItem, AgentClient, AgentError, AgentProfile
from .catalog import ServiceCatalog
from .microsoft import DeltaPage, GraphClient, GraphError, GraphItem, MicrosoftAuthError, MicrosoftOAuth, TokenCipher
from .models import MicrosoftConnection, User, WorkBriefing
from .schemas import BriefingSource, Rhythm

log = logging.getLogger('smile.briefings')
SOURCES: list[BriefingSource] = ['outlook', 'calendar']
CALENDAR_WINDOW = timedelta(days=14)
MAX_ITEMS = 20  # per agent call: BriefingRequest.items in agent/agent_service/schemas.py
# Per check: an hourly or daily round can bring many mails, so they go to the agent in batches of MAX_ITEMS.
# The cap bounds paid LLM calls per person and round (5 batches); older items beyond it get no card.
MAX_ITEMS_PER_CHECK = 100
# Shortest time between two checks of one account per notification rhythm (AGALL-160); "event" checks every round.
RHYTHM_WINDOWS: dict[Rhythm, timedelta] = {
    'event': timedelta(0),
    'hourly': timedelta(hours=1),
    'daily': timedelta(days=1),
}


class BriefingWatcher:
    """Run the check for every connected account, once now or every interval in the background."""

    def __init__(
        self,
        sessionmaker: async_sessionmaker[AsyncSession],
        catalog: ServiceCatalog,
        agent: AgentClient,
        oauth: MicrosoftOAuth,
        graph: GraphClient,
        cipher: TokenCipher,
        interval_minutes: float,
    ) -> None:
        """Keep the database, catalog, agent and Microsoft helpers; nothing runs until start() or check_all()."""
        self._sessionmaker = sessionmaker
        self._catalog = catalog
        self._agent = agent
        self._oauth = oauth
        self._graph = graph
        self._cipher = cipher
        self._interval = interval_minutes * 60
        self._lock = asyncio.Lock()  # one check at a time per process
        self._task: asyncio.Task | None = None

    def start(self) -> None:
        """Start the background loop (once)."""
        if self._task is None:
            self._task = asyncio.create_task(self._loop())

    async def aclose(self) -> None:
        """Stop the background loop before the database and HTTP clients close."""
        if self._task is not None:
            self._task.cancel()
            await asyncio.gather(self._task, return_exceptions=True)
            self._task = None

    async def _loop(self) -> None:
        """Check, then wait one interval, until the app stops."""
        while True:
            await self.check_all()
            await asyncio.sleep(self._interval)

    async def check_all(self, now: datetime | None = None) -> None:
        """Check every connected account once; one person's failure does not stop the others."""
        # One time for the whole round: rhythm windows count from round start to round start, so a round exactly one
        # window later is due (a time taken after the Graph calls would be a few seconds late and skip it).
        started = now or datetime.now(UTC)
        async with self._lock:
            try:
                access = ServiceAccess(await self._catalog.entries())
                async with self._sessionmaker() as db:
                    user_ids = list(
                        await db.scalars(
                            select(MicrosoftConnection.user_id).where(MicrosoftConnection.state == 'connected')
                        )
                    )
            except Exception:  # noqa: BLE001 – a background loop must not die, e.g. while the DB restarts
                log.exception('Briefings: could not list connected accounts')
                return
            for user_id in user_ids:
                try:
                    await self._check(user_id, access, started)
                except Exception as exc:  # noqa: BLE001 – never log the exception text: it could hold Graph data
                    log.warning('Briefings: check failed for user %s (%s)', user_id, type(exc).__name__)

    async def _check(self, user_id: uuid.UUID, access: ServiceAccess, started: datetime) -> None:
        """Check one account: refresh the token, read the deltas and create cards for new items."""
        async with self._sessionmaker() as db:
            user = await db.get(User, user_id)
            connection = await db.get(MicrosoftConnection, user_id)
            if user is None or connection is None or connection.state != 'connected':
                return
            if not self._is_due(user.notification_rhythm, connection.last_checked_at, started):
                return  # the person bundles hints hourly or daily: not even a token refresh before then
            usable = access.usable(user)
            sources = [source for source in SOURCES if source in usable]
            if not sources:
                return  # no grant or switched off: not even a token refresh (ADR 0003)
            profile = AgentProfile(
                name=user.name,
                position=user.position,
                answer_style=user.answer_style,
                update_day=user.update_day,
                ai_experience=user.ai_experience,
            )
            encrypted, connected_at = connection.refresh_token_encrypted, connection.created_at
            links: dict[BriefingSource, str | None] = {
                'outlook': connection.mail_delta_link,
                'calendar': connection.calendar_delta_link,
            }

        try:
            tokens = await self._oauth.refresh(self._cipher.decrypt(encrypted))
            if tokens.refresh_token:  # Microsoft rotates it; the old one may stop working
                await self._update(
                    user_id, connected_at, refresh_token_encrypted=self._cipher.encrypt(tokens.refresh_token)
                )
            pages = {
                source: await self._delta(source, tokens.access_token, links[source], connected_at)
                for source in sources
            }
        except MicrosoftAuthError:
            await self._update(user_id, connected_at, state='reconnect_required')
            log.warning('Briefings: Microsoft rejected the token of user %s; they have to connect again', user_id)
            return
        except GraphError as exc:
            log.warning('Briefings: Microsoft not reachable for user %s (%s)', user_id, exc)
            return

        new_links = {f'{"mail" if s == "outlook" else "calendar"}_delta_link': p.delta_link for s, p in pages.items()}
        candidates = [
            item
            for source, page in pages.items()
            if links[source] is not None  # the first round is the baseline: old items get no card
            for item in page.items
            if self._is_new(item, connected_at)
        ]
        items = await self._without_known(user_id, candidates)
        if not items:
            await self._update(user_id, connected_at, last_checked_at=started, **new_links)
            return

        await self._update(user_id, connected_at, last_checked_at=started)
        briefings: list[AgentBriefing] = []
        failed = False
        for start in range(0, len(items), MAX_ITEMS):
            batch = items[start : start + MAX_ITEMS]
            try:
                briefings += await self._agent.briefings(profile=profile, items=[self._agent_item(i) for i in batch])
            except AgentError as exc:
                # Keep the old delta links: the next check gets the rest again; cards from earlier batches stay.
                log.warning('Briefings: agent failed for user %s (%s)', user_id, exc.status_code)
                failed = True
                break
        if not briefings:
            return
        by_id = {item.item_id: item for item in items}
        rows = [
            {
                'user_id': user_id,
                'source': by_id[b.item_id].source,
                'graph_item_id': b.item_id,
                'title': by_id[b.item_id].subject or '(ohne Betreff)',
                'occurred_at': by_id[b.item_id].occurred_at,
                'summary': b.summary,
                'recommendation': b.recommendation,
                'method': b.method,
                'recommended_model': b.recommended_model,
            }
            for b in briefings
            if b.item_id in by_id
        ]
        async with self._sessionmaker() as db:
            # Lock the connection: a disconnect or reconnect during the agent call must not get cards back.
            connection = await db.get(MicrosoftConnection, user_id, with_for_update=True)
            if connection is None or connection.created_at != connected_at:
                return
            if rows:
                await db.execute(
                    insert(WorkBriefing)
                    .values(rows)
                    .on_conflict_do_nothing(constraint='uq_work_briefings_user_source_item')
                )
            if not failed:
                await self._apply(db, user_id, connected_at, new_links)
            await db.commit()
        log.info('Briefings: %d new cards for user %s', len(rows), user_id)

    async def _delta(
        self, source: BriefingSource, access_token: str, link: str | None, connected_at: datetime
    ) -> DeltaPage:
        """Read one source's changes; a new calendar round watches the next 14 days."""
        if source == 'outlook':
            return await self._graph.mail_delta(access_token, link, since=connected_at)
        now = datetime.now(UTC)
        return await self._graph.calendar_delta(access_token, link, start=now, end=now + CALENDAR_WINDOW)

    @staticmethod
    def _is_due(rhythm: Rhythm, last_checked_at: datetime | None, now: datetime) -> bool:
        """Return True when the account was never checked or its rhythm's window has passed since the last check."""
        if last_checked_at is None:
            return True  # a newly connected account gets its baseline at once
        return now - last_checked_at >= RHYTHM_WINDOWS[rhythm]

    @staticmethod
    def _is_new(item: GraphItem, connected_at: datetime) -> bool:
        """Return True for an item that was added after the account was connected (not a read flag on an old one)."""
        return not item.removed and item.created_at is not None and item.created_at > connected_at

    async def _without_known(self, user_id: uuid.UUID, items: list[GraphItem]) -> list[GraphItem]:
        """Drop items that already have a card and keep the newest MAX_ITEMS_PER_CHECK."""
        if not items:
            return []
        async with self._sessionmaker() as db:
            result = await db.execute(
                select(WorkBriefing.source, WorkBriefing.graph_item_id).where(
                    WorkBriefing.user_id == user_id,
                    WorkBriefing.graph_item_id.in_([i.item_id for i in items]),
                )
            )
            known = {(source, item_id) for source, item_id in result}
        unique = {(i.source, i.item_id): i for i in items if (i.source, i.item_id) not in known}
        newest = sorted(unique.values(), key=lambda i: i.created_at or datetime.min.replace(tzinfo=UTC), reverse=True)
        return newest[:MAX_ITEMS_PER_CHECK]

    @staticmethod
    def _agent_item(item: GraphItem) -> AgentBriefingItem:
        """Turn a Graph item into the agent's BriefingItem; mail text goes only as subject, sender and preview."""
        return AgentBriefingItem(
            item_id=item.item_id,
            source=item.source,
            subject=item.subject,
            sender=item.sender,
            occurred_at=item.occurred_at,
            ends_at=item.ends_at,
            preview=item.preview,
        )

    async def _update(self, user_id: uuid.UUID, connected_at: datetime, **values: object) -> None:
        """Set columns of one connection in its own short transaction."""
        async with self._sessionmaker() as db:
            await self._apply(db, user_id, connected_at, values)
            await db.commit()

    @staticmethod
    async def _apply(
        db: AsyncSession, user_id: uuid.UUID, connected_at: datetime, values: Mapping[str, object]
    ) -> None:
        """Set columns of the connection this check started with; skip it if the person disconnected or reconnected."""
        connection = await db.get(MicrosoftConnection, user_id)
        if connection is not None and connection.created_at == connected_at:
            for name, value in values.items():
                setattr(connection, name, value)
