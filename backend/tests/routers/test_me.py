"""GET /api/me tells the frontend whether the current user is an admin."""

from fastapi.testclient import TestClient

from ..conftest import register


def test_me_new_user_is_not_admin(client: TestClient) -> None:
    assert register(client)['isAdmin'] is False
    assert client.get('/api/me').json()['isAdmin'] is False
