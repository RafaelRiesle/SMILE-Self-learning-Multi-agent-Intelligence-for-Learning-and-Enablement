"""/api/me reports the admin role and lets people switch on work data sources only with an admin's grant."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from httpx import Response
from sqlalchemy import insert, update

from app.models import User, UserService, UserServiceGrant
from app.settings import Settings

from ..conftest import FakeAgent, FakeMailer, execute, register

LAST_ADMIN_DETAIL = (
    'Du bist der letzte Admin. Gib erst einer anderen Person die Admin-Rolle, dann kannst du dein Konto löschen.'
)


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


def test_agent_never_reachable_every_source_needs_a_grant(client: TestClient, agent: FakeAgent) -> None:
    agent.down = True
    register(client)
    assert client.get('/api/me').json()['enabledServices'] == []
    res = client.patch('/api/me', json={'enabledServices': ['artificial_analysis']})
    assert res.status_code == 403
    assert res.json() == {'detail': 'Für artificial_analysis fehlt dir die Freigabe. Frag einen Admin.'}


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


@pytest.mark.parametrize('service_id', ['foo', 'http://evil'])
def test_enable_unknown_service_returns_422_and_saves_nothing(client: TestClient, service_id: str) -> None:
    register(client)
    res = client.patch('/api/me', json={'enabledServices': [service_id], 'answerStyle': 'detailed'})
    assert res.status_code == 422
    me = client.get('/api/me').json()
    assert me['enabledServices'] == [] and me['answerStyle'] is None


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


ACCOUNT_ROUTES = [
    ('/api/me/password', {'currentPassword': 'sehr-geheim-123', 'newPassword': 'noch-geheimer-456'}),
    ('/api/me/delete', {'password': 'sehr-geheim-123'}),
]


@pytest.mark.parametrize(('path', 'body'), ACCOUNT_ROUTES)
def test_account_route_without_login_returns_401(client: TestClient, path: str, body: dict) -> None:
    assert client.post(path, json=body).status_code == 401


def delete_account(client: TestClient, password: str = 'sehr-geheim-123') -> Response:
    """Delete the logged-in account."""
    return client.post('/api/me/delete', json={'password': password})


def test_delete_account_with_right_password_logs_out_and_blocks_login(client: TestClient) -> None:
    register(client)

    res = delete_account(client)

    assert res.status_code == 204
    assert client.get('/api/me').status_code == 401
    login = client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    assert login.status_code == 401


def test_delete_account_sends_confirmation_to_old_address(client: TestClient, mailer: FakeMailer) -> None:
    register(client)

    assert delete_account(client).status_code == 204

    assert [mail.to for mail in mailer.sent] == ['alex@example.com']


def test_delete_account_when_mail_fails_still_deletes(client: TestClient, mailer: FakeMailer) -> None:
    register(client)
    mailer.down = True

    assert delete_account(client).status_code == 204
    assert (
        client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'}).status_code
        == 401
    )


def test_delete_account_with_wrong_password_returns_400_and_keeps_account(
    client: TestClient, mailer: FakeMailer
) -> None:
    register(client)

    res = delete_account(client, 'falsch-falsch-1')

    assert res.status_code == 400
    assert res.json() == {'detail': 'Dein Passwort stimmt nicht.'}
    assert client.get('/api/me').status_code == 200
    assert mailer.sent == []


def test_delete_account_as_last_admin_returns_409_and_keeps_account(client: TestClient, settings: Settings) -> None:
    register(client)
    execute(settings, update(User).values(is_admin=True))

    res = delete_account(client)

    assert res.status_code == 409
    assert res.json() == {'detail': LAST_ADMIN_DETAIL}
    assert client.get('/api/me').status_code == 200


def test_delete_account_after_too_many_wrong_tries_returns_429(client: TestClient) -> None:
    register(client)
    for _ in range(10):
        assert delete_account(client, 'falsch-falsch-1').status_code == 400

    # Shares the login's lock: even the right password is refused until the window has passed.
    assert delete_account(client).status_code == 429


OLD_PASSWORD = 'sehr-geheim-123'
NEW_PASSWORD = 'noch-geheimer-456'
WRONG_PASSWORD_DETAIL = {'detail': 'Dein aktuelles Passwort stimmt nicht.'}


def login(client: TestClient, password: str) -> int:
    """Log alex@example.com in with `password` and return the status code."""
    return client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': password}).status_code


def change(client: TestClient, current: str = OLD_PASSWORD, new: str = NEW_PASSWORD) -> Response:
    """Change the password of the logged-in account."""
    return client.post('/api/me/password', json={'currentPassword': current, 'newPassword': new})


def test_change_password_with_right_password_allows_only_new_login(make_client: Callable[[], TestClient]) -> None:
    client = make_client()
    register(client, password=OLD_PASSWORD)

    assert change(client).status_code == 204

    other = make_client()
    assert login(other, OLD_PASSWORD) == 401
    assert login(other, NEW_PASSWORD) == 200


def test_change_password_with_wrong_password_returns_400_and_keeps_old(make_client: Callable[[], TestClient]) -> None:
    client = make_client()
    register(client, password=OLD_PASSWORD)

    res = change(client, current='falsch-falsch-1')

    assert res.status_code == 400
    assert res.json() == WRONG_PASSWORD_DETAIL
    assert login(make_client(), OLD_PASSWORD) == 200


def test_change_password_logs_out_other_device_and_keeps_current(make_client: Callable[[], TestClient]) -> None:
    current = make_client()
    register(current, password=OLD_PASSWORD)
    other = make_client()
    assert login(other, OLD_PASSWORD) == 200

    assert change(current).status_code == 204

    assert current.get('/api/me').status_code == 200
    assert other.get('/api/me').status_code == 401


def test_change_password_with_too_short_new_password_returns_422(client: TestClient) -> None:
    register(client, password=OLD_PASSWORD)
    assert change(client, new='kurz').status_code == 422
    assert login(client, OLD_PASSWORD) == 200


def test_change_password_after_too_many_wrong_tries_returns_429(client: TestClient) -> None:
    register(client, password=OLD_PASSWORD)
    for _ in range(10):
        assert change(client, current='falsch-falsch-1').status_code == 400

    # Locked like the login: even the right password is refused until the window has passed.
    assert change(client).status_code == 429


@pytest.mark.parametrize('level', ['beginner', 'intermediate', 'advanced'])
def test_me_update_ai_experience_stored_and_returned(client: TestClient, level: str) -> None:
    assert register(client)['aiExperience'] is None
    res = client.patch('/api/me', json={'aiExperience': level})
    assert res.status_code == 200, res.text
    assert res.json()['aiExperience'] == level
    assert client.get('/api/me').json()['aiExperience'] == level


def test_me_update_ai_experience_null_clears_it(client: TestClient) -> None:
    register(client)
    client.patch('/api/me', json={'aiExperience': 'advanced'})
    res = client.patch('/api/me', json={'aiExperience': None})
    assert res.status_code == 200, res.text
    assert client.get('/api/me').json()['aiExperience'] is None


def test_me_update_without_ai_experience_keeps_it(client: TestClient) -> None:
    register(client)
    client.patch('/api/me', json={'aiExperience': 'beginner'})
    client.patch('/api/me', json={'answerStyle': 'detailed'})
    assert client.get('/api/me').json()['aiExperience'] == 'beginner'


@pytest.mark.parametrize('level', ['expert', 'Beginner', ''])
def test_me_update_unknown_ai_experience_returns_422_and_saves_nothing(client: TestClient, level: str) -> None:
    register(client)
    res = client.patch('/api/me', json={'aiExperience': level, 'answerStyle': 'detailed'})
    assert res.status_code == 422
    me = client.get('/api/me').json()
    assert me['aiExperience'] is None and me['answerStyle'] is None
