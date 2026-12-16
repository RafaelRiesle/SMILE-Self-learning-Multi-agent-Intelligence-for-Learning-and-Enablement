"""PasswordChange: set a new password after checking the current one and end all other sessions (AGALL-114)."""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app.db import make_engine, make_sessionmaker
from app.models import AuthSession, PasswordResetToken, User
from app.password_change import PasswordChange, WrongPasswordError
from app.security import hash_token, verify_password
from app.settings import Settings

from .conftest import execute, fetch_all, register

OLD_PASSWORD = 'sehr-geheim-123'
NEW_PASSWORD = 'ganz-neues-passwort-1'


def run[T](settings: Settings, action: Callable[[PasswordChange, User], Awaitable[T]]) -> T:
    """Run one service call for the registered account in its own session and commit only if it succeeds."""

    async def go() -> T:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                user = await db.scalar(select(User))
                assert user is not None
                result = await action(PasswordChange(db), user)
                await db.commit()
                return result
        finally:
            await engine.dispose()

    return asyncio.run(go())


def stored_user(settings: Settings) -> User:
    """Return the one registered account."""
    [user] = fetch_all(settings, select(User))
    return user


@pytest.fixture
def two_devices(make_client: Callable[[], TestClient]) -> tuple[TestClient, TestClient]:
    """Log alex@example.com in on two clients, like two devices."""
    first = make_client()
    register(first, password=OLD_PASSWORD)
    second = make_client()
    assert second.post('/api/auth/login', json={'email': 'alex@example.com', 'password': OLD_PASSWORD}).is_success
    return first, second


def cookie_of(client: TestClient) -> str:
    """Return the session token in the client's cookie."""
    token = client.cookies.get(client.app.state.settings.cookie_name)
    assert token
    return token


def test_change_with_right_password_sets_new_hash(
    two_devices: tuple[TestClient, TestClient], settings: Settings
) -> None:
    keep = cookie_of(two_devices[0])

    run(settings, lambda change, user: change.change(user, keep, OLD_PASSWORD, NEW_PASSWORD))

    user = stored_user(settings)
    assert verify_password(user.password_hash, NEW_PASSWORD)
    assert not verify_password(user.password_hash, OLD_PASSWORD)


def test_change_keeps_given_session_and_ends_all_others(
    two_devices: tuple[TestClient, TestClient], settings: Settings
) -> None:
    keep = cookie_of(two_devices[0])

    run(settings, lambda change, user: change.change(user, keep, OLD_PASSWORD, NEW_PASSWORD))

    assert [s.token_hash for s in fetch_all(settings, select(AuthSession))] == [hash_token(keep)]


def test_change_with_wrong_password_raises_and_changes_nothing(
    two_devices: tuple[TestClient, TestClient], settings: Settings
) -> None:
    keep = cookie_of(two_devices[0])

    with pytest.raises(WrongPasswordError):
        run(settings, lambda change, user: change.change(user, keep, 'falsch-falsch-1', NEW_PASSWORD))

    assert verify_password(stored_user(settings).password_hash, OLD_PASSWORD)
    assert len(fetch_all(settings, select(AuthSession))) == 2


def test_change_invalidates_open_reset_links(two_devices: tuple[TestClient, TestClient], settings: Settings) -> None:
    keep = cookie_of(two_devices[0])
    user_id = stored_user(settings).id
    expires = datetime.now(UTC) + timedelta(hours=1)
    execute(settings, insert(PasswordResetToken).values(token_hash='h', user_id=user_id, expires_at=expires))

    run(settings, lambda change, user: change.change(user, keep, OLD_PASSWORD, NEW_PASSWORD))

    [token] = fetch_all(settings, select(PasswordResetToken))
    assert token.used_at is not None
