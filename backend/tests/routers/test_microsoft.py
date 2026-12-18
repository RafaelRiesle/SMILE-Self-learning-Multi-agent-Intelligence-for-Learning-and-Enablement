"""Microsoft connection endpoints: connect with a grant, callback checks, status and disconnect (ADR 0006)."""

import hashlib
import logging
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, insert, select, update

from app.microsoft import TokenCipher
from app.models import MicrosoftConnection, MicrosoftOAuthState, UserServiceGrant, WorkBriefing
from app.settings import Settings

from ..conftest import MS_AUTHORITY, FakeMicrosoft, execute, fetch_all, grant_services, register

ROUTES = [
    ('GET', '/api/microsoft'),
    ('POST', '/api/microsoft/connect'),
    ('GET', '/api/microsoft/callback?code=abc&state=xyz'),
    ('DELETE', '/api/microsoft'),
]
CONNECTED = 'http://localhost:5173/einstellungen/datenquellen?microsoft=connected'
FAILED = 'http://localhost:5173/einstellungen/datenquellen?microsoft=error'


def start(client: TestClient, microsoft: FakeMicrosoft) -> dict[str, str]:
    """Start the sign-in, let the fake accept 'good-code' for it and return the authorize URL's query."""
    res = client.post('/api/microsoft/connect')
    assert res.status_code == 200, res.text
    query = {k: v[0] for k, v in parse_qs(urlsplit(res.json()['authorizationUrl']).query).items()}
    microsoft.valid_codes['good-code'] = query['code_challenge']
    return query


def callback(client: TestClient, state: str, code: str = 'good-code') -> str:
    """Call the callback like the browser after Microsoft's sign-in and return where it redirects to."""
    res = client.get('/api/microsoft/callback', params={'code': code, 'state': state}, follow_redirects=False)
    assert res.status_code == 302
    return res.headers['location']


def connect(client: TestClient, microsoft: FakeMicrosoft) -> None:
    """Run the whole sign-in for the logged-in person."""
    assert callback(client, start(client, microsoft)['state']) == CONNECTED


def connections(settings: Settings) -> list[MicrosoftConnection]:
    return fetch_all(settings, select(MicrosoftConnection))


@pytest.mark.parametrize(('method', 'path'), ROUTES)
def test_microsoft_route_without_login_returns_401(client: TestClient, method: str, path: str) -> None:
    res = client.request(method, path, follow_redirects=False)
    assert res.status_code == 401


def test_microsoft_callback_documents_settings_return_path(client: TestClient) -> None:
    responses = client.app.openapi()['paths']['/api/microsoft/callback']['get']['responses']
    assert '/einstellungen/datenquellen?microsoft=connected' in responses['302']['description']


def test_status_without_connection_returns_not_connected(client: TestClient) -> None:
    register(client)
    assert client.get('/api/microsoft').json() == {
        'state': 'not_connected',
        'accountEmail': None,
        'lastCheckedAt': None,
    }


def test_connect_without_grant_returns_403(client: TestClient) -> None:
    register(client)
    res = client.post('/api/microsoft/connect')
    assert res.status_code == 403
    assert res.json() == {'detail': 'Für Outlook und Kalender fehlt dir die Freigabe. Frag einen Admin.'}


def test_connect_without_configuration_returns_503(make_client, settings: Settings) -> None:
    settings.ms_client_id = ''
    client = make_client()
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    res = client.post('/api/microsoft/connect')
    assert res.status_code == 503
    assert res.json() == {'detail': 'Die Microsoft-Anbindung ist noch nicht eingerichtet.'}


def test_connect_returns_authorize_url_with_pkce_and_state(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['calendar'], enable=False)  # a grant is enough to connect
    res = client.post('/api/microsoft/connect')
    url = urlsplit(res.json()['authorizationUrl'])
    query = {k: v[0] for k, v in parse_qs(url.query).items()}
    assert f'{url.scheme}://{url.netloc}{url.path}' == f'{MS_AUTHORITY}/oauth2/v2.0/authorize'
    assert query['redirect_uri'] == 'http://localhost:5173/api/microsoft/callback'
    assert query['code_challenge_method'] == 'S256'
    stored = fetch_all(settings, select(MicrosoftOAuthState))
    assert len(stored) == 1
    # Only the hash of the state is stored, and it expires after 10 minutes.
    assert stored[0].state_hash == hashlib.sha256(query['state'].encode()).hexdigest()
    lifetime = stored[0].expires_at - stored[0].created_at
    assert timedelta(minutes=9) < lifetime <= timedelta(minutes=10)
    assert microsoft.requests == []  # starting the sign-in asks Microsoft nothing


def test_callback_success_stores_encrypted_token_and_redirects(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    connect(client, microsoft)
    [row] = connections(settings)
    assert row.state == 'connected'
    assert row.account_email == 'testperson@example.com'
    assert 'refresh-2' not in row.refresh_token_encrypted
    assert TokenCipher(settings.ms_token_key).decrypt(row.refresh_token_encrypted) == 'refresh-2'
    assert fetch_all(settings, select(MicrosoftOAuthState)) == []
    status = client.get('/api/microsoft').json()
    assert status == {'state': 'connected', 'accountEmail': 'testperson@example.com', 'lastCheckedAt': None}


def test_callback_reused_state_redirects_with_error(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    query = start(client, microsoft)
    assert callback(client, query['state']) == CONNECTED
    microsoft.valid_codes['good-code'] = query['code_challenge']
    assert callback(client, query['state']) == FAILED


def test_callback_state_of_other_person_redirects_with_error(
    make_client, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    attacker, victim = make_client(), make_client()
    register(attacker, email='eve@example.com', name='Eve')
    grant_services(settings, 'eve@example.com', ['outlook'])
    query = start(attacker, microsoft)
    register(victim)
    grant_services(settings, 'alex@example.com', ['outlook'])
    assert callback(victim, query['state']) == FAILED
    assert connections(settings) == []


def test_callback_expired_state_redirects_with_error(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    query = start(client, microsoft)
    execute(settings, update(MicrosoftOAuthState).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
    assert callback(client, query['state']) == FAILED
    assert connections(settings) == []


def test_callback_error_from_microsoft_redirects_with_error_and_logs_no_description(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft, caplog: pytest.LogCaptureFixture
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    query = start(client, microsoft)
    caplog.set_level(logging.DEBUG)
    # A long description must not turn the redirect into a 422.
    params = {'error': 'access_denied', 'error_description': 'geheimer-text' * 400, 'state': query['state']}
    res = client.get('/api/microsoft/callback', params=params, follow_redirects=False)
    assert res.headers['location'] == FAILED
    smile_logs = ' '.join(r.getMessage() for r in caplog.records if r.name.startswith('smile'))
    assert 'Microsoft sign-in failed' in smile_logs
    assert 'geheimer-text' not in smile_logs
    assert connections(settings) == []


def test_callback_rejected_code_redirects_with_error(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    query = start(client, microsoft)
    assert callback(client, query['state'], code='falscher-code') == FAILED
    assert connections(settings) == []


def test_callback_without_grant_redirects_with_error(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    query = start(client, microsoft)
    execute(settings, delete(UserServiceGrant))  # an admin withdrew the grant in the meantime
    assert callback(client, query['state']) == FAILED
    assert connections(settings) == []


def test_disconnect_deletes_connection_and_briefings(
    client: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    connect(client, microsoft)
    user_id = connections(settings)[0].user_id
    execute(
        settings,
        insert(WorkBriefing).values(
            user_id=user_id, source='outlook', graph_item_id='m1', title='T', summary='S', recommendation='R'
        ),
    )
    start(client, microsoft)  # a pending sign-in goes too
    assert client.delete('/api/microsoft').status_code == 204
    assert connections(settings) == []
    assert fetch_all(settings, select(WorkBriefing)) == []
    assert fetch_all(settings, select(MicrosoftOAuthState)) == []
    assert client.get('/api/microsoft').json()['state'] == 'not_connected'
