"""The admin command invites people and makes them admin; every change is recorded in admin_audit_log."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models import AdminAuditEntry, Invitation, User
from app.settings import Settings
from scripts.admin import main

from ..conftest import FakeMailer, fetch_all, register


def test_make_admin_registered_email_sets_role_and_audit_row(
    client: TestClient, settings: Settings, capsys: pytest.CaptureFixture[str]
) -> None:
    user_id = register(client)['id']

    assert main(['make-admin', '  Alex@Example.com '], settings=settings) == 0

    assert fetch_all(settings, select(User.is_admin)) == [True]
    rows = fetch_all(settings, select(AdminAuditEntry))
    assert [(r.actor_id, str(r.target_user_id), r.action, r.service_id, r.old_value, r.new_value) for r in rows] == [
        (None, user_id, 'admin_role', None, False, True)
    ]
    assert 'alex@example.com is now an admin' in capsys.readouterr().out
    assert client.get('/api/me').json()['isAdmin'] is True


def test_make_admin_twice_writes_one_audit_row(
    client: TestClient, settings: Settings, capsys: pytest.CaptureFixture[str]
) -> None:
    register(client)
    assert main(['make-admin', 'alex@example.com'], settings=settings) == 0
    assert main(['make-admin', 'alex@example.com'], settings=settings) == 0

    assert len(fetch_all(settings, select(AdminAuditEntry))) == 1
    assert 'already an admin' in capsys.readouterr().out


def test_make_admin_unknown_email_returns_1(
    client: TestClient, settings: Settings, capsys: pytest.CaptureFixture[str]
) -> None:
    register(client)
    assert main(['make-admin', 'nobody@example.com'], settings=settings) == 1

    assert fetch_all(settings, select(User.is_admin)) == [False]
    assert fetch_all(settings, select(AdminAuditEntry)) == []
    _, err = capsys.readouterr()
    assert 'No account' in err
    assert settings.database_url not in err


def test_make_admin_without_email_exits_with_usage(settings: Settings) -> None:
    with pytest.raises(SystemExit) as exc:
        main(['make-admin'], settings=settings)
    assert exc.value.code == 2


# --- invite: the first account on an empty database (AGALL-112) ---


@pytest.fixture
def invite_settings(settings: Settings) -> Settings:
    """Allow invitations to example.com."""
    return settings.model_copy(update={'invite_domains': 'example.com'})


def token_from(mailer: FakeMailer) -> str:
    """Return the token from the link in the last mail."""
    return mailer.last.text.split('/einladung#', 1)[1].split()[0]


def test_invite_sends_mail_and_writes_audit_row_without_actor(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(['invite', ' Erste@Example.com '], settings=invite_settings, mailer=mailer) == 0

    assert mailer.last.to == 'erste@example.com'
    [row] = fetch_all(invite_settings, select(AdminAuditEntry))
    assert (row.actor_id, row.action) == (None, 'invitation_sent')
    out = capsys.readouterr().out
    assert 'Invitation sent to erste@example.com' in out
    assert token_from(mailer) not in out


def test_invite_with_open_invitation_sends_new_link(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    main(['invite', 'erste@example.com'], settings=invite_settings, mailer=mailer)
    first_token = token_from(mailer)

    assert main(['invite', 'erste@example.com'], settings=invite_settings, mailer=mailer) == 0

    assert token_from(mailer) != first_token
    assert len(fetch_all(invite_settings, select(Invitation))) == 1
    assert 'New link sent' in capsys.readouterr().out


def test_invite_other_domain_returns_1_without_mail(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(['invite', 'jemand@fremd.org'], settings=invite_settings, mailer=mailer) == 1

    assert mailer.sent == []
    assert 'INVITE_DOMAINS' in capsys.readouterr().err


def test_invite_existing_account_returns_1(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    register(client)

    assert main(['invite', 'alex@example.com'], settings=invite_settings, mailer=mailer) == 1

    assert mailer.sent == []
    assert 'already has an account' in capsys.readouterr().err


def test_invite_when_mail_fails_returns_1_and_stores_nothing(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    mailer.down = True

    assert main(['invite', 'erste@example.com'], settings=invite_settings, mailer=mailer) == 1

    assert fetch_all(invite_settings, select(Invitation)) == []
    err = capsys.readouterr().err
    assert 'SMTP' in err
    assert invite_settings.database_url not in err


def test_invite_accept_and_make_admin_bootstraps_first_admin(
    client: TestClient, invite_settings: Settings, mailer: FakeMailer
) -> None:
    main(['invite', 'erste@example.com'], settings=invite_settings, mailer=mailer)
    body = {'token': token_from(mailer), 'name': 'Erste', 'password': 'sehr-geheim-123'}
    assert client.post('/api/auth/invitations/accept', json=body).status_code == 201

    assert main(['make-admin', 'erste@example.com'], settings=invite_settings) == 0

    assert client.get('/api/me').json()['isAdmin'] is True
