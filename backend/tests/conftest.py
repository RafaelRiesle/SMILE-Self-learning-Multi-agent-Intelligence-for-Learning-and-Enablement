"""
Test-Setup: echte PostgreSQL (eigene Test-Datenbank!) + Fake-Agent (httpx.MockTransport).

Der Fake-Agent zeichnet auf, was das Backend schickt – so lässt sich prüfen, dass Profil,
Dienste und Verlauf aus der DB korrekt beim Agent ankommen. Den echten Agent testet agent/tests.

    SMILE_TEST_DATABASE_URL=postgresql+asyncpg://smile:smile@localhost:5432/smile_test uv run pytest
"""

import asyncio
import base64
import hashlib
import json
import os
from collections.abc import Callable

import httpx
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy import insert, select
from sqlalchemy.sql.expression import Executable

from app import models  # noqa: F401  # noqa: F401
from app.db import Base, make_engine, make_sessionmaker
from app.mail import Mail, Mailer, MailError
from app.main import create_app
from app.models import User, UserService, UserServiceGrant
from app.schemas import WorkDataServiceId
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
        self.reads: dict[str, str] = {}  # what a source reads; default: derived from its label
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
            'news': [
                {
                    'date': '2026-11-27',
                    'title': 'Neu bewertet',
                    'description': 'Test.',
                    'url': None,
                    'try_prompt': 'Wie nutze ich das neue Modell für Texte?',
                }
            ],
            'features': [
                {
                    'product': 'teams',
                    'title': 'Copilot fasst Chats zusammen',
                    'benefit': 'Spart dir das Nachlesen.',
                    'try_prompt': 'Wie fasse ich einen langen Teams-Chat zusammen?',
                    'url': 'https://learn.microsoft.com/microsoft-365-copilot/',
                }
            ],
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
                        'reads': self.reads.get(i, f'Inhalte aus {label}'),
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


MS_AUTHORITY = 'https://login.example.test/consumers'
GRAPH_URL = 'https://graph.example.test/v1.0'
MS_TOKEN_KEY = Fernet.generate_key().decode()


def graph_mail(item_id: str, subject: str = 'Angebot bis Freitag', received: str = '2099-01-01T09:30:00Z') -> dict:
    """Return one Graph message as the mail delta sends it ($select'ed fields only)."""
    return {
        'id': item_id,
        'subject': subject,
        'from': {'emailAddress': {'name': 'Kim Muster', 'address': 'kim@example.com'}},
        'receivedDateTime': received,
        'createdDateTime': received,
        'bodyPreview': 'Kannst du mir das Angebot bis Freitag schicken?',
    }


def graph_event(item_id: str, subject: str = 'Workshop KI', created: str = '2099-01-01T08:00:00Z') -> dict:
    """Return one Graph event as the calendar delta sends it (times in UTC, as asked for)."""
    return {
        'id': item_id,
        'subject': subject,
        'organizer': {'emailAddress': {'name': 'Sam Beispiel', 'address': 'sam@example.com'}},
        'start': {'dateTime': '2099-01-02T10:00:00.0000000', 'timeZone': 'UTC'},
        'end': {'dateTime': '2099-01-02T11:00:00.0000000', 'timeZone': 'UTC'},
        'createdDateTime': created,
        'bodyPreview': 'Agenda folgt.',
    }


class FakeMicrosoft:
    """Play Microsoft's sign-in and Graph (delta queries) on httpx.MockTransport, so no test needs the internet."""

    def __init__(self) -> None:
        """Start with an empty mailbox and calendar, a valid refresh token and working servers."""
        self.requests: list[httpx.Request] = []
        self.account = 'testperson@example.com'
        self.valid_codes: dict[str, str] = {}  # code -> PKCE code_challenge the authorize URL carried
        self.refresh_token = 'refresh-1'
        self.revoked = False  # True: every refresh answers invalid_grant
        self.graph_rejects = False  # True: Graph answers 401
        self.down = False  # True: Graph answers 503
        self.page_size = 2
        # What the next delta call returns: baseline (no deltatoken) or changes since the last deltaLink.
        self.mail: list[dict] = []
        self.mail_changes: list[dict] = []
        self.events: list[dict] = []
        self.event_changes: list[dict] = []
        self._tokens = 0

    def handler(self, request: httpx.Request) -> httpx.Response:
        """Answer token, /me and delta requests like Microsoft does."""
        self.requests.append(request)
        url = str(request.url)
        if url == f'{MS_AUTHORITY}/oauth2/v2.0/token':
            return self._token(dict(httpx.QueryParams(request.content.decode())))
        if self.down:
            return httpx.Response(503, json={'error': {'code': 'serviceNotAvailable'}})
        if self.graph_rejects or request.headers.get('Authorization') != f'Bearer access-{self._tokens}':
            return httpx.Response(401, json={'error': {'code': 'InvalidAuthenticationToken'}})
        path = request.url.path.removeprefix('/v1.0')
        if path == '/me':
            return httpx.Response(200, json={'mail': self.account, 'userPrincipalName': self.account})
        if path == '/me/mailFolders/inbox/messages/delta':
            return self._delta(request, 'mail')
        if path == '/me/calendarView/delta':
            return self._delta(request, 'events')
        return httpx.Response(404, json={'error': {'code': 'NotFound'}})

    def graph_calls(self) -> list[httpx.Request]:
        """Return the requests that went to Graph (not to the sign-in)."""
        return [r for r in self.requests if str(r.url).startswith(GRAPH_URL)]

    def _token(self, form: dict) -> httpx.Response:
        """Exchange a code or a refresh token; Microsoft rotates the refresh token on every refresh."""
        if form.get('client_secret') != 'test-secret':
            return httpx.Response(401, json={'error': 'invalid_client'})
        if form['grant_type'] == 'authorization_code':
            challenge = self.valid_codes.pop(form.get('code', ''), None)
            digest = hashlib.sha256(form.get('code_verifier', '').encode()).digest()
            if challenge is None or base64.urlsafe_b64encode(digest).rstrip(b'=').decode() != challenge:
                return httpx.Response(400, json={'error': 'invalid_grant'})
        elif self.revoked or form.get('refresh_token') != self.refresh_token:
            return httpx.Response(400, json={'error': 'invalid_grant', 'error_description': 'AADSTS70000'})
        self._tokens += 1
        self.refresh_token = f'refresh-{self._tokens + 1}'
        return httpx.Response(
            200,
            json={'access_token': f'access-{self._tokens}', 'refresh_token': self.refresh_token, 'expires_in': 3600},
        )

    def _delta(self, request: httpx.Request, kind: str) -> httpx.Response:
        """Return one delta page; the last page carries the deltaLink for the next check."""
        params = request.url.params
        changes = 'deltatoken' in params
        baseline, pending = (self.mail, self.mail_changes) if kind == 'mail' else (self.events, self.event_changes)
        items = pending if changes else baseline
        start = int(params.get('skiptoken', 0))
        page = items[start : start + self.page_size]
        base = str(request.url.copy_with(query=None))
        body: dict = {'value': page}
        if start + self.page_size < len(items):
            body['@odata.nextLink'] = f'{base}?skiptoken={start + self.page_size}' + (
                '&deltatoken=x' if changes else ''
            )
        else:
            body['@odata.deltaLink'] = f'{base}?deltatoken={kind}-{len(self.requests)}'
            if changes:  # handed out once, like Graph does
                items.clear()
        return httpx.Response(200, json=body)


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
        ms_client_id='test-client',
        ms_client_secret='test-secret',
        ms_token_key=MS_TOKEN_KEY,
        ms_authority=MS_AUTHORITY,
        graph_url=GRAPH_URL,
        briefing_watch_on_startup=False,  # tests run BriefingWatcher.check_all() themselves
    )


@pytest.fixture
def agent() -> FakeAgent:
    return FakeAgent()


@pytest.fixture
def mailer() -> FakeMailer:
    return FakeMailer()


@pytest.fixture
def microsoft() -> FakeMicrosoft:
    return FakeMicrosoft()


@pytest.fixture
def make_client(settings, agent, mailer, microsoft):
    """Erzeugt eine frische App-Instanz (gleiche DB) – mehrfach aufrufbar, z. B. für „Neustart"."""
    asyncio.run(_reset_db())
    clients: list[TestClient] = []

    def factory() -> TestClient:
        client = TestClient(
            create_app(
                settings=settings,
                agent_transport=httpx.MockTransport(agent.handler),
                mailer=mailer,
                microsoft_transport=httpx.MockTransport(microsoft.handler),
            )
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


def grant_services(settings: Settings, email: str, services: list[WorkDataServiceId], enable: bool = True) -> None:
    """Grant work data sources to a registered person (like an admin) and, with `enable`, switch them on."""
    user_id = fetch_all(settings, select(User.id).where(User.email == email.lower()))[0]
    for service in services:
        execute(settings, insert(UserServiceGrant).values(user_id=user_id, service_id=service))
        if enable:
            execute(settings, insert(UserService).values(user_id=user_id, service_id=service))


def connect_microsoft(client: TestClient, microsoft: FakeMicrosoft) -> None:
    """Run the whole Microsoft sign-in for the logged-in person (needs a grant for Outlook or calendar)."""
    res = client.post('/api/microsoft/connect')
    assert res.status_code == 200, res.text
    query = dict(httpx.URL(res.json()['authorizationUrl']).params)
    microsoft.valid_codes['good-code'] = query['code_challenge']
    params = {'code': 'good-code', 'state': query['state']}
    res = client.get('/api/microsoft/callback', params=params, follow_redirects=False)
    assert res.headers['location'].endswith('?microsoft=connected')
