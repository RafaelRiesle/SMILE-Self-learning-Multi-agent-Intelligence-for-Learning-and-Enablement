"""Eigenes Profil, Einstellungen, Dienst-Schalter und KI-Kompass."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import DbSession
from ..models import Conversation, MethodApplication, User, UserService
from ..schemas import (
    MeResponse,
    MethodAppliedRequest,
    MethodAppliedResponse,
    MeUpdate,
    NotificationSettings,
)
from ..security import CurrentUser
from ..settings import Settings
from ..stats import applied_this_week

router = APIRouter(prefix='/api', tags=['me'])


async def build_me(db: AsyncSession, user: User, settings: Settings) -> MeResponse:
    """Build the /api/me answer for `user` from the database."""
    return MeResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        position=user.position,
        answer_style=user.answer_style,
        update_day=user.update_day,
        onboarded=user.onboarded_at is not None,
        notifications=NotificationSettings(
            allowed=user.notifications_allowed,
            rhythm=user.notification_rhythm,
            detail=user.notification_detail,
        ),
        enabled_services=user.enabled_services,
        applied_methods_this_week=await applied_this_week(db, user.id, settings.timezone),
        is_admin=user.is_admin,
    )


@router.get('/me', response_model=MeResponse)
async def get_me(request: Request, user: CurrentUser, db: DbSession):
    return await build_me(db, user, request.app.state.settings)


@router.patch('/me', response_model=MeResponse)
async def update_me(body: MeUpdate, request: Request, user: CurrentUser, db: DbSession):
    if body.name is not None:
        user.name = ' '.join(body.name.split()) or user.name
    for field in ('position', 'answer_style', 'update_day'):
        value = getattr(body, field)
        if value is not None:
            setattr(user, field, value)
    if body.onboarded is not None:
        user.onboarded_at = (user.onboarded_at or datetime.now(UTC)) if body.onboarded else None

    if body.notifications:
        n = body.notifications
        if n.allowed is not None:
            user.notifications_allowed = n.allowed
        if n.rhythm is not None:
            user.notification_rhythm = n.rhythm
        if n.detail is not None:
            user.notification_detail = n.detail

    if body.enabled_services is not None:
        # Gesamte Auswahl ersetzen (Toggle-Switches)
        user.services = [UserService(service_id=sid) for sid in dict.fromkeys(body.enabled_services)]

    await db.commit()
    await db.refresh(user, ['services'])
    return await build_me(db, user, request.app.state.settings)


@router.post('/methods/applied', response_model=MethodAppliedResponse, status_code=status.HTTP_201_CREATED)
async def method_applied(body: MethodAppliedRequest, request: Request, user: CurrentUser, db: DbSession):
    if body.conversation_id:
        owner = await db.scalar(select(Conversation.user_id).where(Conversation.id == body.conversation_id))
        if owner != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, 'Gespräch nicht gefunden.')
    db.add(
        MethodApplication(
            user_id=user.id,
            method=body.method,
            recommended_model=body.recommended_model,
            conversation_id=body.conversation_id,
        )
    )
    await db.commit()
    count = await applied_this_week(db, user.id, request.app.state.settings.timezone)
    return MethodAppliedResponse(applied_methods_this_week=count)
