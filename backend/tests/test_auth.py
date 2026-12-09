from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app.models import Invitation, User
from app.security import hash_token
from app.settings import Settings

from .conftest import execute, fetch_all, register


def test_register_login_logout(client):
    me = register(client)
    assert me['name'] == 'Alex' and me['onboarded'] is False and me['enabledServices'] == []
    assert client.get('/api/me').status_code == 200

    # Cookie-Eigenschaften
    cookie = client.cookies.jar._cookies  # noqa: SLF001
    assert any('smile_session' in path for domain in cookie.values() for path in domain.values())

    assert client.post('/api/auth/logout').status_code == 204
    assert client.get('/api/me').status_code == 401

    res = client.post('/api/auth/login', json={'email': 'ALEX@example.com', 'password': 'sehr-geheim-123'})
    assert res.status_code == 200
    assert client.get('/api/me').json()['email'] == 'alex@example.com'


def test_wrong_password_and_unknown_email_return_401(client):
    register(client)
    client.post('/api/auth/logout')
    assert client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'falsch'}).status_code == 401
    assert client.post('/api/auth/login', json={'email': 'niemand@example.com', 'password': 'x'}).status_code == 401


def test_open_registration_is_gone_returns_404(client: TestClient, settings: Settings) -> None:
    res = client.post('/api/auth/register', json={'name': 'X', 'email': 'x@example.com', 'password': 'sehr-geheim-123'})
    assert res.status_code == 404
    assert fetch_all(settings, select(User)) == []


def test_password_is_hashed_in_db(client, settings):
    import asyncio

    from sqlalchemy import select

    from app.db import make_engine, make_sessionmaker
    from app.models import AuthSession, User

    register(client)

    async def read():
        engine = make_engine(settings.database_url)
        async with make_sessionmaker(engine)() as db:
            user = await db.scalar(select(User))
            session = await db.scalar(select(AuthSession))
        await engine.dispose()
        return user, session

    user, session = asyncio.run(read())
    assert user.password_hash.startswith('$argon2id$')
    assert client.cookies.get('smile_session') != session.token_hash  # nur der Hash liegt in der DB


def test_login_rate_limit(client):
    register(client)
    client.post('/api/auth/logout')
    for _ in range(10):
        client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'falsch'})
    res = client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    assert res.status_code == 429


def test_foreign_origin_is_rejected(client):
    register(client)
    client.post('/api/auth/logout')
    body = {'email': 'alex@example.com', 'password': 'sehr-geheim-123'}
    res = client.post('/api/auth/login', json=body, headers={'Origin': 'https://boese.example'})
    assert res.status_code == 403
    ok = client.post('/api/auth/login', json=body, headers={'Origin': 'http://localhost:5173'})
    assert ok.status_code == 200


VALID_TOKEN = 'gueltiger-token-0123456789abcdef'
PUBLIC_STUBS = [
    ('/api/auth/password-reset', {'email': 'neu@example.com'}),
    ('/api/auth/password-reset/confirm', {'token': VALID_TOKEN, 'password': 'sehr-geheim-123'}),
]


@pytest.mark.parametrize(('path', 'body'), PUBLIC_STUBS)
def test_account_stub_without_login_returns_501(client: TestClient, path: str, body: dict) -> None:
    res = client.post(path, json=body)
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}


PUBLIC_ROUTES = [path for path, _ in PUBLIC_STUBS] + ['/api/auth/invitations/check', '/api/auth/invitations/accept']


@pytest.mark.parametrize('path', PUBLIC_ROUTES)
def test_account_stub_with_empty_body_returns_422(client: TestClient, path: str) -> None:
    assert client.post(path, json={}).status_code == 422


# --- Invitation links (AGALL-112) ---

INVALID_LINK = 'Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.'
ACCEPT_BODY = {'token': VALID_TOKEN, 'name': 'Neu', 'password': 'sehr-geheim-456'}


def add_invitation(settings: Settings, email: str = 'neu@example.com', days: int = 7) -> None:
    """Store an invitation for VALID_TOKEN directly, as if an admin had sent it."""
    expires_at = datetime.now(UTC) + timedelta(days=days)
    execute(settings, insert(Invitation).values(email=email, token_hash=hash_token(VALID_TOKEN), expires_at=expires_at))


def test_check_invitation_returns_email_and_expiry(client: TestClient, settings: Settings) -> None:
    add_invitation(settings)

    res = client.post('/api/auth/invitations/check', json={'token': VALID_TOKEN})

    assert res.status_code == 200
    assert res.json()['email'] == 'neu@example.com'
    assert set(res.json()) == {'email', 'expiresAt'}


def test_check_unknown_invitation_returns_404(client: TestClient) -> None:
    res = client.post('/api/auth/invitations/check', json={'token': 'unbekannter-token-0123456789abcdef'})

    assert res.status_code == 404
    assert res.json() == {'detail': INVALID_LINK}


def test_check_expired_invitation_returns_404(client: TestClient, settings: Settings) -> None:
    add_invitation(settings, days=-1)

    res = client.post('/api/auth/invitations/check', json={'token': VALID_TOKEN})

    assert res.status_code == 404
    assert res.json() == {'detail': INVALID_LINK}


def test_accept_invitation_creates_account_and_logs_in(client: TestClient, settings: Settings) -> None:
    add_invitation(settings)

    res = client.post('/api/auth/invitations/accept', json=ACCEPT_BODY)

    assert res.status_code == 201
    assert (res.json()['email'], res.json()['name'], res.json()['onboarded']) == ('neu@example.com', 'Neu', False)
    assert client.get('/api/me').json()['email'] == 'neu@example.com'


def test_accept_invitation_new_password_works_for_login(client: TestClient, settings: Settings) -> None:
    add_invitation(settings)
    client.post('/api/auth/invitations/accept', json=ACCEPT_BODY)
    client.post('/api/auth/logout')

    res = client.post('/api/auth/login', json={'email': 'neu@example.com', 'password': 'sehr-geheim-456'})

    assert res.status_code == 200


def test_accept_invitation_twice_returns_404(client: TestClient, settings: Settings) -> None:
    add_invitation(settings)
    client.post('/api/auth/invitations/accept', json=ACCEPT_BODY)
    client.post('/api/auth/logout')

    res = client.post('/api/auth/invitations/accept', json={**ACCEPT_BODY, 'name': 'Noch wer'})

    assert res.status_code == 404
    assert res.json() == {'detail': INVALID_LINK}
    assert client.get('/api/me').status_code == 401


def test_accept_expired_invitation_returns_404_and_creates_no_account(client: TestClient, settings: Settings) -> None:
    add_invitation(settings, days=-1)

    res = client.post('/api/auth/invitations/accept', json=ACCEPT_BODY)

    assert res.status_code == 404
    assert fetch_all(settings, select(User)) == []


def test_accept_invitation_for_existing_account_returns_409(client: TestClient, settings: Settings) -> None:
    register(client, email='neu@example.com', name='Schon da')
    client.post('/api/auth/logout')
    add_invitation(settings)

    res = client.post('/api/auth/invitations/accept', json=ACCEPT_BODY)

    assert res.status_code == 409
    assert res.json() == {'detail': 'Für diese Adresse gibt es schon ein Konto. Melde dich an.'}


def test_accept_invitation_with_short_password_returns_422(client: TestClient, settings: Settings) -> None:
    add_invitation(settings)

    res = client.post('/api/auth/invitations/accept', json={**ACCEPT_BODY, 'password': 'kurz'})

    assert res.status_code == 422
    assert fetch_all(settings, select(User)) == []
