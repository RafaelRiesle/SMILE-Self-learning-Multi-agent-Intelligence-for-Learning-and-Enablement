"""PasswordReset: mail a single-use link for known emails and set a new password with it (AGALL-113)."""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.db import make_engine, make_sessionmaker
from app.mail import MailError
from app.models import AuthSession, PasswordResetToken, User
from app.password_reset import RESET_VALIDITY, InvalidResetTokenError, PasswordReset
from app.security import hash_token, verify_password
from app.settings import Settings

from .conftest import FakeMailer, execute, fetch_all, register

OLD_PASSWORD = 'sehr-geheim-123'
NEW_PASSWORD = 'ganz-neues-passwort-1'


@pytest.fixture
def reset_settings(settings: Settings) -> Settings:
    """Build links to smile.example."""
    return settings.model_copy(update={'public_url': 'https://smile.example'})


@pytest.fixture
def client_with_account(client: TestClient) -> TestClient:
    """Register alex@example.com; the returned client is logged in as that account."""
    register(client, password=OLD_PASSWORD)
    return client


def run[T](settings: Settings, mailer: FakeMailer, action: Callable[[PasswordReset], Awaitable[T]]) -> T:
    """Run one service call in its own session and commit only if it succeeds, like a request does."""

    async def go() -> T:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                result = await action(PasswordReset(db, mailer, settings))
                await db.commit()
                return result
        finally:
            await engine.dispose()

    return asyncio.run(go())


def token_from(mailer: FakeMailer) -> str:
    """Return the token from the link in the last mail."""
    return mailer.last.text.split('https://smile.example/passwort-zuruecksetzen#', 1)[1].split()[0]


def request_link(settings: Settings, mailer: FakeMailer, email: str = 'alex@example.com') -> str:
    """Request a reset mail for `email` and return the token from its link."""
    run(settings, mailer, lambda reset: reset.request(email))
    return token_from(mailer)


def stored_user(settings: Settings) -> User:
    """Return the one registered account."""
    [user] = fetch_all(settings, select(User))
    return user


def test_request_for_known_email_mails_link_valid_one_hour(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    token = request_link(reset_settings, mailer, ' Alex@Example.com ')

    assert mailer.last.to == 'alex@example.com'
    assert 'eine Stunde' in mailer.last.text
    [stored] = fetch_all(reset_settings, select(PasswordResetToken))
    assert stored.token_hash == hash_token(token)
    assert stored.expires_at - datetime.now(UTC) == pytest.approx(RESET_VALIDITY, abs=timedelta(minutes=1))


def test_request_for_unknown_email_sends_and_stores_nothing(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    run(reset_settings, mailer, lambda reset: reset.request('niemand@example.com'))

    assert mailer.sent == []
    assert fetch_all(reset_settings, select(PasswordResetToken)) == []


def test_request_when_mail_fails_raises_and_stores_nothing(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    mailer.down = True

    with pytest.raises(MailError):
        run(reset_settings, mailer, lambda reset: reset.request('alex@example.com'))

    assert fetch_all(reset_settings, select(PasswordResetToken)) == []


def test_new_request_invalidates_older_link(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    old_token = request_link(reset_settings, mailer)
    new_token = request_link(reset_settings, mailer)

    with pytest.raises(InvalidResetTokenError):
        run(reset_settings, mailer, lambda reset: reset.confirm(old_token, NEW_PASSWORD))
    run(reset_settings, mailer, lambda reset: reset.confirm(new_token, NEW_PASSWORD))


def test_confirm_sets_new_password_and_marks_link_used(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    token = request_link(reset_settings, mailer)

    run(reset_settings, mailer, lambda reset: reset.confirm(token, NEW_PASSWORD))

    user = stored_user(reset_settings)
    assert verify_password(user.password_hash, NEW_PASSWORD)
    assert not verify_password(user.password_hash, OLD_PASSWORD)
    [stored] = fetch_all(reset_settings, select(PasswordResetToken))
    assert stored.used_at is not None


def test_confirm_ends_every_session_of_the_account(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    token = request_link(reset_settings, mailer)

    run(reset_settings, mailer, lambda reset: reset.confirm(token, NEW_PASSWORD))

    assert fetch_all(reset_settings, select(AuthSession)) == []
    assert client_with_account.get('/api/me').status_code == 401


def test_confirm_same_link_twice_fails(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    token = request_link(reset_settings, mailer)
    run(reset_settings, mailer, lambda reset: reset.confirm(token, NEW_PASSWORD))

    with pytest.raises(InvalidResetTokenError):
        run(reset_settings, mailer, lambda reset: reset.confirm(token, 'noch-ein-passwort-2'))

    assert verify_password(stored_user(reset_settings).password_hash, NEW_PASSWORD)


def test_confirm_expired_link_fails_and_keeps_password(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    token = request_link(reset_settings, mailer)
    execute(reset_settings, update(PasswordResetToken).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))

    with pytest.raises(InvalidResetTokenError):
        run(reset_settings, mailer, lambda reset: reset.confirm(token, NEW_PASSWORD))

    assert verify_password(stored_user(reset_settings).password_hash, OLD_PASSWORD)


def test_confirm_unknown_token_fails(
    client_with_account: TestClient, reset_settings: Settings, mailer: FakeMailer
) -> None:
    with pytest.raises(InvalidResetTokenError):
        run(reset_settings, mailer, lambda reset: reset.confirm('unbekannter-token-0123456789', NEW_PASSWORD))
