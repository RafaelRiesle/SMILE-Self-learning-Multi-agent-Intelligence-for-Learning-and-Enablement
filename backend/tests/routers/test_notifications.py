"""Notifications of the logged-in person: list, mark one read, mark all read; never another person's (AGALL-141)."""

import uuid
from datetime import UTC, date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app.models import Notification
from app.settings import Settings

from ..conftest import execute, fetch_all, register

UNKNOWN_ID = '00000000-0000-0000-0000-000000000001'
ROUTES = [
    ('GET', '/api/notifications'),
    ('POST', f'/api/notifications/{UNKNOWN_ID}/read'),
    ('POST', '/api/notifications/read-all'),
]


def add_notification(
    settings: Settings, user_id: str, period_start: date, created_at: datetime, read: bool = False
) -> str:
    """Store one weekly update for a person directly in the database and return its id."""
    notification_id = uuid.uuid4()
    execute(
        settings,
        insert(Notification).values(
            id=notification_id,
            user_id=uuid.UUID(user_id),
            kind='weekly_update',
            period_start=period_start,
            items=[{'text': 'Modell A von Anbieter B: schnell und günstig.', 'why': None}],
            sources=['Artificial Analysis'],
            created_at=created_at,
            read_at=created_at if read else None,
        ),
    )
    return str(notification_id)


def login_as(client: TestClient, email: str) -> None:
    """Switch the client's session to another registered person."""
    client.post('/api/auth/logout')
    res = client.post('/api/auth/login', json={'email': email, 'password': 'sehr-geheim-123'})
    assert res.status_code == 200, res.text


@pytest.mark.parametrize(('method', 'path'), ROUTES)
def test_routes_without_login_return_401(client: TestClient, method: str, path: str) -> None:
    assert client.request(method, path).status_code == 401


def test_list_without_notifications_returns_empty(client: TestClient) -> None:
    register(client)

    res = client.get('/api/notifications')

    assert res.status_code == 200
    assert res.json() == {'unreadCount': 0, 'notifications': []}


def test_list_returns_only_own_notifications_newest_first(client: TestClient, settings: Settings) -> None:
    other = register(client, email='kim@example.com', name='Kim')
    add_notification(settings, other['id'], date(2026, 12, 14), datetime(2026, 12, 17, 9, tzinfo=UTC))
    me = register(client)
    older = add_notification(settings, me['id'], date(2026, 12, 7), datetime(2026, 12, 10, 9, tzinfo=UTC), read=True)
    newer = add_notification(settings, me['id'], date(2026, 12, 14), datetime(2026, 12, 17, 9, tzinfo=UTC))

    body = client.get('/api/notifications').json()

    assert body['unreadCount'] == 1
    assert [n['id'] for n in body['notifications']] == [newer, older]
    first = body['notifications'][0]
    assert first == {
        'id': newer,
        'kind': 'weekly_update',
        'periodStart': '2026-12-14',
        'items': [{'text': 'Modell A von Anbieter B: schnell und günstig.', 'why': None}],
        'sources': ['Artificial Analysis'],
        'createdAt': first['createdAt'],
        'read': False,
    }
    assert body['notifications'][1]['read'] is True


def test_list_returns_at_most_20_notifications(client: TestClient, settings: Settings) -> None:
    me = register(client)
    for week in range(21):
        add_notification(
            settings, me['id'], date.fromordinal(date(2026, 1, 5).toordinal() + 7 * week), datetime.now(UTC)
        )

    body = client.get('/api/notifications').json()

    assert len(body['notifications']) == 20
    assert body['unreadCount'] == 21  # the count covers every unread row, not only the listed ones


def test_mark_read_sets_read_and_lowers_unread_count(client: TestClient, settings: Settings) -> None:
    me = register(client)
    notification_id = add_notification(settings, me['id'], date(2026, 12, 14), datetime.now(UTC))

    res = client.post(f'/api/notifications/{notification_id}/read')

    assert res.status_code == 204
    body = client.get('/api/notifications').json()
    assert body['unreadCount'] == 0
    assert body['notifications'][0]['read'] is True


def test_mark_read_twice_keeps_first_read_time(client: TestClient, settings: Settings) -> None:
    me = register(client)
    notification_id = add_notification(settings, me['id'], date(2026, 12, 14), datetime.now(UTC))
    client.post(f'/api/notifications/{notification_id}/read')
    first = fetch_all(settings, select(Notification.read_at))[0]

    assert client.post(f'/api/notifications/{notification_id}/read').status_code == 204

    assert fetch_all(settings, select(Notification.read_at)) == [first]


def test_mark_read_foreign_notification_returns_404(client: TestClient, settings: Settings) -> None:
    other = register(client, email='kim@example.com', name='Kim')
    foreign = add_notification(settings, other['id'], date(2026, 12, 14), datetime.now(UTC))
    register(client)

    res = client.post(f'/api/notifications/{foreign}/read')

    assert res.status_code == 404
    assert res.json() == {'detail': 'Benachrichtigung nicht gefunden.'}
    assert fetch_all(settings, select(Notification.read_at)) == [None]


def test_read_all_marks_every_own_notification(client: TestClient, settings: Settings) -> None:
    other = register(client, email='kim@example.com', name='Kim')
    add_notification(settings, other['id'], date(2026, 12, 14), datetime.now(UTC))
    me = register(client)
    add_notification(settings, me['id'], date(2026, 12, 7), datetime.now(UTC))
    add_notification(settings, me['id'], date(2026, 12, 14), datetime.now(UTC))

    res = client.post('/api/notifications/read-all')

    assert res.status_code == 204
    assert client.get('/api/notifications').json()['unreadCount'] == 0
    login_as(client, 'kim@example.com')
    assert client.get('/api/notifications').json()['unreadCount'] == 1


def test_deleting_account_deletes_notifications(client: TestClient, settings: Settings) -> None:
    me = register(client)
    add_notification(settings, me['id'], date(2026, 12, 14), datetime.now(UTC))

    assert client.post('/api/me/delete', json={'password': 'sehr-geheim-123'}).status_code == 204

    assert fetch_all(settings, select(Notification)) == []
