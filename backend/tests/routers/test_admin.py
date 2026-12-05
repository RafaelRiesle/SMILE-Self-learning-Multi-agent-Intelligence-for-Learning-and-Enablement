"""Admin endpoint stubs: they exist for the contract, require login and do nothing until AGALL-101."""

import pytest
from fastapi.testclient import TestClient

from ..conftest import register

STUBS = [
    ('GET', '/api/admin/users', None),
    ('PATCH', '/api/admin/users/00000000-0000-0000-0000-000000000001', {'grantedServices': ['jira']}),
]


@pytest.mark.parametrize(('method', 'path', 'body'), STUBS)
def test_admin_stub_without_login_returns_401(client: TestClient, method: str, path: str, body: dict | None) -> None:
    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(('method', 'path', 'body'), STUBS)
def test_admin_stub_with_login_returns_501(client: TestClient, method: str, path: str, body: dict | None) -> None:
    register(client)
    res = client.request(method, path, json=body)
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}


def test_admin_update_with_public_service_returns_422(client: TestClient) -> None:
    register(client)
    path = '/api/admin/users/00000000-0000-0000-0000-000000000001'
    assert client.patch(path, json={'grantedServices': ['artificial_analysis']}).status_code == 422
