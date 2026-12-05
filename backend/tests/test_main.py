"""GET /api/services reports per user which data sources an admin has granted."""

import asyncio
import uuid

from fastapi.testclient import TestClient

from app.db import make_engine, make_sessionmaker
from app.models import UserServiceGrant
from app.schemas import WorkDataServiceId
from app.settings import Settings

from .conftest import register


def grant(settings: Settings, user_id: str, service_id: WorkDataServiceId) -> None:
    """Insert a grant row directly, because the admin endpoints only arrive with AGALL-101."""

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
