"""
Login-Sicherheit:
- Passwörter: Argon2id (argon2-cffi), nie im Klartext gespeichert.
- Sitzung: zufälliges Token im httpOnly-Cookie; in der DB steht nur dessen SHA-256-Hash.
- Origin-Prüfung für schreibende Anfragen (CSRF-Schutz zusätzlich zu SameSite=Lax).
- Einfache Bremse gegen Passwort-Raten (im Arbeitsspeicher, pro E-Mail).
"""

import hashlib
import secrets
import time
import uuid
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from typing import Annotated
from urllib.parse import urlsplit

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from .db import DbSession
from .models import AuthSession, User
from .settings import Settings

_hasher = PasswordHasher()
# Wird geprüft, wenn es die E-Mail nicht gibt – damit dauert ein Fehlversuch immer gleich lang.
_DUMMY_HASH = _hasher.hash('smile-dummy-password')


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)


def hash_token(token: str) -> str:
    """Return the SHA-256 hex digest of a token, so only the hash is ever stored."""
    return hashlib.sha256(token.encode()).hexdigest()


# --- Sitzungen ---------------------------------------------------------------------------------


async def create_session(db: AsyncSession, user: User, settings: Settings) -> str:
    token = secrets.token_urlsafe(32)
    db.add(
        AuthSession(
            token_hash=hash_token(token),
            user_id=user.id,
            expires_at=datetime.now(UTC) + timedelta(days=settings.session_days),
        )
    )
    return token


async def delete_session(db: AsyncSession, token: str | None) -> None:
    if token:
        await db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(token)))


async def delete_all_sessions(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Log the account out on every device, e.g. after its password was reset."""
    await db.execute(delete(AuthSession).where(AuthSession.user_id == user_id))


def set_session_cookie(response: Response, token: str, settings: Settings) -> None:
    response.set_cookie(
        settings.cookie_name,
        token,
        max_age=settings.session_days * 24 * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite='lax',
        path='/',
    )


def clear_session_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(settings.cookie_name, path='/')


async def current_user(request: Request, db: DbSession) -> User:
    """FastAPI-Dependency: eingeloggte Nutzer:in oder 401."""
    settings: Settings = request.app.state.settings
    token = request.cookies.get(settings.cookie_name)
    if token:
        user = await db.scalar(
            select(User)
            .join(AuthSession, AuthSession.user_id == User.id)
            .where(AuthSession.token_hash == hash_token(token), AuthSession.expires_at > datetime.now(UTC))
        )
        if user:
            return user
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, 'Nicht angemeldet.')


# --- Schutz vor Passwort-Raten -----------------------------------------------------------------


class LoginRateLimiter:
    """Max. `limit` Fehlversuche je E-Mail in `window` Sekunden (pro Prozess)."""

    def __init__(
        self, limit: int = 10, window: int = 15 * 60, message: str = 'Zu viele Versuche. Bitte später erneut.'
    ) -> None:
        """Allow `limit` counted attempts per key within `window` seconds; `message` is the German 429 text."""
        self.limit, self.window, self.message = limit, window, message
        self._failures: dict[str, deque[float]] = defaultdict(deque)

    def _prune(self, key: str) -> deque[float]:
        q = self._failures[key]
        while q and q[0] < time.monotonic() - self.window:
            q.popleft()
        return q

    def check(self, key: str) -> None:
        if len(self._prune(key)) >= self.limit:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, self.message)

    def fail(self, key: str) -> None:
        self._prune(key).append(time.monotonic())

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)

    def hit(self, key: str) -> None:
        """Count one request for `key` and raise 429 once `limit` requests fall into the window."""
        self.check(key)
        self.fail(key)


# --- CSRF: Origin-Prüfung ----------------------------------------------------------------------


class OriginCheckMiddleware(BaseHTTPMiddleware):
    """Lehnt schreibende Browser-Anfragen von fremden Origins ab."""

    def __init__(self, app, allowed_origins: list[str]) -> None:
        super().__init__(app)
        self.allowed = set(allowed_origins)

    async def dispatch(self, request: Request, call_next):
        if request.method in {'POST', 'PUT', 'PATCH', 'DELETE'}:
            origin = request.headers.get('origin')
            same_host = origin and urlsplit(origin).netloc == request.headers.get('host')
            if origin and origin not in self.allowed and not same_host:
                return JSONResponse({'detail': 'Herkunft nicht erlaubt.'}, status_code=403)
        return await call_next(request)


# Kurzform für Endpunkte:  async def endpoint(user: CurrentUser): ...
CurrentUser = Annotated[User, Depends(current_user)]


async def current_admin(user: CurrentUser) -> User:
    """Return the logged-in user if they are an admin, otherwise answer 403."""
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, 'Nur für Admins.')
    return user


# For admin endpoints: 401 when logged out, 403 for everyone who is not an admin.
CurrentAdmin = Annotated[User, Depends(current_admin)]
