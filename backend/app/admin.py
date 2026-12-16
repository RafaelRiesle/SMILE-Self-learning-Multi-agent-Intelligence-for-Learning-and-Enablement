"""User management for admins: admin role and work data grants, with one admin_audit_log row per changed value.

Used by the admin endpoints (`routers/admin.py`) and the admin command (`scripts/admin.py`). The caller commits;
on an error nothing has been written, so the caller's session rolls everything back.
"""

import uuid

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import AdminAuditEntry, User, UserServiceGrant
from .schemas import AdminUserUpdate, AuditAction, WorkDataServiceId


class UnknownUserError(Exception):
    """Signal that no account exists for the given id or email."""


class LastAdminError(Exception):
    """Signal that a change would leave smile without any admin."""


class ActorNotAdminError(Exception):
    """Signal that the person making the change lost the admin role while the request was running."""


class UserAdministration:
    """Read and change people's admin role and grants and record every change in the audit log."""

    def __init__(self, db: AsyncSession) -> None:
        """Keep the database session of the current request or command."""
        self._db = db

    async def list_users(self) -> list[User]:
        """Return every account, sorted by email so the list keeps its order after changes."""
        return list(await self._db.scalars(select(User).order_by(User.email)))

    async def update_user(self, user_id: uuid.UUID, change: AdminUserUpdate, actor_id: uuid.UUID | None) -> User:
        """Apply `change` to one person; raise before writing anything if the change is not allowed."""
        # Lock the target and the actor row, and all admin rows if the role changes, in id order so concurrent
        # requests wait for each other instead of deadlocking, and every check below sees committed state.
        condition = User.id.in_({user_id, actor_id} - {None})
        if change.is_admin is not None:
            condition = or_(condition, User.is_admin.is_(True))
        locked = (
            await self._db.execute(select(User.id, User.is_admin).where(condition).order_by(User.id).with_for_update())
        ).all()
        is_admin = {row.id: row.is_admin for row in locked}
        if actor_id is not None and not is_admin.get(actor_id, False):
            raise ActorNotAdminError
        if user_id not in is_admin:
            raise UnknownUserError
        target = await self._fresh(user_id)

        if change.is_admin is not None and change.is_admin != target.is_admin:
            if not change.is_admin and sum(is_admin.values()) <= 1:
                raise LastAdminError
            self._set_admin_role(target, change.is_admin, actor_id)
        if change.granted_services is not None:
            self._set_grants(target, set(change.granted_services), actor_id)
        await self._db.flush()
        return target

    async def make_admin(self, email: str) -> bool:
        """Give the admin role to the account with `email`; return False if it already had it."""
        user = await self._db.scalar(
            select(User)
            .where(User.email == email.strip().lower())
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if user is None:
            raise UnknownUserError
        if user.is_admin:
            return False
        self._set_admin_role(user, True, actor_id=None)
        await self._db.flush()
        return True

    async def _fresh(self, user_id: uuid.UUID) -> User:
        """Reload a locked person with grants and services, replacing any copy read before the lock."""
        user = await self._db.scalar(select(User).where(User.id == user_id).execution_options(populate_existing=True))
        assert user is not None  # the row is locked, so it cannot have disappeared
        return user

    def _set_admin_role(self, user: User, is_admin: bool, actor_id: uuid.UUID | None) -> None:
        """Change the admin role and record it."""
        self._audit(actor_id, user, 'admin_role', None, user.is_admin, is_admin)
        user.is_admin = is_admin

    def _set_grants(self, user: User, desired: set[WorkDataServiceId], actor_id: uuid.UUID | None) -> None:
        """Add and remove grants so they match `desired`; every changed source starts switched off."""
        current = set(user.granted_services)
        added, revoked = desired - current, current - desired
        for service_id in sorted(added):
            user.grants.append(UserServiceGrant(service_id=service_id, granted_by_id=actor_id))
            self._audit(actor_id, user, 'service_grant', service_id, False, True)
        for service_id in sorted(revoked):
            self._audit(actor_id, user, 'service_grant', service_id, True, False)
        user.grants = [g for g in user.grants if g.service_id not in revoked]
        # A new grant must not wake up a row switched on before grants existed: the person switches it on again.
        user.services = [s for s in user.services if s.service_id not in added | revoked]

    def _audit(
        self,
        actor_id: uuid.UUID | None,
        target: User,
        action: AuditAction,
        service_id: WorkDataServiceId | None,
        old_value: bool,
        new_value: bool,
    ) -> None:
        """Add one admin_audit_log row for a changed value."""
        self._db.add(
            AdminAuditEntry(
                actor_id=actor_id,
                target_user_id=target.id,
                action=action,
                service_id=service_id,
                old_value=old_value,
                new_value=new_value,
            )
        )
