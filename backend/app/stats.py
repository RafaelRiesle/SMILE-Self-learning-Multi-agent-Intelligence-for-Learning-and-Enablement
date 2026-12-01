"""KI-Kompass: angewendete Methoden in der aktuellen Woche (Mo 00:00 – So 23:59, lokale Zeitzone)."""

import uuid
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import MethodApplication


def start_of_week(tz_name: str, now: datetime | None = None) -> datetime:
    local = (now or datetime.now(UTC)).astimezone(ZoneInfo(tz_name))
    monday = (local - timedelta(days=local.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return monday.astimezone(UTC)


async def applied_this_week(db: AsyncSession, user_id: uuid.UUID, tz_name: str) -> int:
    return (
        await db.scalar(
            select(func.count())
            .select_from(MethodApplication)
            .where(MethodApplication.user_id == user_id, MethodApplication.applied_at >= start_of_week(tz_name))
        )
        or 0
    )
