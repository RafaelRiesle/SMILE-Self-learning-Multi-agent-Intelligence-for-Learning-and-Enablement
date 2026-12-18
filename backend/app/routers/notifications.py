"""Notifications of the logged-in person (only their own): list, mark one read, mark all read (AGALL-141).

Listing first creates this week's weekly update if it is due (AGALL-142, see app/notifications.py).
"""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import func, select, update

from ..db import DbSession
from ..models import Notification
from ..notifications import NotificationService
from ..schemas import NotificationItem, NotificationList, NotificationOut
from ..security import CurrentUser

router = APIRouter(prefix='/api/notifications', tags=['notifications'])

LIST_LIMIT = 20


def to_out(notification: Notification) -> NotificationOut:
    """Convert a stored notification into its API shape."""
    return NotificationOut(
        id=notification.id,
        kind=notification.kind,
        period_start=notification.period_start,
        items=[NotificationItem.model_validate(item) for item in notification.items],
        sources=notification.sources,
        created_at=notification.created_at,
        read=notification.read_at is not None,
    )


@router.get('', response_model=NotificationList)
async def list_notifications(request: Request, user: CurrentUser, db: DbSession) -> NotificationList:
    """Create this week's update if due, then return the newest notifications and how many are unread."""
    service: NotificationService = request.app.state.notifications
    await service.ensure_weekly_update(db, user)
    rows = await db.scalars(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(LIST_LIMIT)
    )
    unread = await db.scalar(
        select(func.count()).where(Notification.user_id == user.id, Notification.read_at.is_(None))
    )
    return NotificationList(unread_count=unread or 0, notifications=[to_out(n) for n in rows])


@router.post('/read-all', status_code=status.HTTP_204_NO_CONTENT)
async def mark_all_read(user: CurrentUser, db: DbSession) -> None:
    """Mark every unread notification of the current user as read."""
    await db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    await db.commit()


@router.post('/{notification_id}/read', status_code=status.HTTP_204_NO_CONTENT)
async def mark_read(notification_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    """Mark one own notification as read; 404 for unknown or foreign ids, so ids reveal nothing."""
    notification = await db.scalar(
        select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id)
    )
    if notification is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Benachrichtigung nicht gefunden.')
    if notification.read_at is None:  # keep the first read time
        notification.read_at = datetime.now(UTC)
        await db.commit()
