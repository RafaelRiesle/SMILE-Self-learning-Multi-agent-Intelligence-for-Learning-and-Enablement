"""Password reset by mail (AGALL-113): request a single-use link, then set a new password with it.

Only the SHA-256 hash of a token is stored. The mail is sent after the token row is flushed but before the caller
commits, so a failed mail stores nothing. Setting the new password ends every session of the account.
"""

import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from .mail import Mail, Mailer
from .models import PasswordResetToken, User
from .security import delete_all_sessions, hash_password, hash_token
from .settings import Settings

RESET_VALIDITY = timedelta(hours=1)
RESET_SUBJECT = 'Dein Passwort für smile zurücksetzen'
# At most this many reset mails per email and hour, counted for unknown emails too (otherwise the limit tells).
RESET_REQUESTS_PER_HOUR = 3
TOO_MANY_RESETS = 'Zu viele Anfragen. Bitte versuch es später noch einmal.'


class InvalidResetTokenError(Exception):
    """Signal that a reset link is unknown, used or expired; the caller does not learn which."""


class PasswordReset:
    """Mail reset links to known accounts and set a new password from a valid link."""

    def __init__(self, db: AsyncSession, mailer: Mailer, settings: Settings) -> None:
        """Keep the request's database session, the mailer and the settings for links."""
        self._db = db
        self._mailer = mailer
        self._settings = settings

    async def request(self, email: str) -> None:
        """Mail a new reset link if `email` has an account and invalidate older ones; do nothing otherwise."""
        user = await self._db.scalar(select(User).where(User.email == email.strip().lower()))
        if user is None:
            return
        now = datetime.now(UTC)
        await self._invalidate_open(user, now)
        token = secrets.token_urlsafe(32)
        self._db.add(PasswordResetToken(token_hash=hash_token(token), user_id=user.id, expires_at=now + RESET_VALIDITY))
        await self._db.flush()
        await self._send(user, token)

    async def confirm(self, token: str, password: str) -> User:
        """Set `password` for the link's account, use up its links and log it out everywhere."""
        now = datetime.now(UTC)
        # Lock the row so two requests with one link cannot both pass; populate_existing re-reads it after the lock.
        reset = await self._db.scalar(
            select(PasswordResetToken)
            .where(
                PasswordResetToken.token_hash == hash_token(token),
                PasswordResetToken.used_at.is_(None),
                PasswordResetToken.expires_at > now,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if reset is None:
            raise InvalidResetTokenError
        user = await self._db.get_one(User, reset.user_id)
        user.password_hash = hash_password(password)
        await self._invalidate_open(user, now)
        await delete_all_sessions(self._db, user.id)
        await self._db.flush()
        return user

    async def _invalidate_open(self, user: User, now: datetime) -> None:
        """Mark every unused link of `user` as used, so only the newest one (or none) works."""
        await self._db.execute(
            update(PasswordResetToken)
            .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
            .values(used_at=now)
        )

    async def _send(self, user: User, token: str) -> None:
        """Mail the link; the token sits in the URL fragment so it never reaches server logs."""
        link = f'{self._settings.public_url}/passwort-zuruecksetzen#{token}'
        text = (
            f'Hallo {user.name},\n\n'
            'jemand hat für dein smile-Konto ein neues Passwort angefordert.\n\n'
            f'Über diesen Link setzt du ein neues Passwort:\n{link}\n\n'
            'Der Link gilt eine Stunde und funktioniert nur einmal. Danach wirst du auf allen Geräten abgemeldet.\n'
            'Wenn du das nicht warst, ignoriere diese Mail einfach. Dein Passwort bleibt dann, wie es ist.\n\n'
            'Dein smile-Team\n'
        )
        await self._mailer.send(Mail(to=user.email, subject=RESET_SUBJECT, text=text))
