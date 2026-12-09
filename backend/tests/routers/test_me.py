"""/api/me reports the admin role and lets people switch on work data sources only with an admin's grant."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert

from app.models import UserService, UserServiceGrant
from app.settings import Settings

from ..conftest import execute, register


def test_me_new_user_is_not_admin(client: TestClient) -> None:
    assert register(client)['isAdmin'] is False
    assert client.get('/api/me').json()['isAdmin'] is False


def test_enable_work_data_without_grant_returns_403(client: TestClient) -> None:
    register(client)
    res = client.patch('/api/me', json={'enabledServices': ['artificial_analysis', 'jira'], 'answerStyle': 'detailed'})
    assert res.status_code == 403
    assert res.json() == {'detail': 'Für Jira fehlt dir die Freigabe. Frag einen Admin.'}
    # The whole request is rejected, so the other field in it is not saved either.
    me = client.get('/api/me').json()
    assert me['enabledServices'] == [] and me['answerStyle'] is None


def test_enable_several_work_data_without_grant_names_all(client: TestClient) -> None:
    register(client)
    res = client.patch('/api/me', json={'enabledServices': ['jira', 'confluence', 'outlook']})
    assert res.status_code == 403
    assert res.json() == {'detail': 'Für Outlook, Jira und Confluence fehlt dir die Freigabe. Frag einen Admin.'}


def test_enable_public_service_without_grant_succeeds(client: TestClient) -> None:
    register(client)
    res = client.patch('/api/me', json={'enabledServices': ['artificial_analysis']})
    assert res.status_code == 200, res.text
    assert res.json()['enabledServices'] == ['artificial_analysis']


def test_enable_work_data_with_grant_succeeds(client: TestClient, settings: Settings) -> None:
    user_id = register(client)['id']
    execute(settings, insert(UserServiceGrant).values(user_id=user_id, service_id='jira'))
    res = client.patch('/api/me', json={'enabledServices': ['jira']})
    assert res.status_code == 200, res.text
    assert res.json()['enabledServices'] == ['jira']


def test_me_hides_enabled_service_without_grant(client: TestClient, settings: Settings) -> None:
    # Legacy row: switched on before grants existed, so there is no grant.
    user_id = register(client)['id']
    execute(settings, insert(UserService).values(user_id=user_id, service_id='jira'))
    assert client.get('/api/me').json()['enabledServices'] == []

    res = client.patch('/api/me', json={'answerStyle': 'detailed', 'enabledServices': ['artificial_analysis']})
    assert res.status_code == 200, res.text
    assert res.json()['enabledServices'] == ['artificial_analysis']


ACCOUNT_STUBS = [
    ('/api/me/password', {'currentPassword': 'sehr-geheim-123', 'newPassword': 'noch-geheimer-456'}),
    ('/api/me/delete', {'password': 'sehr-geheim-123'}),
]


@pytest.mark.parametrize(('path', 'body'), ACCOUNT_STUBS)
def test_account_route_without_login_returns_401(client: TestClient, path: str, body: dict) -> None:
    assert client.post(path, json=body).status_code == 401


@pytest.mark.parametrize(('path', 'body'), ACCOUNT_STUBS)
def test_account_route_logged_in_returns_501(client: TestClient, path: str, body: dict) -> None:
    register(client)
    res = client.post(path, json=body)
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}
