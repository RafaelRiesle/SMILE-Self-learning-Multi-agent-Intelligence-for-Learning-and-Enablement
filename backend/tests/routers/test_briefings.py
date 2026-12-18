"""Briefing cards (AGALL-145): contract stub that needs a login and answers 501 until AGALL-146."""

from fastapi.testclient import TestClient

from ..conftest import register


def test_briefings_without_login_returns_401(client: TestClient) -> None:
    assert client.get('/api/briefings').status_code == 401


def test_briefings_stub_with_login_returns_501(client: TestClient) -> None:
    register(client)
    res = client.get('/api/briefings')
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}
