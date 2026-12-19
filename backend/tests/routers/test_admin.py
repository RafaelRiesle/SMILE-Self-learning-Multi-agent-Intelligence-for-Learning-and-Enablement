"""Admin user management: only admins may list people, grant work data sources and assign the admin role."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app.models import AdminAuditEntry, User, UserService, UserServiceGrant
from app.settings import Settings

from ..conftest import execute, fetch_all, make_admin, register

UNKNOWN_ID = '00000000-0000-0000-0000-000000000001'
ROUTES = [
    ('GET', '/api/admin/users', None),
    ('PATCH', f'/api/admin/users/{UNKNOWN_ID}', {'grantedServices': ['jira']}),
    ('DELETE', f'/api/admin/users/{UNKNOWN_ID}', None),
]


def login_as(client: TestClient, email: str) -> None:
    """Switch the client's session to another registered person."""
    client.post('/api/auth/logout')
    res = client.post('/api/auth/login', json={'email': email, 'password': 'sehr-geheim-123'})
    assert res.status_code == 200, res.text


def setup_admin_and_person(client: TestClient, settings: Settings) -> str:
    """Register an admin (alex@) and a person (kim@), log in as the admin and return the person's id."""
    register(client)
    make_admin(settings)
    person_id = register(client, email='kim@example.com', name='Kim')['id']
    login_as(client, 'alex@example.com')
    return person_id


def audit_rows(settings: Settings) -> list[AdminAuditEntry]:
    """Return every admin_audit_log row, oldest first."""
    return fetch_all(settings, select(AdminAuditEntry).order_by(AdminAuditEntry.id))


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_admin_route_without_login_returns_401(client: TestClient, method: str, path: str, body: dict | None) -> None:
    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.parametrize(('method', 'path', 'body'), ROUTES)
def test_admin_route_as_non_admin_returns_403(client: TestClient, method: str, path: str, body: dict | None) -> None:
    register(client)
    res = client.request(method, path, json=body)
    assert res.status_code == 403
    assert res.json() == {'detail': 'Nur für Admins.'}


def test_delete_user_stub_returns_501(client: TestClient, settings: Settings) -> None:
    # Contract stub until AGALL-158: the admin check runs, nothing is deleted.
    person_id = setup_admin_and_person(client, settings)
    audit_before = len(audit_rows(settings))
    res = client.delete(f'/api/admin/users/{person_id}')
    assert res.status_code == 501
    assert res.json() == {'detail': 'Noch nicht verfügbar.'}
    assert [u['email'] for u in client.get('/api/admin/users').json()] == ['alex@example.com', 'kim@example.com']
    assert len(audit_rows(settings)) == audit_before


def test_admin_update_with_public_service_returns_422(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    res = client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['artificial_analysis']})
    assert res.status_code == 422


def test_admin_update_unknown_user_returns_404(client: TestClient, settings: Settings) -> None:
    setup_admin_and_person(client, settings)
    res = client.patch(f'/api/admin/users/{UNKNOWN_ID}', json={'isAdmin': True})
    assert res.status_code == 404
    assert res.json() == {'detail': 'Person nicht gefunden.'}
    assert len(audit_rows(settings)) == 1  # only the row from the admin command


def test_list_users_returns_everyone_sorted_by_email(client: TestClient, settings: Settings) -> None:
    register(client, email='zoe@example.com', name='Zoe')
    register(client)
    make_admin(settings)
    login_as(client, 'alex@example.com')

    res = client.get('/api/admin/users')
    assert res.status_code == 200, res.text
    users = res.json()
    assert [u['email'] for u in users] == ['alex@example.com', 'zoe@example.com']
    assert users[0]['isAdmin'] is True and users[0]['grantedServices'] == []
    assert users[1] == {
        'id': users[1]['id'],
        'email': 'zoe@example.com',
        'name': 'Zoe',
        'isAdmin': False,
        'grantedServices': [],
    }


def test_grant_services_stores_grants_and_one_audit_row_each(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    admin_id = client.get('/api/me').json()['id']

    res = client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['jira', 'confluence', 'jira']})
    assert res.status_code == 200, res.text
    assert res.json()['grantedServices'] == ['confluence', 'jira']

    grants = fetch_all(settings, select(UserServiceGrant).order_by(UserServiceGrant.service_id))
    assert [(str(g.user_id), g.service_id, str(g.granted_by_id)) for g in grants] == [
        (person_id, 'confluence', admin_id),
        (person_id, 'jira', admin_id),
    ]
    rows = [r for r in audit_rows(settings) if r.action == 'service_grant']
    assert sorted((r.service_id, r.old_value, r.new_value) for r in rows) == [
        ('confluence', False, True),
        ('jira', False, True),
    ]
    assert {(str(r.actor_id), str(r.target_user_id)) for r in rows} == {(admin_id, person_id)}


def test_unchanged_grant_keeps_granter_and_writes_no_audit_row(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['jira']})
    before = fetch_all(settings, select(UserServiceGrant))
    count = len(audit_rows(settings))

    res = client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['jira']})
    assert res.status_code == 200, res.text

    after = fetch_all(settings, select(UserServiceGrant))
    assert [(g.granted_by_id, g.granted_at) for g in after] == [(g.granted_by_id, g.granted_at) for g in before]
    assert len(audit_rows(settings)) == count


def test_empty_update_changes_nothing(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    count = len(audit_rows(settings))
    res = client.patch(f'/api/admin/users/{person_id}', json={})
    assert res.status_code == 200, res.text
    assert res.json()['isAdmin'] is False and res.json()['grantedServices'] == []
    assert len(audit_rows(settings)) == count


def test_revoke_grant_switches_service_off_and_writes_audit_row(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['jira', 'confluence']})
    login_as(client, 'kim@example.com')
    assert client.patch('/api/me', json={'enabledServices': ['jira', 'confluence']}).status_code == 200
    login_as(client, 'alex@example.com')

    res = client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['confluence']})
    assert res.status_code == 200, res.text
    assert res.json()['grantedServices'] == ['confluence']

    enabled = fetch_all(settings, select(UserService.service_id).where(UserService.user_id == person_id))
    assert enabled == ['confluence']
    last = audit_rows(settings)[-1]
    assert (last.action, last.service_id, last.old_value, last.new_value) == ('service_grant', 'jira', True, False)


def test_set_admin_role_writes_one_audit_row(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    admin_id = client.get('/api/me').json()['id']

    res = client.patch(f'/api/admin/users/{person_id}', json={'isAdmin': True})
    assert res.status_code == 200, res.text
    assert res.json()['isAdmin'] is True

    rows = [r for r in audit_rows(settings) if str(r.target_user_id) == person_id]
    assert [(r.action, r.service_id, r.old_value, r.new_value, str(r.actor_id)) for r in rows] == [
        ('admin_role', None, False, True, admin_id)
    ]


def test_remove_admin_role_from_non_admin_changes_nothing(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    count = len(audit_rows(settings))
    res = client.patch(f'/api/admin/users/{person_id}', json={'isAdmin': False})
    assert res.status_code == 200, res.text
    assert len(audit_rows(settings)) == count


def test_last_admin_removing_own_role_returns_409(client: TestClient, settings: Settings) -> None:
    setup_admin_and_person(client, settings)
    admin_id = client.get('/api/me').json()['id']
    count = len(audit_rows(settings))

    res = client.patch(f'/api/admin/users/{admin_id}', json={'isAdmin': False})
    assert res.status_code == 409
    assert res.json() == {'detail': 'Es muss mindestens einen Admin geben.'}
    assert client.get('/api/me').json()['isAdmin'] is True
    assert len(audit_rows(settings)) == count


def test_last_admin_conflict_rolls_back_grants_in_same_request(client: TestClient, settings: Settings) -> None:
    setup_admin_and_person(client, settings)
    admin_id = client.get('/api/me').json()['id']
    count = len(audit_rows(settings))

    res = client.patch(f'/api/admin/users/{admin_id}', json={'isAdmin': False, 'grantedServices': ['jira']})
    assert res.status_code == 409
    assert fetch_all(settings, select(UserServiceGrant)) == []
    assert len(audit_rows(settings)) == count


def test_admin_removing_own_role_with_second_admin_succeeds(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    admin_id = client.get('/api/me').json()['id']
    client.patch(f'/api/admin/users/{person_id}', json={'isAdmin': True})

    res = client.patch(f'/api/admin/users/{admin_id}', json={'isAdmin': False})
    assert res.status_code == 200, res.text
    assert res.json()['isAdmin'] is False
    assert client.get('/api/admin/users').status_code == 403
    admins = fetch_all(settings, select(User.email).where(User.is_admin))
    assert admins == ['kim@example.com']


def test_admin_can_grant_services_to_themselves(client: TestClient, settings: Settings) -> None:
    setup_admin_and_person(client, settings)
    admin_id = client.get('/api/me').json()['id']

    res = client.patch(f'/api/admin/users/{admin_id}', json={'grantedServices': ['jira']})
    assert res.status_code == 200, res.text
    assert client.patch('/api/me', json={'enabledServices': ['jira']}).status_code == 200


def test_new_grant_does_not_switch_on_legacy_service(client: TestClient, settings: Settings) -> None:
    person_id = setup_admin_and_person(client, settings)
    # Legacy row: switched on before grants existed, so there is no grant.
    execute(settings, insert(UserService).values(user_id=person_id, service_id='jira'))

    res = client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['jira']})
    assert res.status_code == 200, res.text
    assert fetch_all(settings, select(UserService).where(UserService.user_id == person_id)) == []
