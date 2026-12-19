"""User management for admins: list people, grant work data sources, assign the admin role and delete accounts.

Every changed value gets one admin_audit_log row (see app/admin.py).
"""

import uuid

from fastapi import APIRouter, HTTPException, status

from ..account_deletion import AccountDeletion, OwnAccountError
from ..admin import ActorNotAdminError, LastAdminError, UnknownUserError, UserAdministration
from ..db import DbSession
from ..mail import MailerDep, MailError
from ..schemas import AdminUserSummary, AdminUserUpdate
from ..security import CurrentAdmin

router = APIRouter(
    prefix='/api/admin',
    tags=['admin'],
    responses={403: {'description': 'The logged-in user is not an admin ("Nur für Admins.").'}},
)


@router.get('/users', response_model=list[AdminUserSummary])
async def list_users(admin: CurrentAdmin, db: DbSession) -> list[AdminUserSummary]:
    """List every person with admin role and granted work data sources, sorted by email."""
    users = await UserAdministration(db).list_users()
    return [AdminUserSummary.model_validate(u) for u in users]


@router.patch(
    '/users/{user_id}',
    response_model=AdminUserSummary,
    responses={
        404: {'description': 'No person with this id.'},
        409: {'description': 'The change would remove the last admin; nothing was changed.'},
    },
)
async def update_user(
    user_id: uuid.UUID, body: AdminUserUpdate, admin: CurrentAdmin, db: DbSession
) -> AdminUserSummary:
    """Change a person's admin role or granted work data sources; revoking a source also switches it off."""
    try:
        user = await UserAdministration(db).update_user(user_id, body, actor_id=admin.id)
    except ActorNotAdminError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, 'Nur für Admins.') from None
    except UnknownUserError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Person nicht gefunden.') from None
    except LastAdminError:
        raise HTTPException(status.HTTP_409_CONFLICT, 'Es muss mindestens einen Admin geben.') from None
    await db.commit()
    return AdminUserSummary.model_validate(user)


@router.delete(
    '/users/{user_id}',
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        400: {
            'description': 'The admin chose their own account; that is deleted with a password via POST /api/me/delete.'
        },
        404: {'description': 'No person with this id.'},
        409: {'description': 'The person is the last admin; nothing was deleted.'},
    },
)
async def delete_user(user_id: uuid.UUID, admin: CurrentAdmin, db: DbSession, mailer: MailerDep) -> None:
    """Delete another person's account with all their data, which logs them out everywhere, and tell them by mail."""
    deletion = AccountDeletion(db, mailer)
    try:
        deleted = await deletion.delete_by_admin(user_id, actor_id=admin.id)
    except OwnAccountError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, 'Dein eigenes Konto löschst du unter „Konto“.') from None
    except ActorNotAdminError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, 'Nur für Admins.') from None
    except UnknownUserError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Person nicht gefunden.') from None
    except LastAdminError:
        raise HTTPException(status.HTTP_409_CONFLICT, 'Es muss mindestens einen Admin geben.') from None
    await db.commit()
    try:
        await deletion.confirm(deleted)
    except MailError:
        pass  # The account is gone either way; SmtpMailer has already logged the error type.
