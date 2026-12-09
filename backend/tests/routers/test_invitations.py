"""Invitation endpoints (AGALL-109 contract): only admins reach them, and until AGALL-111 they answer 501."""

import pytest
from fastapi.testclient import TestClient

from app.settings import Settings

from ..conftest import make_admin, register

UNKNOWN_ID = '00000000-0000-0000-0000-000000000001'
ROUTES = [
    ('GET', '/api/admin/invitations', None),
    ('POST', '/api/admin/invitations', {'email': 'neu@example.com'}),
    ('POST', f'/api/admin/invitations/{UNKNOWN_ID}/resend', None),
    ('DELETE', f'/api/admin/invitations/{UNKNOWN_ID}', None),
]


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_invitation_route_without_login_returns_401(
    client: TestClient, method: str, path: str, body: dict | None
) -> None:
    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_invitation_route_as_non_admin_returns_403(
    client: TestClient, method: str, path: str, body: dict | None
) -> None:
    register(client)
    res = client.request(method, path, json=body)
    assert res.status_code == 403
    assert res.json() == {'detail': 'Nur für Admins.'}


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_invitation_route_as_admin_returns_501(
    client: TestClient, settings: Settings, method: str, path: str, body: dict | None
) -> None:
    register(client)
    make_admin(settings)
    res = client.request(method, path, json=body)
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}
