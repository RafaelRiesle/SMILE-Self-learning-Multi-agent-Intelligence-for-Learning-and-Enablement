"""
Test-Setup: echte PostgreSQL (eigene Test-Datenbank!) + Fake-Agent (httpx.MockTransport).

Der Fake-Agent zeichnet auf, was das Backend schickt – so lässt sich prüfen, dass Profil,
Dienste und Verlauf aus der DB korrekt beim Agent ankommen. Den echten Agent testet agent/tests.

    SMILE_TEST_DATABASE_URL=postgresql+asyncpg://smile:smile@localhost:5432/smile_test uv run pytest
"""

import asyncio
import json
import os
from collections.abc import Callable

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert
from sqlalchemy.sql.expression import Executable

from app import models  # noqa: F401  # noqa: F401
from app.db import Base, make_engine, make_sessionmaker
from app.mail import Mail, Mailer, MailError
from app.main import create_app
from app.models import User
from app.security import hash_password
from app.settings import Settings

TEST_DB_URL = os.environ.get('SMILE_TEST_DATABASE_URL', 'postgresql+asyncpg://smile:smile@localhost:5432/smile_test')


class FakeAgent:
    """Spielt den Agent-Service nach (Vertrag: agent/agent_service/schemas.py)."""

    def __init__(self) -> None:
        self.requests: list[dict] = []
        self.fail_with: tuple[int, str] | None = None
        self.down = False
        self.catalog_down = False  # only GET /services fails, /run still answers
        # The catalog GET /services returns, in this order; tests may rename, drop or reorder sources.
        self.labels = {
            'artificial_analysis': 'Artificial Analysis',
            'outlook': 'Outlook',
            'calendar': 'Kalender',
            'jira': 'Jira',
            'confluence': 'Confluence',
        }
        self.available = {'jira', 'outlook'}
        self.insights_calls = 0
        # Called with every request before it is answered, e.g. to observe backend state during the agent call.
        self.on_request: Callable[[httpx.Request], None] | None = None
        self.insights_result: dict = {
            'models': [
                {
                    'use_case': 'texts',
                    'model': 'DeepSeek V4 Pro',
                    'creator': 'DeepSeek',
                    'highlight': 'Intelligence Index 71',
                    'description': 'Probier es für E-Mails aus.',
                    'url': 'https://artificialanalysis.ai/models/deepseek-v4-pro',
                }
            ],
            'news': [{'date': '2026-11-27', 'title': 'Neu bewertet', 'description': 'Test.', 'url': None}],
        }

    def handler(self, request: httpx.Request) -> httpx.Response:
        if self.on_request:
            self.on_request(request)
        if self.down:
            raise httpx.ConnectError('Agent ist aus')
        assert request.headers['X-Agent-Token'] == 'test-token'
        if request.url.path == '/services':
            if self.catalog_down:
                return httpx.Response(503, json={'detail': 'Katalog nicht verfügbar'})
            return httpx.Response(
                200,
                json=[
                    {
                        'id': i,
                        'label': label,
                        'available': i in self.available,
                        'category': 'public' if i == 'artificial_analysis' else 'work_data',
                    }
                    for i, label in self.labels.items()
                ],
            )
        if request.url.path == '/insights':
            self.insights_calls += 1
            if self.fail_with:
                status, detail = self.fail_with
                return httpx.Response(status, json={'detail': detail})
            return httpx.Response(200, json=self.insights_result)

        body = json.loads(request.content)
        self.requests.append(body)
        if self.fail_with:
            status, detail = self.fail_with
            return httpx.Response(status, json={'detail': detail})
        if request.url.path == '/briefings':
            return httpx.Response(200, json={'briefings': [self._briefing(item) for item in body['items']]})
        n = len(self.requests)
        return httpx.Response(
            200,
            json={
                'text': f'Antwort {n}',
                'why': 'Warum? Test.',
                'method': 'Rollen-Prompt',
                'recommended_model': None,
                'active_services': [s for s in body['enabled_services'] if s in self.available],
                'new_messages': [{'kind': 'request', 'n': n}, {'kind': 'response', 'n': n}],
            },
        )

    @staticmethod
    def _briefing(item: dict) -> dict:
        """Answer one briefing item like the agent's Briefing model (agent/agent_service/schemas.py)."""
        return {
            'item_id': item['item_id'],
            'summary': f'Zusammenfassung: {item["subject"]}',
            'recommendation': 'Lass dir von KI eine Antwort entwerfen.',
            'method': 'Rollen-Prompt',
            'recommended_model': None,
        }

    @property
    def last(self) -> dict:
        return self.requests[-1]


class FakeMailer(Mailer):
    """Keep mails in a list instead of sending them; `down` simulates an unreachable mail server."""

    def __init__(self) -> None:
        """Start with no mails and a working server."""
        self.sent: list[Mail] = []
        self.down = False

    async def send(self, mail: Mail) -> None:
        """Record the mail, or fail like SmtpMailer does when the server is down."""
        if self.down:
            raise MailError
        self.sent.append(mail)

    @property
    def last(self) -> Mail:
        """Return the mail sent last."""
        return self.sent[-1]


async def _reset_db() -> None:
    engine = make_engine(TEST_DB_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()


@pytest.fixture
def settings() -> Settings:
    return Settings(
        database_url=TEST_DB_URL,
        cors_origins='http://localhost:5173',
        agent_token='test-token',
        insights_refresh_on_startup=False,  # Tests stoßen den Abruf gezielt an
    )


@pytest.fixture
def agent() -> FakeAgent:
    return FakeAgent()


@pytest.fixture
def mailer() -> FakeMailer:
    return FakeMailer()


@pytest.fixture
def make_client(settings, agent, mailer):
    """Erzeugt eine frische App-Instanz (gleiche DB) – mehrfach aufrufbar, z. B. für „Neustart"."""
    asyncio.run(_reset_db())
    clients: list[TestClient] = []

    def factory() -> TestClient:
        client = TestClient(
            create_app(settings=settings, agent_transport=httpx.MockTransport(agent.handler), mailer=mailer)
        )
        client.__enter__()
        clients.append(client)
        return client

    yield factory
    for c in clients:
        c.__exit__(None, None, None)


@pytest.fixture
def client(make_client) -> TestClient:
    return make_client()


def register(
    client: TestClient, email: str = 'alex@example.com', name: str = 'Alex', password: str = 'sehr-geheim-123'
) -> dict:
    """Create an account directly in the database and log it in; open registration is gone (AGALL-112)."""
    settings = client.app.state.settings
    user = insert(User).values(email=email.lower(), name=name, password_hash=hash_password(password))
    execute(settings, user)
    res = client.post('/api/auth/login', json={'email': email, 'password': password})
    assert res.status_code == 200, res.text
    return res.json()


def fetch_all(settings: Settings, statement: Executable) -> list:
    """Run a SELECT on the test database outside the app and return all rows (scalars)."""

    async def run() -> list:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                return list((await db.scalars(statement)).all())
        finally:
            await engine.dispose()

    return asyncio.run(run())


def execute(settings: Settings, statement: Executable) -> None:
    """Run a write statement on the test database outside the app and commit it."""

    async def run() -> None:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                await db.execute(statement)
                await db.commit()
        finally:
            await engine.dispose()

    asyncio.run(run())


def make_admin(settings: Settings, email: str = 'alex@example.com') -> None:
    """Make a registered person admin via the admin command, like the first admin in production."""
    from scripts.admin import main

    assert main(['make-admin', email], settings=settings) == 0
