"""Microsoft sign-in (OAuth 2.0 with PKCE) and Graph delta queries for briefings (ADR 0006).

Read-only: the scopes allow reading the profile, mails and calendar, nothing else. Tokens never leave this module
in plain text except towards Microsoft: refresh tokens are stored only through TokenCipher and never logged.
"""

import base64
import hashlib
import secrets
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from pydantic import SecretStr
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from .models import MicrosoftConnection, MicrosoftOAuthState, WorkBriefing
from .schemas import BriefingSource, MicrosoftConnectionOut

SCOPES = 'offline_access User.Read Mail.Read Calendars.Read'
# Limits of BriefingItem in agent/agent_service/schemas.py.
MAX_ITEM_ID, MAX_SUBJECT, MAX_SENDER, MAX_PREVIEW = 512, 255, 320, 255
MAX_DELTA_PAGES = 100  # stop paging a broken nextLink chain instead of looping forever
MAIL_FIELDS = 'subject,from,receivedDateTime,createdDateTime,bodyPreview'


class MicrosoftAuthError(Exception):
    """Microsoft rejected the sign-in or a token; the person has to connect again."""


class GraphError(Exception):
    """Microsoft could not be reached or answered with an error; try again at the next check."""


class OAuthStateError(Exception):
    """The callback's state is unknown, used before, expired or belongs to someone else."""


@dataclass(frozen=True)
class TokenSet:
    """Hold the tokens of one sign-in or refresh; repr hides them, so they cannot end up in a log."""

    access_token: str = field(repr=False)
    refresh_token: str | None = field(repr=False)


@dataclass(frozen=True)
class GraphItem:
    """Describe one mail or appointment from a delta page, cut to the limits of the agent contract."""

    item_id: str
    source: BriefingSource
    removed: bool = False
    subject: str = ''
    sender: str | None = None
    occurred_at: datetime | None = None  # mail: received; appointment: start
    ends_at: datetime | None = None
    created_at: datetime | None = None  # mail: received; appointment: created
    preview: str = ''


@dataclass(frozen=True)
class DeltaPage:
    """Hold every change of one delta round and the link that asks for the changes after it."""

    items: list[GraphItem]
    delta_link: str


class TokenCipher:
    """Encrypt and decrypt refresh tokens with MS_TOKEN_KEY (Fernet: AES with an integrity check)."""

    def __init__(self, key: SecretStr) -> None:
        """Build the cipher; an invalid key fails here, at startup, not at the first sign-in."""
        self._fernet = Fernet(key.get_secret_value().encode())

    def encrypt(self, token: str) -> str:
        """Return the token encrypted, as text for the database."""
        return self._fernet.encrypt(token.encode()).decode()

    def decrypt(self, value: str) -> str:
        """Return the plain token; a value from another key means the person has to connect again."""
        try:
            return self._fernet.decrypt(value.encode()).decode()
        except InvalidToken as exc:
            raise MicrosoftAuthError('stored token cannot be decrypted') from exc


class MicrosoftOAuth:
    """Build the sign-in address and trade codes and refresh tokens for tokens at Microsoft's token endpoint."""

    def __init__(
        self, authority: str, client_id: str, client_secret: SecretStr, redirect_uri: str, http: httpx.AsyncClient
    ) -> None:
        """Keep the app registration's values and the shared HTTP client."""
        self._authority = authority.rstrip('/')
        self._client_id = client_id
        self._client_secret = client_secret
        self._redirect_uri = redirect_uri
        self._http = http

    @staticmethod
    def new_code_verifier() -> str:
        """Return a random PKCE code verifier (43 characters, RFC 7636)."""
        return secrets.token_urlsafe(32)

    @staticmethod
    def code_challenge(verifier: str) -> str:
        """Return the S256 challenge for `verifier`."""
        return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()

    def authorization_url(self, state: str, code_verifier: str) -> str:
        """Return the Microsoft sign-in address for this state and verifier."""
        query = {
            'client_id': self._client_id,
            'response_type': 'code',
            'redirect_uri': self._redirect_uri,
            'response_mode': 'query',
            'scope': SCOPES,
            'state': state,
            'code_challenge': self.code_challenge(code_verifier),
            'code_challenge_method': 'S256',
        }
        return f'{self._authority}/oauth2/v2.0/authorize?{urlencode(query)}'

    async def exchange_code(self, code: str, code_verifier: str) -> TokenSet:
        """Trade the code from the callback for tokens."""
        return await self._token(
            {'grant_type': 'authorization_code', 'code': code, 'code_verifier': code_verifier}, redirect=True
        )

    async def refresh(self, refresh_token: str) -> TokenSet:
        """Get a fresh access token; Microsoft may also send a new refresh token, which replaces the old one."""
        return await self._token({'grant_type': 'refresh_token', 'refresh_token': refresh_token}, redirect=False)

    async def _token(self, grant: dict[str, str], *, redirect: bool) -> TokenSet:
        """Post one grant to the token endpoint and read the answer without ever logging it."""
        form = {
            'client_id': self._client_id,
            'client_secret': self._client_secret.get_secret_value(),
            'scope': SCOPES,
            **grant,
        }
        if redirect:
            form['redirect_uri'] = self._redirect_uri
        try:
            res = await self._http.post(f'{self._authority}/oauth2/v2.0/token', data=form)
        except httpx.HTTPError as exc:
            raise GraphError('token endpoint not reachable') from exc
        body = _json(res)
        if res.status_code == 400 and body.get('error') in {'invalid_grant', 'interaction_required'}:
            raise MicrosoftAuthError('token rejected')
        if res.status_code >= 400 or not isinstance(body.get('access_token'), str):
            raise GraphError(f'token endpoint answered {res.status_code}')
        refresh = body.get('refresh_token')
        return TokenSet(access_token=body['access_token'], refresh_token=refresh if isinstance(refresh, str) else None)


class GraphClient:
    """Read the account address and the mail and calendar changes from Microsoft Graph."""

    def __init__(self, base_url: str, http: httpx.AsyncClient) -> None:
        """Keep the Graph base address and the shared HTTP client."""
        self._base = base_url.rstrip('/')
        self._http = http

    async def me_email(self, access_token: str) -> str | None:
        """Return the address of the signed-in account."""
        body = await self._get(f'{self._base}/me', access_token)
        email = body.get('mail') or body.get('userPrincipalName')
        return email[:254] if isinstance(email, str) else None

    async def mail_delta(self, access_token: str, delta_link: str | None, *, since: datetime) -> DeltaPage:
        """Return inbox changes since `delta_link`; without one, start a new round at mails received after `since`."""
        first = delta_link or (
            f'{self._base}/me/mailFolders/inbox/messages/delta?'
            + urlencode({'$select': MAIL_FIELDS, '$filter': f'receivedDateTime ge {_iso(since)}'})
        )
        return await self._delta(first, access_token, self._mail_item)

    async def calendar_delta(
        self, access_token: str, delta_link: str | None, *, start: datetime, end: datetime
    ) -> DeltaPage:
        """Return calendar changes since `delta_link`; without one, start a new round for the window start to end."""
        first = delta_link or (
            f'{self._base}/me/calendarView/delta?' + urlencode({'startDateTime': _iso(start), 'endDateTime': _iso(end)})
        )
        return await self._delta(first, access_token, self._event_item)

    async def _delta(self, url: str, access_token: str, parse: Any) -> DeltaPage:  # Any: item parser
        """Follow nextLinks until Graph hands out the deltaLink."""
        items: list[GraphItem] = []
        for _ in range(MAX_DELTA_PAGES):
            body = await self._get(url, access_token)
            items.extend(item for raw in body.get('value', []) if (item := parse(raw)) is not None)
            if isinstance(body.get('@odata.deltaLink'), str):
                return DeltaPage(items=items, delta_link=body['@odata.deltaLink'])
            if not isinstance(body.get('@odata.nextLink'), str):
                raise GraphError('delta page without next or delta link')
            url = body['@odata.nextLink']
        raise GraphError('too many delta pages')

    async def _get(self, url: str, access_token: str) -> dict[str, Any]:  # Any: Graph JSON
        """GET one Graph address; 401 means the token is no longer valid."""
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Prefer': 'outlook.timezone="UTC", odata.maxpagesize=50',
        }
        try:
            res = await self._http.get(url, headers=headers)
        except httpx.HTTPError as exc:
            raise GraphError('Graph not reachable') from exc
        if res.status_code == 401:
            raise MicrosoftAuthError('Graph rejected the token')
        if res.status_code >= 400:
            raise GraphError(f'Graph answered {res.status_code}')
        return _json(res)

    @staticmethod
    def _mail_item(raw: dict[str, Any]) -> GraphItem | None:  # Any: Graph JSON
        """Turn one Graph message into a GraphItem."""
        item_id = raw.get('id')
        if not isinstance(item_id, str) or len(item_id) > MAX_ITEM_ID:
            return None
        if '@removed' in raw:
            return GraphItem(item_id=item_id, source='outlook', removed=True)
        received = _parse_time(raw.get('receivedDateTime'))
        return GraphItem(
            item_id=item_id,
            source='outlook',
            subject=_text(raw.get('subject'), MAX_SUBJECT),
            sender=_person(raw.get('from')),
            occurred_at=received,
            created_at=received,
            preview=_text(raw.get('bodyPreview'), MAX_PREVIEW),
        )

    @staticmethod
    def _event_item(raw: dict[str, Any]) -> GraphItem | None:  # Any: Graph JSON
        """Turn one Graph event into a GraphItem."""
        item_id = raw.get('id')
        if not isinstance(item_id, str) or len(item_id) > MAX_ITEM_ID:
            return None
        if '@removed' in raw:
            return GraphItem(item_id=item_id, source='calendar', removed=True)
        return GraphItem(
            item_id=item_id,
            source='calendar',
            subject=_text(raw.get('subject'), MAX_SUBJECT),
            sender=_person(raw.get('organizer')),
            occurred_at=_event_time(raw.get('start')),
            ends_at=_event_time(raw.get('end')),
            created_at=_parse_time(raw.get('createdDateTime')),
            preview=_text(raw.get('bodyPreview'), MAX_PREVIEW),
        )


def _json(res: httpx.Response) -> dict[str, Any]:  # Any: JSON from Microsoft
    """Return the JSON object of a response, or an empty dict for anything else."""
    try:
        body = res.json()
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}


def _iso(moment: datetime) -> str:
    """Format a moment as UTC ISO 8601 with Z, as Graph expects it in query parameters."""
    return moment.astimezone(UTC).strftime('%Y-%m-%dT%H:%M:%SZ')


def _text(value: Any, limit: int) -> str:  # Any: Graph JSON
    """Return a single-spaced text cut to `limit` characters."""
    return ' '.join(value.split())[:limit] if isinstance(value, str) else ''


def _person(value: Any) -> str | None:  # Any: Graph JSON
    """Return the display name (or address) of a Graph recipient."""
    address = value.get('emailAddress') if isinstance(value, dict) else None
    if not isinstance(address, dict):
        return None
    name = _text(address.get('name'), MAX_SENDER) or _text(address.get('address'), MAX_SENDER)
    return name or None


def _parse_time(value: Any) -> datetime | None:  # Any: Graph JSON
    """Parse a Graph timestamp; one without a zone is UTC (we ask for UTC with the Prefer header)."""
    if not isinstance(value, str) or not value:
        return None
    try:
        # Graph sends up to 7 fractional digits; Python reads at most 6.
        head, _, fraction = value.removesuffix('Z').partition('.')
        moment = datetime.fromisoformat(f'{head}.{fraction[:6]}' if fraction else head)
    except ValueError:
        return None
    return moment.replace(tzinfo=UTC) if moment.tzinfo is None else moment.astimezone(UTC)


def _event_time(value: Any) -> datetime | None:  # Any: Graph JSON
    """Parse an event's start or end ({dateTime, timeZone}); we ask for UTC, so the time zone is UTC."""
    return _parse_time(value.get('dateTime')) if isinstance(value, dict) else None


class MicrosoftConnections:
    """Connect, show and disconnect one person's Microsoft account; the caller commits the session."""

    STATE_LIFETIME = timedelta(minutes=10)

    def __init__(self, oauth: MicrosoftOAuth, graph: GraphClient, cipher: TokenCipher) -> None:
        """Keep the sign-in, Graph and encryption helpers."""
        self._oauth = oauth
        self._graph = graph
        self._cipher = cipher

    @staticmethod
    async def status(db: AsyncSession, user_id: uuid.UUID) -> MicrosoftConnectionOut:
        """Return whether the person's account is connected, with address and last check."""
        connection = await db.get(MicrosoftConnection, user_id)
        if connection is None:
            return MicrosoftConnectionOut(state='not_connected')
        return MicrosoftConnectionOut.model_validate(connection)

    async def start(self, db: AsyncSession, user_id: uuid.UUID) -> str:
        """Store a new single-use state with its PKCE verifier and return the sign-in address."""
        now = datetime.now(UTC)
        await db.execute(
            delete(MicrosoftOAuthState).where(
                MicrosoftOAuthState.user_id == user_id, MicrosoftOAuthState.expires_at < now
            )
        )
        state, verifier = secrets.token_urlsafe(32), MicrosoftOAuth.new_code_verifier()
        db.add(
            MicrosoftOAuthState(
                state_hash=_hash(state),
                user_id=user_id,
                code_verifier=verifier,
                created_at=now,
                expires_at=now + self.STATE_LIFETIME,
            )
        )
        return self._oauth.authorization_url(state, verifier)

    async def take_state(self, db: AsyncSession, user_id: uuid.UUID, state: str) -> str:
        """Delete the state (single use) and return its verifier if it is this person's and not expired."""
        row = await db.scalar(
            delete(MicrosoftOAuthState)
            .where(MicrosoftOAuthState.state_hash == _hash(state))
            .returning(MicrosoftOAuthState)
        )
        if row is None or row.user_id != user_id or row.expires_at < datetime.now(UTC):
            raise OAuthStateError
        return row.code_verifier

    async def finish(self, code: str, code_verifier: str) -> tuple[str | None, str]:
        """Trade the code for tokens and return the account address and the encrypted refresh token."""
        tokens = await self._oauth.exchange_code(code, code_verifier)
        if not tokens.refresh_token:
            raise MicrosoftAuthError('no refresh token; offline_access missing')
        email = await self._graph.me_email(tokens.access_token)
        return email, self._cipher.encrypt(tokens.refresh_token)

    @staticmethod
    async def save(db: AsyncSession, user_id: uuid.UUID, email: str | None, refresh_token_encrypted: str) -> None:
        """Store the connection; connecting again starts a new baseline, and another account drops old cards."""
        connection = await db.get(MicrosoftConnection, user_id)
        if connection is None:
            connection = MicrosoftConnection(user_id=user_id)
            db.add(connection)
        elif connection.account_email != email:
            await db.execute(delete(WorkBriefing).where(WorkBriefing.user_id == user_id))
        connection.account_email = email
        connection.refresh_token_encrypted = refresh_token_encrypted
        connection.mail_delta_link = connection.calendar_delta_link = None
        connection.state = 'connected'
        connection.created_at = datetime.now(UTC)
        connection.last_checked_at = None

    @staticmethod
    async def disconnect(db: AsyncSession, user_id: uuid.UUID) -> None:
        """Delete the connection, pending sign-ins and every card of the person."""
        for model in (MicrosoftConnection, MicrosoftOAuthState, WorkBriefing):
            await db.execute(delete(model).where(model.user_id == user_id))


def _hash(state: str) -> str:
    """Return the SHA-256 hex digest of a state; only the digest is stored."""
    return hashlib.sha256(state.encode()).hexdigest()
