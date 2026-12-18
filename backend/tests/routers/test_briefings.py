"""GET /api/briefings: the person's newest cards, only from sources they may use (ADR 0003, ADR 0006)."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import insert, select

from app.models import User, WorkBriefing
from app.settings import Settings

from ..conftest import execute, fetch_all, grant_services, register


def add_card(settings: Settings, email: str, source: str, item_id: str, minutes_ago: int = 0) -> None:
    """Store one card for a registered person, as the BriefingWatcher does."""
    user_id = fetch_all(settings, select(User.id).where(User.email == email))[0]
    created = datetime.now(UTC) - timedelta(minutes=minutes_ago)
    card = insert(WorkBriefing).values(
        user_id=user_id,
        source=source,
        graph_item_id=item_id,
        title=f'Titel {item_id}',
        summary='Zusammenfassung.',
        recommendation='Empfehlung.',
        method='Rollen-Prompt',
        created_at=created,
    )
    execute(settings, card)


def test_briefings_without_login_returns_401(client: TestClient) -> None:
    assert client.get('/api/briefings').status_code == 401


def test_briefings_without_cards_returns_empty_list(client: TestClient) -> None:
    register(client)
    assert client.get('/api/briefings').json() == []


def test_briefings_returns_newest_first_with_card_fields(client: TestClient, settings: Settings) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    add_card(settings, 'alex@example.com', 'outlook', 'alt', minutes_ago=10)
    add_card(settings, 'alex@example.com', 'outlook', 'neu')
    body = client.get('/api/briefings').json()
    assert [b['title'] for b in body] == ['Titel neu', 'Titel alt']
    assert set(body[0]) == {
        'id',
        'source',
        'title',
        'occurredAt',
        'summary',
        'recommendation',
        'method',
        'recommendedModel',
        'createdAt',
    }


def test_briefings_returns_at_most_20(client: TestClient, settings: Settings) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    for n in range(22):
        add_card(settings, 'alex@example.com', 'outlook', f'm{n}', minutes_ago=n)
    body = client.get('/api/briefings').json()
    assert len(body) == 20
    assert body[0]['title'] == 'Titel m0'


def test_briefings_hide_sources_without_grant(client: TestClient, settings: Settings) -> None:
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook'])
    add_card(settings, 'alex@example.com', 'outlook', 'mail')
    add_card(settings, 'alex@example.com', 'calendar', 'termin')
    assert [b['source'] for b in client.get('/api/briefings').json()] == ['outlook']


def test_briefings_show_only_own_cards(make_client, settings: Settings) -> None:
    alex, kim = make_client(), make_client()
    register(alex)
    register(kim, email='kim@example.com', name='Kim')
    for email in ('alex@example.com', 'kim@example.com'):
        grant_services(settings, email, ['outlook'])
    add_card(settings, 'kim@example.com', 'outlook', 'kims-mail')
    assert alex.get('/api/briefings').json() == []
    assert len(kim.get('/api/briefings').json()) == 1
