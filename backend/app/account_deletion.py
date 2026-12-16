"""Delete the own account at once and for good (AGALL-115) after checking the password.

The database removes everything that belongs to the account (sessions, chats, agent history, applied methods,
switches, grants, reset links) through ON DELETE CASCADE. Invitations to the account's address are deleted too, so no
row keeps the email. The audit log keeps one 'account_deleted' row without any reference to the person.
The caller commits, then sends the confirmation mail with `confirm`, so a failed mail never keeps an account.
"""

from dataclasses import dataclass

from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from .admin import LastAdminError
from .mail import Mail, Mailer
from .models import AdminAuditEntry, Invitation, User
from .password_change import WrongPasswordError
from .security import verify_password

DELETED_SUBJECT = 'Dein smile-Konto wurde gelöscht'


@dataclass(frozen=True)
class DeletedAccount:
    """Keep the address and name of a deleted account for the confirmation mail."""

    email: str
    name: str


class AccountDeletion:
    """Delete a logged-in account with all its data and confirm it by mail."""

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

        deleted = DeletedAccount(email=user.email, name=user.name)
        # Anonymous on purpose: neither actor nor target is stored, only that an account was deleted.
        self._db.add(AdminAuditEntry(action='account_deleted', old_value=True, new_value=False))
        await self._db.execute(delete(Invitation).where(Invitation.email == user.email))
        await self._db.execute(delete(User).where(User.id == user.id))
        self._db.expunge(user)
        await self._db.flush()
        return deleted

    async def confirm(self, account: DeletedAccount) -> None:
        """Mail the old address that the account and its data are gone."""
        text = (
            f'Hallo {account.name},\n\n'
            'dein smile-Konto wurde gerade gelöscht, zusammen mit deinen Chats und Einstellungen.\n'
            'Das lässt sich nicht rückgängig machen.\n\n'
            'Wenn du das nicht selbst warst, melde dich bitte bei deinem smile-Admin.\n\n'
            'Dein smile-Team\n'
        )
        await self._mailer.send(Mail(to=account.email, subject=DELETED_SUBJECT, text=text))
