"""GET /api/services reports per user which data sources an admin has granted."""

import asyncio
import uuid
from collections.abc import AsyncIterator

import httpx
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_db, make_engine, make_sessionmaker
from app.mail import MAIL_FAILED, Mail, MailerDep
from app.main import create_app
from app.models import UserServiceGrant
from app.schemas import WorkDataServiceId
from app.settings import Settings

from .conftest import FakeAgent, FakeMailer, register


def grant(settings: Settings, user_id: str, service_id: WorkDataServiceId) -> None:
    """Insert a grant row directly, without going through the admin endpoints."""

    async def run() -> None:
        engine = make_engine(settings.database_url)
        async with make_sessionmaker(engine)() as db:
            db.add(UserServiceGrant(user_id=uuid.UUID(user_id), service_id=service_id))
            await db.commit()
        await engine.dispose()

    asyncio.run(run())


def test_services_without_login_returns_401(client: TestClient) -> None:
    assert client.get('/api/services').status_code == 401


def test_services_without_grants_grants_only_public_sources(client: TestClient) -> None:
    register(client)
    granted = {s['id']: s['granted'] for s in client.get('/api/services').json()}
    assert granted == {
        'artificial_analysis': True,
        'outlook': False,
        'calendar': False,
        'jira': False,
        'confluence': False,
    }


def test_services_labels_come_from_the_agent_catalog(client: TestClient, agent: FakeAgent) -> None:
    # Labels and order the backend never had, so a list of its own would fail this test.
    agent.labels = {'jira': 'Jira Cloud', 'artificial_analysis': 'KI-Modelle'}
    register(client)
    services = [(s['id'], s['label'], s['category']) for s in client.get('/api/services').json()]
    assert services == [('jira', 'Jira Cloud', 'work_data'), ('artificial_analysis', 'KI-Modelle', 'public')]


def test_services_pass_through_what_the_agent_says_they_read(client: TestClient, agent: FakeAgent) -> None:
    agent.labels = {'jira': 'Jira'}
    agent.reads = {'jira': 'Tickets aus deinen Projekten'}
    register(client)
    services = [(s['id'], s['reads']) for s in client.get('/api/services').json()]
    assert services == [('jira', 'Tickets aus deinen Projekten')]


def test_services_have_category(client: TestClient) -> None:
    register(client)
    categories = {s['id']: s['category'] for s in client.get('/api/services').json()}
    assert categories == {
        'artificial_analysis': 'public',
        'outlook': 'work_data',
        'calendar': 'work_data',
        'jira': 'work_data',
        'confluence': 'work_data',
    }


def test_services_with_jira_grant_marks_jira_granted(client: TestClient, settings: Settings) -> None:
    me = register(client)
    grant(settings, me['id'], 'jira')

    granted = {s['id'] for s in client.get('/api/services').json() if s['granted']}
    assert granted == {'artificial_analysis', 'jira'}


def test_services_grant_of_another_user_is_not_shown(client: TestClient, settings: Settings) -> None:
    other = register(client, email='kim@example.com', name='Kim')
    client.post('/api/auth/logout')
    register(client)
    grant(settings, other['id'], 'jira')

    granted = {s['id'] for s in client.get('/api/services').json() if s['granted']}
    assert granted == {'artificial_analysis'}


def test_services_agent_call_has_no_open_db_transaction(client: TestClient, agent: FakeAgent) -> None:
    register(client)
    assert isinstance(client.app, FastAPI)
    sessions: list[AsyncSession] = []
    in_transaction: list[bool] = []

    async def recording_db(request: Request) -> AsyncIterator[AsyncSession]:
        async for session in get_db(request):
            sessions.append(session)
            yield session

    def observe(request: httpx.Request) -> None:
        if request.url.path == '/services':
            in_transaction.append(sessions[-1].in_transaction())

    client.app.dependency_overrides[get_db] = recording_db
    agent.on_request = observe

    assert client.get('/api/services').status_code == 200
    assert in_transaction == [False]


def mail_app(settings: Settings, mailer: FakeMailer) -> FastAPI:
    """Build the app with a test-only route that sends one mail through the injected mailer."""
    app = create_app(settings=settings, mailer=mailer)

    @app.get('/api/test-mail')
    async def send_test_mail(mail_sender: MailerDep) -> dict:
        await mail_sender.send(Mail(to='anna@firma.de', subject='Test', text='Hallo'))
        return {'status': 'sent'}

    return app


def test_endpoint_sends_mail_through_injected_mailer(settings: Settings, mailer: FakeMailer) -> None:
    with TestClient(mail_app(settings, mailer)) as client:
        assert client.get('/api/test-mail').status_code == 200
    assert mailer.last == Mail(to='anna@firma.de', subject='Test', text='Hallo')


def test_mail_server_down_returns_503_with_german_message(settings: Settings, mailer: FakeMailer) -> None:
    mailer.down = True
    with TestClient(mail_app(settings, mailer)) as client:
        res = client.get('/api/test-mail')
    assert res.status_code == 503
    assert res.json() == {'detail': MAIL_FAILED}
    assert mailer.sent == []
