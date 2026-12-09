"""Change the password in the profile (AGALL-114): check the current one, set the new one, log out other devices.

The session the change was made from stays logged in; every other session of the account ends.
"""

from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from .models import AuthSession, User
from .security import hash_password, hash_token, verify_password


class WrongPasswordError(Exception):
    """Signal that the current password given for a change is wrong."""


class PasswordChange:
    """Set a new password for a logged-in account after checking its current one."""

    def __init__(self, db: AsyncSession) -> None:
        """Keep the request's database session; the caller commits."""
        self._db = db

    async def change(self, user: User, session_token: str, current_password: str, new_password: str) -> None:
        """Set `new_password` if `current_password` is right and end every session but `session_token`'s."""
        if not verify_password(user.password_hash, current_password):
            raise WrongPasswordError
        user.password_hash = hash_password(new_password)
        await self._db.execute(
            delete(AuthSession).where(
                AuthSession.user_id == user.id, AuthSession.token_hash != hash_token(session_token)
            )
        )
        await self._db.flush()
