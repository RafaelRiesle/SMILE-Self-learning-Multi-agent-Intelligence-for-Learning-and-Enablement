"""AccountDeletion: delete the own account with password (AGALL-115) or another one as admin (AGALL-158)."""

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select, update

from app.account_deletion import AccountDeletion, DeletedAccount, OwnAccountError
from app.admin import ActorNotAdminError, LastAdminError, UnknownUserError
from app.db import make_engine, make_sessionmaker
from app.models import (
    AdminAuditEntry,
    AgentTurn,
    AuthSession,
    ChatMessage,
    Conversation,
    Invitation,
    MethodApplication,
    PasswordResetToken,
    User,
    UserService,
    UserServiceGrant,
)
from app.password_change import WrongPasswordError
from app.settings import Settings

from .conftest import FakeMailer, execute, fetch_all, register

PASSWORD = 'sehr-geheim-123'
EMAIL = 'alex@example.com'


def run[T](
    settings: Settings, mailer: FakeMailer, action: Callable[[AccountDeletion, User], Awaitable[T]], email: str = EMAIL
) -> T:
    """Run one service call for the account with `email` in its own session and commit only if it succeeds."""

    async def go() -> T:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                user = await db.scalar(select(User).where(User.email == email))
                assert user is not None
                result = await action(AccountDeletion(db, mailer), user)
                await db.commit()
                return result
        finally:
            await engine.dispose()

    return asyncio.run(go())


def make_admin(settings: Settings, email: str) -> None:
    """Give the account with `email` the admin role directly in the database."""
    execute(settings, update(User).where(User.email == email).values(is_admin=True))


@pytest.fixture
def account(client: TestClient, settings: Settings) -> TestClient:
    """Register alex@example.com with a chat, an applied method, a switch, a grant, a reset link and an invitation."""
    register(client, email=EMAIL, password=PASSWORD)
    assert client.post('/api/chat', json={'message': 'Hallo smile'}).is_success
    [user] = fetch_all(settings, select(User))
    [conversation] = fetch_all(settings, select(Conversation))
    later = datetime.now(UTC) + timedelta(hours=1)
    execute(settings, insert(UserService).values(user_id=user.id, service_id='artificial_analysis'))
    execute(settings, insert(UserServiceGrant).values(user_id=user.id, service_id='jira'))
    execute(
        settings,
        insert(MethodApplication).values(user_id=user.id, method='Rollen-Prompt', conversation_id=conversation.id),
    )
    execute(settings, insert(PasswordResetToken).values(token_hash='a' * 64, user_id=user.id, expires_at=later))
    execute(settings, insert(Invitation).values(email=EMAIL, token_hash='b' * 64, expires_at=later))
    # An older audit row where the person changed their own data, so deletion must clear both references.
    execute(
        settings,
        insert(AdminAuditEntry).values(
            actor_id=user.id,
            target_user_id=user.id,
            action='service_grant',
            service_id='jira',
            old_value=False,
            new_value=True,
        ),
    )
    return client


def test_delete_with_right_password_removes_account_and_all_its_data(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    run(settings, mailer, lambda deletion, user: deletion.delete(user, PASSWORD))

    for model in (
        User,
        AuthSession,
        Conversation,
        ChatMessage,
        AgentTurn,
        MethodApplication,
        UserService,
        UserServiceGrant,
        PasswordResetToken,
        Invitation,
    ):
        assert fetch_all(settings, select(model)) == [], model.__tablename__


def test_delete_returns_old_email_and_name(account: TestClient, settings: Settings, mailer: FakeMailer) -> None:
    deleted = run(settings, mailer, lambda deletion, user: deletion.delete(user, PASSWORD))

    assert deleted == DeletedAccount(email=EMAIL, name='Alex')


def test_delete_writes_one_audit_entry_without_person(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    run(settings, mailer, lambda deletion, user: deletion.delete(user, PASSWORD))

    older, entry = fetch_all(settings, select(AdminAuditEntry).order_by(AdminAuditEntry.id))
    assert entry.action == 'account_deleted'
    assert (entry.actor_id, entry.target_user_id, entry.invitation_id, entry.service_id) == (None, None, None, None)
    assert (entry.old_value, entry.new_value) == (True, False)
    assert (older.actor_id, older.target_user_id) == (None, None)


def test_delete_with_wrong_password_raises_and_keeps_everything(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    with pytest.raises(WrongPasswordError):
        run(settings, mailer, lambda deletion, user: deletion.delete(user, 'falsch-falsch-1'))

    assert len(fetch_all(settings, select(User))) == 1
    assert len(fetch_all(settings, select(Conversation))) == 1
    assert [e.action for e in fetch_all(settings, select(AdminAuditEntry))] == ['service_grant']


def test_delete_last_admin_raises_and_keeps_account(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    make_admin(settings, EMAIL)

    with pytest.raises(LastAdminError):
        run(settings, mailer, lambda deletion, user: deletion.delete(user, PASSWORD))

    assert len(fetch_all(settings, select(User))) == 1
    assert [e.action for e in fetch_all(settings, select(AdminAuditEntry))] == ['service_grant']


def test_delete_admin_with_second_admin_succeeds(account: TestClient, settings: Settings, mailer: FakeMailer) -> None:
    register(account, email='kim@example.com', name='Kim')
    make_admin(settings, EMAIL)
    make_admin(settings, 'kim@example.com')

    run(settings, mailer, lambda deletion, user: deletion.delete(user, PASSWORD))

    assert [u.email for u in fetch_all(settings, select(User))] == ['kim@example.com']


def test_delete_keeps_other_accounts_and_their_chats(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    register(account, email='kim@example.com', name='Kim')
    assert account.post('/api/chat', json={'message': 'Frage von Kim'}).is_success

    run(settings, mailer, lambda deletion, user: deletion.delete(user, PASSWORD))

    assert [u.email for u in fetch_all(settings, select(User))] == ['kim@example.com']
    assert len(fetch_all(settings, select(Conversation))) == 1
    assert len(fetch_all(settings, select(AuthSession))) == 1


def test_confirm_mails_old_address(account: TestClient, settings: Settings, mailer: FakeMailer) -> None:
    run(settings, mailer, lambda deletion, _user: deletion.confirm(DeletedAccount(email=EMAIL, name='Alex')))

    assert mailer.last.to == EMAIL
    assert 'gelöscht' in mailer.last.subject
    assert 'Hallo Alex' in mailer.last.text


# --- Deletion by an admin (AGALL-158) ---------------------------------------------------------------------------
KIM = 'kim@example.com'


def user_id(settings: Settings, email: str) -> uuid.UUID:
    """Return the id of the account with `email`."""
    [user] = fetch_all(settings, select(User).where(User.email == email))
    return user.id


def test_delete_by_admin_removes_account_and_all_its_data(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    register(account, email=KIM, name='Kim')
    make_admin(settings, KIM)
    alex, kim = user_id(settings, EMAIL), user_id(settings, KIM)

    deleted = run(settings, mailer, lambda deletion, _user: deletion.delete_by_admin(alex, kim))

    assert deleted == DeletedAccount(email=EMAIL, name='Alex', by_admin=True)
    assert [u.email for u in fetch_all(settings, select(User))] == [KIM]
    for model in (Conversation, ChatMessage, MethodApplication, UserService, UserServiceGrant, Invitation):
        assert fetch_all(settings, select(model)) == [], model.__tablename__


def test_delete_by_admin_of_own_account_raises_before_writing(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    make_admin(settings, EMAIL)
    alex = user_id(settings, EMAIL)

    with pytest.raises(OwnAccountError):
        run(settings, mailer, lambda deletion, _user: deletion.delete_by_admin(alex, alex))
    assert len(fetch_all(settings, select(User))) == 1


def test_delete_by_admin_of_unknown_person_raises(account: TestClient, settings: Settings, mailer: FakeMailer) -> None:
    make_admin(settings, EMAIL)
    alex = user_id(settings, EMAIL)

    with pytest.raises(UnknownUserError):
        run(settings, mailer, lambda deletion, _user: deletion.delete_by_admin(uuid.uuid4(), alex))


def test_delete_by_actor_who_lost_admin_role_raises(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    # Like an admin demoted by someone else after current_admin let the request through.
    register(account, email=KIM, name='Kim')
    alex, kim = user_id(settings, EMAIL), user_id(settings, KIM)

    with pytest.raises(ActorNotAdminError):
        run(settings, mailer, lambda deletion, _user: deletion.delete_by_admin(alex, kim))
    assert len(fetch_all(settings, select(User))) == 2


def test_delete_of_last_admin_by_actor_who_lost_role_raises_actor_error(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    # Like two admins deleting each other: the loser is no admin any more, so 403 comes before the last-admin check.
    make_admin(settings, EMAIL)
    register(account, email=KIM, name='Kim')
    alex, kim = user_id(settings, EMAIL), user_id(settings, KIM)
    before = len(fetch_all(settings, select(AdminAuditEntry)))

    with pytest.raises(ActorNotAdminError):
        run(settings, mailer, lambda deletion, _user: deletion.delete_by_admin(alex, kim))
    assert len(fetch_all(settings, select(User))) == 2
    assert len(fetch_all(settings, select(AdminAuditEntry))) == before


def test_confirm_after_admin_deletion_says_an_admin_deleted_it(
    account: TestClient, settings: Settings, mailer: FakeMailer
) -> None:
    account_ = DeletedAccount(email=EMAIL, name='Alex', by_admin=True)
    run(settings, mailer, lambda deletion, _user: deletion.confirm(account_))

    assert mailer.last.subject == 'Dein smile-Konto wurde von einem Admin gelöscht'
    assert 'Hallo Alex' in mailer.last.text
    assert 'Admin hat gerade dein smile-Konto gelöscht' in mailer.last.text
