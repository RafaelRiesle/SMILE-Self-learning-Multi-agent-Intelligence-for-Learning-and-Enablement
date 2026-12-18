"""
Weekly update as a notification (AGALL-142).

On the person's update day (or later in the same week) GET /api/notifications creates one weekly update from the
latest Artificial Analysis snapshot. No background job: the update is created lazily when the person opens smile,
and the unique constraint (user, kind, week) keeps it to one per week even if two requests race.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from .insights import InsightsService
from .models import Notification, User
from .schemas import DetailLevel, InsightsModel, InsightsNews, NotificationItem, Weekday

WEEKDAYS: tuple[Weekday, ...] = ('monday', 'tuesday', 'wednesday', 'thursday', 'friday')
MAX_ITEMS = 3
TEXT_LIMIT = 300  # NotificationItem.text
WHY_LIMIT = 500  # NotificationItem.why
SOURCE_ARTIFICIAL_ANALYSIS = 'Artificial Analysis'


def shorten(text: str, limit: int) -> str:
    """Cut a text to `limit` characters, ending with an ellipsis if it was longer."""
    return text if len(text) <= limit else text[: limit - 1].rstrip() + '…'


@dataclass(frozen=True)
class WeeklyUpdateContent:
    """Hold the points and sources of one weekly update."""

    items: list[NotificationItem]
    sources: list[str]


class WeeklySchedule:
    """Decide which week's update is due, counting weeks from Monday 00:00 in the given time zone."""

    def __init__(self, timezone: str, clock: Callable[[], datetime] = lambda: datetime.now(UTC)) -> None:
        """Keep the time zone and the clock; tests pass a fixed clock."""
        self._zone = ZoneInfo(timezone)
        self._clock = clock

    def due_period(self, update_day: Weekday | None) -> date | None:
        """Return the Monday of this week if the update day has come, else None; no day set counts as Monday."""
        today = self._clock().astimezone(self._zone).date()
        monday = today - timedelta(days=today.weekday())
        due = monday + timedelta(days=WEEKDAYS.index(update_day or 'monday'))
        return monday if today >= due else None


class WeeklyUpdateBuilder:
    """Turn an Artificial Analysis snapshot into at most three short points: models first, then news."""

    def build(self, data: dict, detail: DetailLevel) -> WeeklyUpdateContent | None:
        """Return the points for a snapshot's data, or None if it has neither models nor news."""
        with_why = detail == 'reasoned'
        items = [self._model_item(InsightsModel.model_validate(m), with_why) for m in data.get('models', [])]
        items += [self._news_item(InsightsNews.model_validate(n), with_why) for n in data.get('news', [])]
        if not items:
            return None
        return WeeklyUpdateContent(items=items[:MAX_ITEMS], sources=[SOURCE_ARTIFICIAL_ANALYSIS])

    @staticmethod
    def _model_item(model: InsightsModel, with_why: bool) -> NotificationItem:
        """Describe one model as "<model> von <creator>: <highlight>", leaving out what is missing."""
        text = model.model
        if model.creator:
            text += f' von {model.creator}'
        if model.highlight:
            text += f': {model.highlight}'
        return WeeklyUpdateBuilder._item(text, model.description if with_why else None)

    @staticmethod
    def _news_item(news: InsightsNews, with_why: bool) -> NotificationItem:
        """Describe one news entry by its title."""
        return WeeklyUpdateBuilder._item(news.title, news.description if with_why else None)

    @staticmethod
    def _item(text: str, why: str | None) -> NotificationItem:
        """Build a point within the contract's length limits."""
        return NotificationItem(text=shorten(text, TEXT_LIMIT), why=shorten(why, WHY_LIMIT) if why else None)


class NotificationService:
    """Create the weekly update for a person once it is due and an Artificial Analysis snapshot exists."""

    def __init__(
        self,
        insights: InsightsService,
        schedule: WeeklySchedule,
        builder: WeeklyUpdateBuilder | None = None,
    ) -> None:
        """Keep the snapshot source, the schedule and the builder."""
        self._insights = insights
        self._schedule = schedule
        self._builder = builder or WeeklyUpdateBuilder()

    async def ensure_weekly_update(self, db: AsyncSession, user: User) -> None:
        """Store this week's update for the user if allowed, due and not stored yet; otherwise do nothing."""
        if not user.notifications_allowed:
            return
        period_start = self._schedule.due_period(user.update_day)
        if period_start is None or await self._exists(db, user, period_start):
            return
        snapshot = await self._insights.latest()
        content = self._builder.build(snapshot.data, user.notification_detail) if snapshot else None
        if content is None:
            return  # no empty updates
        await db.execute(
            insert(Notification)
            .values(
                user_id=user.id,
                kind='weekly_update',
                period_start=period_start,
                items=[item.model_dump() for item in content.items],
                sources=content.sources,
            )
            .on_conflict_do_nothing(constraint='uq_notifications_user_kind_period')
        )
        await db.commit()

    @staticmethod
    async def _exists(db: AsyncSession, user: User, period_start: date) -> bool:
        """Return whether this week's update is already stored, so most requests skip reading the snapshot."""
        found = await db.scalar(
            select(Notification.id).where(
                Notification.user_id == user.id,
                Notification.kind == 'weekly_update',
                Notification.period_start == period_start,
            )
        )
        return found is not None
