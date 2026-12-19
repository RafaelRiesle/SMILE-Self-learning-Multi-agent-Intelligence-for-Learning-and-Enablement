"""Delete an account at once and for good: the own one after checking the password (AGALL-115), or another
person's one by an admin (AGALL-158).

The database removes everything that belongs to the account (sessions, chats, agent history, applied methods,
switches, grants, reset links) through ON DELETE CASCADE. Invitations to the account's address are deleted too, so no
row keeps the email. The audit log keeps one row without any reference to the person: 'account_deleted' for the own
account, 'account_deleted_by_admin' with the admin as actor.
The caller commits, then sends the confirmation mail with `confirm`, so a failed mail never keeps an account.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from .admin import ActorNotAdminError, LastAdminError, UnknownUserError
from .mail import Mail, Mailer
from .models import AdminAuditEntry, Invitation, User
from .password_change import WrongPasswordError
from .schemas import AuditAction
from .security import verify_password

DELETED_SUBJECT = 'Dein smile-Konto wurde gelöscht'
ADMIN_DELETED_SUBJECT = 'Dein smile-Konto wurde von einem Admin gelöscht'


class OwnAccountError(Exception):
    """Signal that an admin chose their own account, which is deleted with a password instead."""


@dataclass(frozen=True)
class DeletedAccount:
    """Keep the address and name of a deleted account for the confirmation mail."""

    email: str
    name: str
    by_admin: bool = False


class AccountDeletion:
    """Delete an account with all its data and confirm it by mail."""

    def __init__(self, db: AsyncSession, mailer: Mailer) -> None:
        """Keep the request's database session and the mailer; the caller commits."""
        self._db = db
        self._mailer = mailer

    async def delete(self, user: User, password: str) -> DeletedAccount:
        """Delete `user` if `password` is right and smile keeps at least one admin; raise before writing otherwise."""
        # Lock the own row and every admin row in id order, so two admins deleting themselves at once cannot both
        # pass the check below; populate_existing re-reads the password hash and admin role after the lock.
        locked = (
            await self._db.execute(
                select(User.id, User.is_admin)
                .where(or_(User.id == user.id, User.is_admin.is_(True)))
                .order_by(User.id)
                .with_for_update()
            )
        ).all()
        await self._db.refresh(user, ['password_hash', 'is_admin'])
        if not verify_password(user.password_hash, password):
            raise WrongPasswordError
        if user.is_admin and sum(row.is_admin for row in locked) <= 1:
            raise LastAdminError

        return await self._remove(user, 'account_deleted', actor_id=None)

    async def delete_by_admin(self, user_id: uuid.UUID, actor_id: uuid.UUID) -> DeletedAccount:
        """Delete another person's account for an admin without a password; raise before writing if not allowed."""
        if user_id == actor_id:
            raise OwnAccountError
        # Same lock as for the own account, plus the actor's row, so concurrent deletions and role changes wait.
        locked = (
            await self._db.execute(
                select(User.id, User.is_admin)
                .where(or_(User.id.in_((user_id, actor_id)), User.is_admin.is_(True)))
                .order_by(User.id)
                .with_for_update()
            )
        ).all()
        is_admin = {row.id: row.is_admin for row in locked}
        # Actor first, like UserAdministration.update_user: an admin who lost the role meanwhile gets 403.
        if not is_admin.get(actor_id, False):
            raise ActorNotAdminError
        if user_id not in is_admin:
            raise UnknownUserError
        # Unreachable while the actor is a second admin; kept so no future caller can delete the last admin.
        if is_admin[user_id] and sum(is_admin.values()) <= 1:
            raise LastAdminError
        user = await self._db.get_one(User, user_id, populate_existing=True)
        return await self._remove(user, 'account_deleted_by_admin', actor_id=actor_id)

    async def _remove(self, user: User, action: AuditAction, actor_id: uuid.UUID | None) -> DeletedAccount:
        """Delete `user`, their invitations and everything that cascades, and write one audit row without them."""
        deleted = DeletedAccount(email=user.email, name=user.name, by_admin=action == 'account_deleted_by_admin')
        # Never a reference to the deleted person; actor_id is the admin for a deletion by an admin, else NULL.
        self._db.add(AdminAuditEntry(action=action, actor_id=actor_id, old_value=True, new_value=False))
        await self._db.execute(delete(Invitation).where(Invitation.email == user.email))
        await self._db.execute(delete(User).where(User.id == user.id))
        self._db.expunge(user)
        await self._db.flush()
        return deleted

    async def confirm(self, account: DeletedAccount) -> None:
        """Mail the old address that the account and its data are gone, and say who deleted it."""
        if account.by_admin:
            subject = ADMIN_DELETED_SUBJECT
            what = 'ein smile-Admin hat gerade dein smile-Konto gelöscht'
            hint = 'Wenn du Fragen dazu hast, melde dich bitte bei deinem smile-Admin.'
        else:
            subject = DELETED_SUBJECT
            what = 'dein smile-Konto wurde gerade gelöscht'
            hint = 'Wenn du das nicht selbst warst, melde dich bitte bei deinem smile-Admin.'
        text = (
            f'Hallo {account.name},\n\n'
            f'{what}, zusammen mit deinen Chats und Einstellungen.\n'
            'Das lässt sich nicht rückgängig machen.\n\n'
            f'{hint}\n\n'
            'Dein smile-Team\n'
        )
        await self._mailer.send(Mail(to=account.email, subject=subject, text=text))
