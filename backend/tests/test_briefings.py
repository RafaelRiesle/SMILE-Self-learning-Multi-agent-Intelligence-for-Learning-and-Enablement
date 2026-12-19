"""BriefingWatcher: check Graph for new mails and appointments and call the agent only when something is new."""

import logging
import threading
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, update

from app.microsoft import TokenCipher
from app.models import MicrosoftConnection, User, UserService, WorkBriefing
from app.settings import Settings

from .conftest import (
    FakeAgent,
    FakeMicrosoft,
    connect_microsoft,
    execute,
    fetch_all,
    grant_services,
    graph_event,
    graph_mail,
    register,
)


@pytest.fixture
def connected(client: TestClient, settings: Settings, microsoft: FakeMicrosoft) -> TestClient:
    """Log in Alex with Outlook and calendar granted and switched on, and connect the Microsoft account.

    The rhythm is "event", so every check reads Microsoft; the rhythm tests below set another one.
    """
    register(client)
    grant_services(settings, 'alex@example.com', ['outlook', 'calendar'])
    set_rhythm(settings, 'event')
    connect_microsoft(client, microsoft)
    microsoft.requests.clear()
    return client


def set_rhythm(settings: Settings, rhythm: str) -> None:
    """Set Alex's notification rhythm as PATCH /api/me would."""
    execute(settings, update(User).values(notification_rhythm=rhythm))


def checked_ago(settings: Settings, delta: timedelta) -> None:
    """Pretend the last check of the connection happened `delta` ago."""
    execute(settings, update(MicrosoftConnection).values(last_checked_at=datetime.now(UTC) - delta))


def check(client: TestClient) -> None:
    """Run one check of the watcher, as the background loop does every interval."""
    assert client.portal is not None  # set while the TestClient is open
    client.portal.call(client.app.state.briefings.check_all)


def connection(settings: Settings) -> MicrosoftConnection:
    return fetch_all(settings, select(MicrosoftConnection))[0]


def cards(settings: Settings) -> list[WorkBriefing]:
    return fetch_all(settings, select(WorkBriefing).order_by(WorkBriefing.graph_item_id))


def briefing_calls(agent: FakeAgent) -> list[dict]:
    return [r for r in agent.requests if 'items' in r]


def test_watcher_without_grant_makes_no_graph_call(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    execute(settings, delete(UserService))  # Outlook and calendar switched off: nothing is usable
    check(connected)
    assert microsoft.requests == []  # not even a token refresh


def test_watcher_first_check_sets_baseline_without_cards(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    microsoft.mail = [graph_mail('m1'), graph_mail('m2'), graph_mail('m3')]
    microsoft.events = [graph_event('e1')]
    check(connected)
    assert cards(settings) == []
    assert briefing_calls(agent) == []
    row = connection(settings)
    assert row.mail_delta_link and 'deltatoken=' in row.mail_delta_link
    assert row.calendar_delta_link and 'deltatoken=' in row.calendar_delta_link
    assert row.last_checked_at is not None


def test_watcher_empty_delta_calls_no_agent(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    check(connected)
    assert briefing_calls(agent) == []
    assert len(microsoft.graph_calls()) == 4  # two sources, two checks


def test_watcher_new_mail_creates_one_card_and_none_on_next_check(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    microsoft.mail_changes = [graph_mail('m-neu')]
    check(connected)
    [card] = cards(settings)
    assert (card.source, card.graph_item_id, card.title) == ('outlook', 'm-neu', 'Angebot bis Freitag')
    assert card.summary == 'Zusammenfassung: Angebot bis Freitag'
    [call] = briefing_calls(agent)
    assert call['profile'] == {'name': 'Alex', 'position': None, 'answer_style': None, 'update_day': None}
    assert call['items'] == [
        {
            'item_id': 'm-neu',
            'source': 'outlook',
            'subject': 'Angebot bis Freitag',
            'sender': 'Kim Muster',
            'occurred_at': '2099-01-01T09:30:00Z',
            'ends_at': None,
            'preview': 'Kannst du mir das Angebot bis Freitag schicken?',
        }
    ]
    check(connected)
    assert len(cards(settings)) == 1
    assert len(briefing_calls(agent)) == 1


def test_watcher_new_appointment_creates_card(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    check(connected)
    microsoft.event_changes = [graph_event('e-neu')]
    check(connected)
    [card] = cards(settings)
    assert (card.source, card.title) == ('calendar', 'Workshop KI')
    assert card.occurred_at is not None and card.occurred_at.isoformat() == '2099-01-02T10:00:00+00:00'


def test_watcher_ignores_old_removed_and_known_items(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    microsoft.mail_changes = [
        graph_mail('alt', received='2020-01-01T08:00:00Z'),  # e.g. marked as read: older than the connection
        {'id': 'weg', '@removed': {'reason': 'deleted'}},
    ]
    check(connected)
    assert cards(settings) == []
    assert briefing_calls(agent) == []


def test_watcher_agent_failure_keeps_delta_link(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    link = connection(settings).mail_delta_link
    microsoft.mail_changes = [graph_mail('m-neu')]
    agent.fail_with = (503, 'Modell nicht erreichbar')
    check(connected)
    assert cards(settings) == []
    assert connection(settings).mail_delta_link == link
    agent.fail_with = None
    microsoft.mail_changes = [graph_mail('m-neu')]  # Graph sends the same changes again for the old link
    check(connected)
    assert [c.graph_item_id for c in cards(settings)] == ['m-neu']
    assert connection(settings).mail_delta_link != link


def test_watcher_sends_at_most_20_items(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    microsoft.page_size = 50
    microsoft.mail_changes = [graph_mail(f'm{n:02}') for n in range(25)]
    check(connected)
    assert len(briefing_calls(agent)[0]['items']) == 20
    assert len(cards(settings)) == 20


def test_watcher_only_checks_usable_sources(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    execute(settings, delete(UserService).where(UserService.service_id == 'outlook'))
    check(connected)
    paths = [r.url.path for r in microsoft.graph_calls()]
    assert paths == ['/v1.0/me/calendarView/delta']


def test_watcher_stores_rotated_refresh_token(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    check(connected)
    stored = TokenCipher(settings.ms_token_key).decrypt(connection(settings).refresh_token_encrypted)
    assert stored == microsoft.refresh_token


def test_watcher_invalid_grant_marks_reconnect_required_without_logging_token(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, caplog: pytest.LogCaptureFixture
) -> None:
    microsoft.revoked = True
    caplog.set_level(logging.DEBUG)
    check(connected)
    row = connection(settings)
    assert row.state == 'reconnect_required'
    assert str(row.user_id) in caplog.text
    assert 'refresh-' not in caplog.text
    assert connected.get('/api/microsoft').json()['state'] == 'reconnect_required'
    microsoft.requests.clear()
    check(connected)
    assert microsoft.requests == []  # no further tries until the person connects again


def test_watcher_graph_401_marks_reconnect_required(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    microsoft.graph_rejects = True
    check(connected)
    assert connection(settings).state == 'reconnect_required'


def test_watcher_graph_down_changes_nothing(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    microsoft.down = True
    check(connected)
    row = connection(settings)
    assert (row.state, row.mail_delta_link, row.last_checked_at) == ('connected', None, None)


def test_watcher_writes_no_cards_when_disconnected_during_agent_call(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    microsoft.mail_changes = [graph_mail('m-neu')]

    def disconnect(request: httpx.Request) -> None:
        if request.url.path == '/briefings':
            # The disconnect runs while the watcher waits for the model; own thread, as execute starts its own loop.
            worker = threading.Thread(target=execute, args=(settings, delete(MicrosoftConnection)))
            worker.start()
            worker.join()

    agent.on_request = disconnect
    check(connected)
    assert len(briefing_calls(agent)) == 1
    assert cards(settings) == []


def test_watcher_checks_nothing_after_disconnect(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft, agent: FakeAgent
) -> None:
    check(connected)
    microsoft.mail_changes = [graph_mail('m-neu')]
    assert connected.delete('/api/microsoft').status_code == 204
    microsoft.requests.clear()
    check(connected)
    assert microsoft.requests == []  # no token refresh, no Graph call
    assert briefing_calls(agent) == []
    assert cards(settings) == []


def test_watcher_event_rhythm_checks_on_every_round(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    check(connected)
    microsoft.mail_changes = [graph_mail('m-neu')]
    check(connected)  # right after the baseline
    assert [c.graph_item_id for c in cards(settings)] == ['m-neu']


@pytest.mark.parametrize(
    ('rhythm', 'too_soon', 'due'),
    [
        ('hourly', timedelta(minutes=10), timedelta(minutes=61)),
        ('daily', timedelta(hours=23), timedelta(hours=25)),
    ],
)
def test_watcher_rhythm_waits_until_the_window_has_passed(
    connected: TestClient,
    settings: Settings,
    microsoft: FakeMicrosoft,
    agent: FakeAgent,
    rhythm: str,
    too_soon: timedelta,
    due: timedelta,
) -> None:
    set_rhythm(settings, rhythm)
    check(connected)  # a newly connected account is checked at once: the baseline
    assert connection(settings).last_checked_at is not None
    microsoft.mail_changes = [graph_mail('m1'), graph_mail('m2')]
    microsoft.requests.clear()

    checked_ago(settings, too_soon)
    check(connected)
    assert microsoft.requests == []  # not even a token refresh
    assert cards(settings) == []

    checked_ago(settings, due)
    check(connected)
    assert [c.graph_item_id for c in cards(settings)] == ['m1', 'm2']
    assert len(briefing_calls(agent)) == 1  # both mails bundled into one agent call


def test_watcher_rhythm_change_applies_on_next_check(
    connected: TestClient, settings: Settings, microsoft: FakeMicrosoft
) -> None:
    set_rhythm(settings, 'daily')
    check(connected)
    microsoft.mail_changes = [graph_mail('m-neu')]
    checked_ago(settings, timedelta(minutes=10))
    check(connected)
    assert cards(settings) == []

    set_rhythm(settings, 'event')
    check(connected)
    assert [c.graph_item_id for c in cards(settings)] == ['m-neu']
