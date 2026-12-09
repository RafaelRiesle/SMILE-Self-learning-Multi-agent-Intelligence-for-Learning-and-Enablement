"""Invitation endpoints: only admins reach them, and they map InvitationService results to status codes."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.models import Invitation
from app.settings import Settings

from ..conftest import FakeMailer, fetch_all, make_admin, register

UNKNOWN_ID = '00000000-0000-0000-0000-000000000001'
ROUTES = [
    ('GET', '/api/admin/invitations', None),
    ('POST', '/api/admin/invitations', {'email': 'neu@example.com'}),
    ('POST', f'/api/admin/invitations/{UNKNOWN_ID}/resend', None),
    ('DELETE', f'/api/admin/invitations/{UNKNOWN_ID}', None),
]


@pytest.fixture
def settings(settings: Settings) -> Settings:
    """Allow invitations to example.com for every test in this file."""
    return settings.model_copy(update={'invite_domains': 'example.com'})


@pytest.fixture
def admin(client: TestClient, settings: Settings) -> TestClient:
    """Log in Alex as admin and return the client."""
    register(client)
    make_admin(settings)
    return client


def invite(client: TestClient, email: str = 'neu@example.com') -> dict:
    """Invite `email` and return the created invitation."""
    res = client.post('/api/admin/invitations', json={'email': email})
    assert res.status_code == 201, res.text
    return res.json()


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_invitation_route_without_login_returns_401(
    client: TestClient, method: str, path: str, body: dict | None
) -> None:
    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_invitation_route_as_non_admin_returns_403(
    client: TestClient, mailer: FakeMailer, method: str, path: str, body: dict | None
) -> None:
    register(client)
    res = client.request(method, path, json=body)
    assert res.status_code == 403
    assert res.json() == {'detail': 'Nur für Admins.'}
    assert mailer.sent == []


def test_create_invitation_returns_201_and_sends_mail(admin: TestClient, mailer: FakeMailer) -> None:
    body = invite(admin, 'Neu@Example.com')

    assert body['email'] == 'neu@example.com'
    assert set(body) == {'id', 'email', 'createdAt', 'expiresAt'}
    assert mailer.last.to == 'neu@example.com'


def test_create_invitation_for_other_domain_returns_400(admin: TestClient, mailer: FakeMailer) -> None:
    res = admin.post('/api/admin/invitations', json={'email': 'jemand@fremd.org'})

    assert res.status_code == 400
    assert res.json() == {'detail': 'Diese Adresse liegt nicht in einer erlaubten Domain.'}
    assert mailer.sent == []


def test_create_invitation_for_existing_account_returns_409(admin: TestClient, mailer: FakeMailer) -> None:
    res = admin.post('/api/admin/invitations', json={'email': 'alex@example.com'})

    assert res.status_code == 409
    assert res.json() == {'detail': 'Für diese Adresse gibt es schon ein Konto.'}
    assert mailer.sent == []


def test_create_invitation_twice_returns_409(admin: TestClient) -> None:
    invite(admin)

    res = admin.post('/api/admin/invitations', json={'email': 'neu@example.com'})

    assert res.status_code == 409
    assert res.json() == {
        'detail': 'Für diese Adresse gibt es schon eine offene Einladung. Du kannst sie erneut senden.'
    }


def test_create_invitation_with_invalid_email_returns_422(admin: TestClient) -> None:
    assert admin.post('/api/admin/invitations', json={'email': 'keine-adresse'}).status_code == 422


def test_create_invitation_when_mail_fails_returns_503_and_stores_nothing(
    admin: TestClient, mailer: FakeMailer, settings: Settings
) -> None:
    mailer.down = True

    res = admin.post('/api/admin/invitations', json={'email': 'neu@example.com'})

    assert res.status_code == 503
    assert fetch_all(settings, select(Invitation)) == []
    assert admin.get('/api/admin/invitations').json() == []


def test_list_invitations_returns_open_ones(admin: TestClient) -> None:
    first = invite(admin, 'a@example.com')
    second = invite(admin, 'b@example.com')

    res = admin.get('/api/admin/invitations')

    assert res.status_code == 200
    assert [i['id'] for i in res.json()] == [second['id'], first['id']]


def test_resend_invitation_returns_200_and_sends_new_mail(admin: TestClient, mailer: FakeMailer) -> None:
    created = invite(admin)

    res = admin.post(f'/api/admin/invitations/{created["id"]}/resend')

    assert res.status_code == 200
    assert res.json()['id'] == created['id']
    assert len(mailer.sent) == 2
    assert mailer.sent[0].text != mailer.sent[1].text


def test_revoke_invitation_returns_204_and_removes_it_from_list(admin: TestClient) -> None:
    created = invite(admin)

    res = admin.delete(f'/api/admin/invitations/{created["id"]}')

    assert res.status_code == 204
    assert admin.get('/api/admin/invitations').json() == []


@pytest.mark.parametrize(
    ('method', 'path'),
    [('POST', f'/api/admin/invitations/{UNKNOWN_ID}/resend'), ('DELETE', f'/api/admin/invitations/{UNKNOWN_ID}')],
)
def test_unknown_invitation_returns_404(admin: TestClient, method: str, path: str) -> None:
    res = admin.request(method, path)

    assert res.status_code == 404
    assert res.json() == {'detail': 'Einladung nicht gefunden.'}


def test_resend_revoked_invitation_returns_404(admin: TestClient, mailer: FakeMailer) -> None:
    created = invite(admin)
    admin.delete(f'/api/admin/invitations/{created["id"]}')

    res = admin.post(f'/api/admin/invitations/{created["id"]}/resend')

    assert res.status_code == 404
    assert len(mailer.sent) == 1
