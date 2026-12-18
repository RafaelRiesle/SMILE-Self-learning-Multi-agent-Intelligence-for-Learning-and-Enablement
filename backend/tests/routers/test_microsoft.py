"""Microsoft connection endpoints (AGALL-145): contract stubs that need a login and answer 501 until AGALL-146."""

import pytest
from fastapi.testclient import TestClient

from ..conftest import register

ROUTES = [
    ('GET', '/api/microsoft'),
    ('POST', '/api/microsoft/connect'),
    ('GET', '/api/microsoft/callback?code=abc&state=xyz'),
    ('DELETE', '/api/microsoft'),
]


@pytest.mark.parametrize(('method', 'path'), ROUTES)
def test_microsoft_route_without_login_returns_401(client: TestClient, method: str, path: str) -> None:
    res = client.request(method, path, follow_redirects=False)
    assert res.status_code == 401


@pytest.mark.parametrize(('method', 'path'), ROUTES)
def test_microsoft_route_stub_with_login_returns_501(client: TestClient, method: str, path: str) -> None:
    register(client)
    res = client.request(method, path, follow_redirects=False)
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}


def test_microsoft_callback_documents_settings_return_path(client: TestClient) -> None:
    responses = client.app.openapi()['paths']['/api/microsoft/callback']['get']['responses']
    assert '/einstellungen/datenquellen?microsoft=connected' in responses['302']['description']
