"""Eigenes Profil, Einstellungen, Dienst-Schalter und KI-Kompass."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..access import Access, ServiceAccess
from ..account_deletion import AccountDeletion
from ..admin import LastAdminError
from ..db import DbSession
from ..mail import MailerDep, MailError
from ..models import Conversation, MethodApplication, User, UserService
from ..password_change import PasswordChange, WrongPasswordError
from ..schemas import (
    AccountDeleteRequest,
    MeResponse,
    MethodAppliedRequest,
    MethodAppliedResponse,
    MeUpdate,
    NotificationSettings,
    PasswordChangeRequest,
)
from ..security import CurrentUser, clear_session_cookie
from ..settings import Settings
from ..stats import applied_this_week

router = APIRouter(prefix='/api', tags=['me'])
WRONG_PASSWORD = 'Dein aktuelles Passwort stimmt nicht.'
WRONG_DELETE_PASSWORD = 'Dein Passwort stimmt nicht.'
LAST_ADMIN = (
    'Du bist der letzte Admin. Gib erst einer anderen Person die Admin-Rolle, dann kannst du dein Konto löschen.'
)


async def build_me(db: AsyncSession, user: User, settings: Settings, access: ServiceAccess) -> MeResponse:
    """Build the /api/me answer for `user` from the database."""
    return MeResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        position=user.position,
        answer_style=user.answer_style,
        update_day=user.update_day,
        ai_experience=user.ai_experience,
        onboarded=user.onboarded_at is not None,
        notifications=NotificationSettings(
            allowed=user.notifications_allowed,
            rhythm=user.notification_rhythm,
            detail=user.notification_detail,
        ),
        # Only usable sources, so the frontend never resends a source switched on before grants existed.
        enabled_services=access.usable(user),
        applied_methods_this_week=await applied_this_week(db, user.id, settings.timezone),
        is_admin=user.is_admin,
    )


@router.get('/me', response_model=MeResponse)
async def get_me(access: Access, request: Request, user: CurrentUser, db: DbSession) -> MeResponse:
    """Return the current user's profile, settings and usable data sources."""
    return await build_me(db, user, request.app.state.settings, access)


@router.patch(
    '/me',
    response_model=MeResponse,
    responses={403: {'description': 'A work data source in enabledServices has no admin grant; nothing was changed.'}},
)
async def update_me(access: Access, body: MeUpdate, request: Request, user: CurrentUser, db: DbSession) -> MeResponse:
    """Change only the fields that are set; work data sources can only be switched on with an admin's grant."""
    if body.enabled_services is not None:
        # Lock the row like UserAdministration does and re-read both collections, so a grant revoked or a
        # service saved meanwhile is seen: the replace below diffs against what is loaded.
        await db.execute(select(User.id).where(User.id == user.id).with_for_update())
        await db.refresh(user, ['services', 'grants'])
        missing = access.ungranted(user, body.enabled_services)
        if missing:
            raise HTTPException(status.HTTP_403_FORBIDDEN, access.missing_grant_message(missing))
    if body.name is not None:
        user.name = ' '.join(body.name.split()) or user.name
    for field in ('position', 'answer_style', 'update_day'):
        value = getattr(body, field)
        if value is not None:
            setattr(user, field, value)
    if 'ai_experience' in body.model_fields_set:
        user.ai_experience = body.ai_experience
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
    await db.refresh(user, ['services', 'grants'])
    return await build_me(db, user, request.app.state.settings, access)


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


@router.post(
    '/me/password',
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        400: {'description': f'The current password is wrong; nothing was changed ("{WRONG_PASSWORD}").'},
        429: {'description': 'Too many wrong passwords for this account; shares the lock with the login.'},
    },
)
async def change_password(body: PasswordChangeRequest, request: Request, user: CurrentUser, db: DbSession) -> None:
    """Change the password after checking the current one; log out all other sessions, keep this one."""
    # Shares the login's lock, so an open session cannot be used to guess the password faster than the login.
    limiter = request.app.state.login_limiter
    limiter.check(user.email)
    token = request.cookies[request.app.state.settings.cookie_name]
    try:
        await PasswordChange(db).change(user, token, body.current_password, body.new_password)
    except WrongPasswordError:
        limiter.fail(user.email)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, WRONG_PASSWORD) from None
    await db.commit()
    limiter.reset(user.email)


@router.post(
    '/me/delete',
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        400: {'description': f'The password is wrong; nothing was deleted ("{WRONG_DELETE_PASSWORD}").'},
        409: {'description': 'The account is the last admin; nothing was deleted.'},
        429: {'description': 'Too many wrong passwords for this account; shares the lock with the login.'},
    },
)
async def delete_account(
    body: AccountDeleteRequest,
    request: Request,
    response: Response,
    user: CurrentUser,
    db: DbSession,
    mailer: MailerDep,
) -> None:
    """Delete the own account and all its data after checking the password, log out and confirm by mail."""
    # Shares the login's lock, so an open session cannot be used to guess the password faster than the login.
    limiter = request.app.state.login_limiter
    limiter.check(user.email)
    deletion = AccountDeletion(db, mailer)
    try:
        deleted = await deletion.delete(user, body.password)
    except WrongPasswordError:
        limiter.fail(user.email)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, WRONG_DELETE_PASSWORD) from None
    except LastAdminError:
        raise HTTPException(status.HTTP_409_CONFLICT, LAST_ADMIN) from None
    await db.commit()
    limiter.reset(deleted.email)
    clear_session_cookie(response, request.app.state.settings)
    try:
        await deletion.confirm(deleted)
    except MailError:
        pass  # The account is gone either way; SmtpMailer has already logged the error type.
