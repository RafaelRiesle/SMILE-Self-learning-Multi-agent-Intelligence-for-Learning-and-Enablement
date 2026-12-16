"""InvitationService: invite by email, list, resend and revoke, with one audit row and one mail per action."""

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.db import make_engine, make_sessionmaker
from app.invitations import (
    AccountExistsError,
    DomainNotAllowedError,
    InvalidInvitationError,
    InvitationRedemption,
    InvitationService,
    OpenInvitationExistsError,
    UnknownInvitationError,
)
from app.mail import MailError
from app.models import AdminAuditEntry, Invitation, User
from app.security import hash_token, verify_password
from app.settings import Settings

from .conftest import FakeMailer, execute, fetch_all, register


@pytest.fixture
def invite_settings(settings: Settings) -> Settings:
    """Allow invitations to example.com and build links to smile.example."""
    return settings.model_copy(update={'invite_domains': 'example.com', 'public_url': 'https://smile.example'})


@pytest.fixture
def admin_id(client: TestClient) -> uuid.UUID:
    """Register the acting admin (the service trusts the router's admin check) and return their id."""
    return uuid.UUID(register(client)['id'])


def run[T](settings: Settings, mailer: FakeMailer, action: Callable[[InvitationService], Awaitable[T]]) -> T:
    """Run one service call in its own session and commit only if it succeeds, like a request does."""

    async def go() -> T:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                result = await action(InvitationService(db, mailer, settings))
                await db.commit()
                return result
        finally:
            await engine.dispose()

    return asyncio.run(go())


def token_from(mailer: FakeMailer) -> str:
    """Return the token from the link in the last mail."""
    return mailer.last.text.split('https://smile.example/einladung#', 1)[1].split()[0]


def test_create_sends_mail_with_personal_link(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('Neu@Example.com', admin_id))

    assert invitation.email == 'neu@example.com'
    assert mailer.last.to == 'neu@example.com'
    assert 'https://smile.example/einladung#' in mailer.last.text
    assert len(token_from(mailer)) >= 20


def test_create_stores_only_token_hash(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    token = token_from(mailer)
    [stored] = fetch_all(invite_settings, select(Invitation))
    assert stored.token_hash == hash_token(token)
    assert token not in stored.token_hash
    assert stored.invited_by_id == admin_id


def test_create_sets_expiry_to_seven_days(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    expected = datetime.now(UTC) + timedelta(days=7)
    assert abs(invitation.expires_at - expected) < timedelta(minutes=1)


def test_create_outside_invite_domains_raises_without_mail(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    with pytest.raises(DomainNotAllowedError):
        run(invite_settings, mailer, lambda s: s.create('jemand@fremd.org', admin_id))

    assert mailer.sent == []
    assert fetch_all(invite_settings, select(Invitation)) == []


def test_create_with_empty_invite_domains_raises(settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    with pytest.raises(DomainNotAllowedError):
        run(settings, mailer, lambda s: s.create('neu@example.com', admin_id))


def test_create_for_subdomain_raises(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    # Only exact domains: allowing example.com must not allow evil.example.com.
    with pytest.raises(DomainNotAllowedError):
        run(invite_settings, mailer, lambda s: s.create('neu@evil.example.com', admin_id))


def test_create_for_existing_account_raises_without_mail(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    with pytest.raises(AccountExistsError):
        run(invite_settings, mailer, lambda s: s.create('ALEX@example.com', admin_id))

    assert mailer.sent == []


def test_create_twice_raises_open_invitation_exists(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    with pytest.raises(OpenInvitationExistsError):
        run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    assert len(mailer.sent) == 1


def test_create_when_mail_fails_stores_nothing(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    mailer.down = True

    with pytest.raises(MailError):
        run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    assert fetch_all(invite_settings, select(Invitation)) == []
    assert fetch_all(invite_settings, select(AdminAuditEntry)) == []


def test_create_writes_audit_row(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    [entry] = fetch_all(invite_settings, select(AdminAuditEntry))
    assert (entry.action, entry.actor_id, entry.target_user_id, entry.invitation_id) == (
        'invitation_sent',
        admin_id,
        None,
        invitation.id,
    )
    assert (entry.old_value, entry.new_value) == (False, True)


def test_list_open_hides_revoked_and_accepted_newest_first(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    for email in ['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com']:
        run(invite_settings, mailer, lambda s, email=email: s.create(email, admin_id))
    ids = {i.email: i.id for i in fetch_all(invite_settings, select(Invitation))}
    run(invite_settings, mailer, lambda s: s.revoke(ids['b@example.com'], admin_id))
    # Accepting is AGALL-112; a direct update stands in for it.
    execute(
        invite_settings,
        update(Invitation).where(Invitation.id == ids['c@example.com']).values(accepted_at=datetime.now(UTC)),
    )

    open_invitations = run(invite_settings, mailer, lambda s: s.list_open())

    assert [i.email for i in open_invitations] == ['d@example.com', 'a@example.com']


def test_resend_sends_new_link_and_invalidates_old_one(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))
    old_token = token_from(mailer)

    run(invite_settings, mailer, lambda s: s.resend(invitation.id, admin_id))

    new_token = token_from(mailer)
    assert new_token != old_token
    [stored] = fetch_all(invite_settings, select(Invitation))
    assert stored.token_hash == hash_token(new_token)
    assert len(mailer.sent) == 2


def test_resend_of_expired_invitation_extends_it(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))
    yesterday = datetime.now(UTC) - timedelta(days=1)
    execute(invite_settings, update(Invitation).where(Invitation.id == invitation.id).values(expires_at=yesterday))

    resent = run(invite_settings, mailer, lambda s: s.resend(invitation.id, admin_id))

    assert resent.expires_at > datetime.now(UTC) + timedelta(days=6)


def test_resend_writes_audit_row(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    run(invite_settings, mailer, lambda s: s.resend(invitation.id, admin_id))

    entries = fetch_all(invite_settings, select(AdminAuditEntry).order_by(AdminAuditEntry.id))
    assert [(e.action, e.invitation_id, e.old_value, e.new_value) for e in entries] == [
        ('invitation_sent', invitation.id, False, True),
        ('invitation_resent', invitation.id, True, True),
    ]


def test_resend_when_mail_fails_keeps_old_link(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))
    old_token = token_from(mailer)
    mailer.down = True

    with pytest.raises(MailError):
        run(invite_settings, mailer, lambda s: s.resend(invitation.id, admin_id))

    [stored] = fetch_all(invite_settings, select(Invitation))
    assert stored.token_hash == hash_token(old_token)
    assert len(fetch_all(invite_settings, select(AdminAuditEntry))) == 1


def test_resend_of_unknown_invitation_raises(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    with pytest.raises(UnknownInvitationError):
        run(invite_settings, mailer, lambda s: s.resend(uuid.uuid4(), admin_id))


def test_revoke_closes_invitation_and_writes_audit_row(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))

    [stored] = fetch_all(invite_settings, select(Invitation))
    assert stored.revoked_at is not None
    last = fetch_all(invite_settings, select(AdminAuditEntry).order_by(AdminAuditEntry.id))[-1]
    assert (last.action, last.invitation_id, last.old_value, last.new_value) == (
        'invitation_revoked',
        invitation.id,
        True,
        False,
    )


def test_revoke_twice_raises(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))
    run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))

    with pytest.raises(UnknownInvitationError):
        run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))


def test_resend_of_revoked_invitation_raises(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))
    run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))

    with pytest.raises(UnknownInvitationError):
        run(invite_settings, mailer, lambda s: s.resend(invitation.id, admin_id))
    assert len(mailer.sent) == 1


def test_create_after_revoke_is_allowed(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    invitation = run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))
    run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))

    run(invite_settings, mailer, lambda s: s.create('neu@example.com', admin_id))

    assert len(mailer.sent) == 2


# --- Redeeming an invitation link (AGALL-112) ---

UNKNOWN_TOKEN = 'unbekannter-token-0123456789abcdef'


def redeem[T](settings: Settings, action: Callable[[InvitationRedemption], Awaitable[T]]) -> T:
    """Run one InvitationRedemption call in its own session and commit only if it succeeds, like a request does."""

    async def go() -> T:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                result = await action(InvitationRedemption(db))
                await db.commit()
                return result
        finally:
            await engine.dispose()

    return asyncio.run(go())


def invite(settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID, email: str = 'neu@example.com') -> str:
    """Invite `email` like an admin does and return the token from the mail."""
    run(settings, mailer, lambda s: s.create(email, admin_id))
    return token_from(mailer)


def expire(settings: Settings, email: str = 'neu@example.com') -> None:
    """Move the invitation's expiry one minute into the past."""
    past = datetime.now(UTC) - timedelta(minutes=1)
    execute(settings, update(Invitation).where(Invitation.email == email).values(expires_at=past))


def test_check_valid_token_returns_invitation(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    token = invite(invite_settings, mailer, admin_id)

    invitation = redeem(invite_settings, lambda r: r.check(token))

    assert invitation.email == 'neu@example.com'
    assert invitation.expires_at > datetime.now(UTC)


def test_check_unknown_token_raises(invite_settings: Settings, admin_id: uuid.UUID) -> None:
    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.check(UNKNOWN_TOKEN))


def test_check_expired_token_raises(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    token = invite(invite_settings, mailer, admin_id)
    expire(invite_settings)

    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.check(token))


def test_check_revoked_token_raises(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    token = invite(invite_settings, mailer, admin_id)
    [invitation] = fetch_all(invite_settings, select(Invitation))
    run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))

    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.check(token))


def test_accept_creates_account_with_invited_email(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    token = invite(invite_settings, mailer, admin_id)

    user = redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456'))

    [stored] = fetch_all(invite_settings, select(User).where(User.id == user.id))
    assert (stored.email, stored.name, stored.is_admin) == ('neu@example.com', 'Neu', False)
    assert verify_password(stored.password_hash, 'sehr-geheim-456')


def test_accept_marks_invitation_used(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    token = invite(invite_settings, mailer, admin_id)

    redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456'))

    [invitation] = fetch_all(invite_settings, select(Invitation))
    assert invitation.accepted_at is not None
    assert run(invite_settings, mailer, lambda s: s.list_open()) == []


def test_accept_records_privacy_consent(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    token = invite(invite_settings, mailer, admin_id)

    user = redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456', privacy_accepted=True))

    [stored] = fetch_all(invite_settings, select(User).where(User.id == user.id))
    assert stored.privacy_accepted_at is not None


def test_accept_same_token_twice_raises(invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID) -> None:
    token = invite(invite_settings, mailer, admin_id)
    redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456'))

    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.accept(token, 'Noch wer', 'sehr-geheim-789'))


def test_accept_expired_token_creates_no_account(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    token = invite(invite_settings, mailer, admin_id)
    expire(invite_settings)

    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456'))

    assert fetch_all(invite_settings, select(User.email).where(User.email == 'neu@example.com')) == []


def test_accept_revoked_token_creates_no_account(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    # Acceptance criterion of AGALL-111: a revoked invitation's link cannot create an account.
    token = invite(invite_settings, mailer, admin_id)
    [invitation] = fetch_all(invite_settings, select(Invitation))
    run(invite_settings, mailer, lambda s: s.revoke(invitation.id, admin_id))

    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456'))

    assert fetch_all(invite_settings, select(User.email).where(User.email == 'neu@example.com')) == []


def test_accept_old_token_after_resend_raises(
    invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    old_token = invite(invite_settings, mailer, admin_id)
    [invitation] = fetch_all(invite_settings, select(Invitation))
    run(invite_settings, mailer, lambda s: s.resend(invitation.id, admin_id))

    with pytest.raises(InvalidInvitationError):
        redeem(invite_settings, lambda r: r.accept(old_token, 'Neu', 'sehr-geheim-456'))
    redeem(invite_settings, lambda r: r.accept(token_from(mailer), 'Neu', 'sehr-geheim-456'))


def test_accept_when_account_already_exists_raises(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer, admin_id: uuid.UUID
) -> None:
    token = invite(invite_settings, mailer, admin_id)
    register(client, email='neu@example.com', name='Schon da')

    with pytest.raises(AccountExistsError):
        redeem(invite_settings, lambda r: r.accept(token, 'Neu', 'sehr-geheim-456'))
