"""The admin command makes a registered person admin and records the change in admin_audit_log."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models import AdminAuditEntry, User
from app.settings import Settings
from scripts.admin import main

from ..conftest import fetch_all, register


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
